/**
 * Two-account privacy checks against a running app and its database.
 *
 * Start the app, then run `pnpm test` with the same MONGODB_URI, MONGODB_DB and
 * SESSION_SECRET. Set TEST_BASE_URL if the app is not on http://localhost:3000.
 * Every account and record created here is removed afterwards.
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { sealData } from 'iron-session';
import { Db, MongoClient, ObjectId } from 'mongodb';

const BASE_URL = process.env.TEST_BASE_URL ?? 'http://localhost:3000';
const COOKIE_NAME = 'taskboard_session';

type Json = Record<string, any>;

interface Reply {
    status: number;
    body: Json;
    text: string;
}

class Account {
    private cookie = '';
    private csrfToken = '';

    constructor(readonly id: string, readonly name: string, readonly role: 'admin' | 'member') {}

    async signIn(): Promise<void> {
        const seal = await sealData(
            { userId: this.id, email: `${this.id}@example.test`, name: this.name, role: this.role, isAuthenticated: true },
            { password: process.env.SESSION_SECRET! }
        );
        this.cookie = `${COOKIE_NAME}=${seal}`;
        const res = await fetch(`${BASE_URL}/api/csrf`, { headers: { cookie: this.cookie } });
        const setCookie = res.headers.getSetCookie().find(value => value.startsWith(`${COOKIE_NAME}=`));
        assert.ok(setCookie, 'the CSRF endpoint should refresh the session cookie');
        this.cookie = setCookie.split(';')[0];
        this.csrfToken = (await res.json()).csrfToken;
    }

    async request(method: string, path: string, payload?: Json | FormData): Promise<Reply> {
        const isForm = payload instanceof FormData;
        const res = await fetch(`${BASE_URL}${path}`, {
            method,
            redirect: 'manual',
            headers: {
                cookie: this.cookie,
                'x-csrf-token': this.csrfToken,
                ...(payload && !isForm ? { 'content-type': 'application/json' } : {}),
            },
            body: isForm ? payload : payload && JSON.stringify(payload),
        });
        const text = await res.text();
        let body: Json = {};
        try {
            body = JSON.parse(text);
        } catch {
            /* HTML pages are checked through `text` */
        }
        return { status: res.status, body, text };
    }

    async createProject(name: string, extra: Json = {}): Promise<Json> {
        const { status, body } = await this.request('POST', '/api/projects', { name, description: `${name} description`, ...extra });
        assert.equal(status, 201);
        return body.project;
    }

    async createTask(projectId: string, title: string, extra: Json = {}): Promise<Json> {
        const { status, body } = await this.request('POST', '/api/items', {
            title, description: `${title} description`, type: 'task', status: 'todo', projectId, ...extra,
        });
        assert.equal(status, 201);
        return body.item;
    }
}

let client: MongoClient;
let db: Db;
let alice: Account;
let bob: Account;

async function createAccount(name: string, role: 'admin' | 'member'): Promise<Account> {
    const _id = new ObjectId();
    const now = new Date();
    await db.collection('users').insertOne({
        _id, name, role, email: `${_id}@example.test`, googleId: `test-${_id}`,
        notificationEnabled: false, suspended: false, createdAt: now, updatedAt: now,
    });
    const account = new Account(_id.toString(), name, role);
    await account.signIn();
    return account;
}

before(async () => {
    client = await MongoClient.connect(process.env.MONGODB_URI!);
    db = client.db(process.env.MONGODB_DB || 'taskboard');
    // Bob is an admin so that every check below also proves admins get no exception.
    [alice, bob] = await Promise.all([createAccount('Alice', 'member'), createAccount('Bob', 'admin')]);
});

after(async () => {
    const ids = [alice, bob].filter(Boolean).map(account => new ObjectId(account.id));
    const mine = { $in: ids };
    await Promise.all([
        db.collection('users').deleteMany({ _id: mine }),
        db.collection('projects').deleteMany({ createdByUserId: mine }),
        db.collection('items').deleteMany({ createdByUserId: mine }),
        db.collection('comments').deleteMany({ userId: mine }),
        db.collection('activities').deleteMany({ actorUserId: mine }),
        db.collection('resources').deleteMany({ uploadedByUserId: mine }),
        db.collection('roadmaps').deleteMany({ createdByUserId: mine }),
        db.collection('user_gamification').deleteMany({ userId: mine }),
    ]);
    await client.close();
});

test('project lists contain only your own projects', async () => {
    const project = await alice.createProject('list-secret');
    for (const path of ['/api/projects?limit=100', '/api/projects?includeStats=true&limit=100', '/api/docs/move-targets']) {
        assert.ok((await alice.request('GET', path)).text.includes(project._id), `Alice should see her project in ${path}`);
        assert.ok(!(await bob.request('GET', path)).text.includes(project._id), `Bob should not see it in ${path}`);
    }
});

test("another user's project cannot be read or changed through the API", async () => {
    const project = await alice.createProject('api-secret');
    const own = await bob.createProject('bob-own');
    const base = `/api/projects/${project._id}`;
    const attempts: Array<[string, string, Json?]> = [
        ['GET', base],
        ['GET', `${base}?includeStats=true`],
        ['PATCH', base, { name: 'hijacked' }],
        ['POST', `${base}/move`, { parentProjectId: null }],
        ['POST', `${base}/move`, { parentProjectId: own._id }],
        ['POST', `${base}/archive`],
        ['POST', `${base}/unarchive`],
        ['DELETE', base],
        ['GET', `/api/items?projectId=${project._id}`],
        ['GET', `/api/resources?projectId=${project._id}`],
    ];
    for (const [method, path, payload] of attempts) {
        const { status, text } = await bob.request(method, path, payload);
        assert.equal(status, 404, `${method} ${path}`);
        assert.ok(!text.includes('api-secret'));
    }
    const { status, body } = await alice.request('GET', base);
    assert.equal(status, 200);
    assert.equal(body.project.name, 'api-secret');
    assert.equal(body.project.parentProjectId ?? null, null);
});

test("another user's project cannot be used as a parent", async () => {
    const project = await alice.createProject('parent-secret');
    const own = await bob.createProject('bob-child');
    const payload = { name: 'child', description: 'child', parentProjectId: project._id };
    assert.equal((await bob.request('POST', '/api/projects', payload)).status, 404);
    assert.equal((await bob.request('PATCH', `/api/projects/${own._id}`, { parentProjectId: project._id })).status, 404);
    assert.equal((await bob.request('POST', `/api/projects/${own._id}/move`, { parentProjectId: project._id })).status, 404);
});

test('project pages do not open for another user', async () => {
    const project = await alice.createProject('page-secret');
    await alice.request('POST', `/api/projects/${project._id}/archive`);
    for (const path of [`/projects/${project._id}`, `/projects/new?parent=${project._id}`, '/projects/archived', '/dashboard']) {
        assert.ok(!(await bob.request('GET', path)).text.includes('page-secret'), path);
    }
    assert.ok((await alice.request('GET', `/projects/${project._id}`)).text.includes('page-secret'));
    assert.ok((await alice.request('GET', '/projects/archived')).text.includes('page-secret'));
});

test('task lists contain only tasks you created, whatever the filters', async () => {
    const project = await alice.createProject('tasks');
    const task = await alice.createTask(project._id, 'task-secret');
    // Data from the old shared version may still be assigned to someone else.
    await db.collection('items').updateOne({ _id: new ObjectId(task._id) }, { $set: { assigneeId: new ObjectId(bob.id) } });

    const from = new Date(Date.now() - 86_400_000).toISOString();
    const to = new Date(Date.now() + 86_400_000).toISOString();
    for (const path of [
        '/api/items', '/api/items?all=true', '/api/items?assignedByOthers=true',
        `/api/items?assigneeId=${alice.id}`, `/api/items?assigneeId=${bob.id}`, '/api/items?q=task-secret',
        `/api/people/${bob.id}/items?tab=all`, `/api/people/${bob.id}/items?tab=assigned`,
        `/api/people/${alice.id}/items?tab=all`,
        `/api/calendar/milestones?from=${from}&to=${to}`,
        '/api/assistant/context',
    ]) {
        assert.ok(!(await bob.request('GET', path)).text.includes('task-secret'), path);
    }
    assert.ok((await alice.request('GET', '/api/items')).text.includes('task-secret'));
    assert.ok((await alice.request('GET', `/api/items?projectId=${project._id}`)).text.includes('task-secret'));
    assert.ok((await alice.request('GET', `/api/calendar/milestones?from=${from}&to=${to}`)).text.includes('task-secret'));
});

test("another user's task cannot be read, changed or deleted", async () => {
    const project = await alice.createProject('single-task');
    const task = await alice.createTask(project._id, 'single-secret');
    const path = `/api/items/${task._id}`;
    const form = new FormData();
    form.set('itemData', JSON.stringify({ title: 'hijacked' }));

    assert.equal((await bob.request('GET', path)).status, 404);
    assert.equal((await bob.request('PATCH', path, { status: 'done' })).status, 404);
    assert.equal((await bob.request('PATCH', path, form)).status, 404);
    assert.equal((await bob.request('DELETE', path)).status, 404);

    const { status, body } = await alice.request('GET', path);
    assert.equal(status, 200);
    assert.equal(body.item.title, 'single-secret');
    assert.equal(body.item.status, 'todo');
});

test("tasks cannot be created in or moved to another user's project", async () => {
    const project = await alice.createProject('target');
    const own = await bob.createProject('bob-source');
    const task = await bob.createTask(own._id, 'bob-task');
    const payload = { title: 'intruder', description: 'x', type: 'task', projectId: project._id };
    assert.equal((await bob.request('POST', '/api/items', payload)).status, 404);
    assert.equal((await bob.request('PATCH', `/api/items/${task._id}`, { projectId: project._id })).status, 404);
    assert.equal((await alice.request('GET', `/api/items?projectId=${project._id}`)).body.data.length, 0);
});

test('tasks cannot be assigned to another user', async () => {
    const project = await alice.createProject('assign');
    const task = await alice.createTask(project._id, 'mine', { assigneeId: alice.id });
    const payload = { title: 'x', description: 'x', type: 'task', projectId: project._id, assigneeId: bob.id };
    assert.equal((await alice.request('POST', '/api/items', payload)).status, 400);
    assert.equal((await alice.request('PATCH', `/api/items/${task._id}`, { assigneeId: bob.id })).status, 400);
});

test("comments on another user's task cannot be read or added", async () => {
    const project = await alice.createProject('comments');
    const task = await alice.createTask(project._id, 'commented');
    const created = await alice.request('POST', '/api/comments', { itemId: task._id, content: 'comment-secret' });
    assert.equal(created.status, 201);

    assert.equal((await bob.request('GET', `/api/comments?itemId=${task._id}`)).status, 404);
    assert.equal((await bob.request('POST', '/api/comments', { itemId: task._id, content: 'hi' })).status, 404);
    assert.equal((await bob.request('GET', `/api/comments/counts?itemIds=${task._id}`)).body.counts[task._id] ?? 0, 0);
    assert.equal((await alice.request('GET', `/api/comments/counts?itemIds=${task._id}`)).body.counts[task._id], 1);
    assert.equal((await alice.request('GET', `/api/comments?itemId=${task._id}`)).body.comments.length, 1);
});

test('project and task activity reaches only the person who did it', async () => {
    const project = await alice.createProject('activity-secret');
    const task = await alice.createTask(project._id, 'activity-secret-task');
    await alice.request('PATCH', `/api/items/${task._id}`, { status: 'done' });
    await alice.request('PATCH', `/api/projects/${project._id}`, { name: 'activity-secret-2' });
    await alice.request('POST', '/api/comments', { itemId: task._id, content: 'activity-secret-comment' });
    await alice.request('DELETE', `/api/projects/${project._id}`);

    assert.ok((await alice.request('GET', '/api/activities?limit=100')).text.includes('activity-secret'));
    assert.ok(!(await bob.request('GET', '/api/activities?limit=100')).text.includes('activity-secret'));
});

test('resources are private and cannot be linked to another user\'s project', async () => {
    const project = await alice.createProject('resources');
    const own = await bob.createProject('bob-resources');
    const form = (projectId: string, title: string) => {
        const data = new FormData();
        data.set('externalUrl', 'https://example.test/file');
        data.set('title', title);
        data.set('projectId', projectId);
        return data;
    };
    assert.equal((await alice.request('POST', '/api/resources', form(project._id, 'resource-secret'))).status, 201);
    assert.equal((await bob.request('POST', '/api/resources', form(project._id, 'intruder'))).status, 404);
    assert.equal((await bob.request('POST', '/api/resources', form(own._id, 'bob-file'))).status, 201);

    assert.ok((await alice.request('GET', '/api/resources?limit=100')).text.includes('resource-secret'));
    for (const path of ['/api/resources?limit=100', '/resources', '/api/activities?limit=100']) {
        assert.ok(!(await bob.request('GET', path)).text.includes('resource-secret'), path);
    }
});

test("a shared roadmap does not expose a collaborator's linked tasks", async () => {
    const project = await alice.createProject('roadmap');
    const task = await alice.createTask(project._id, 'linked-secret');
    const now = new Date();
    const { insertedId } = await db.collection('roadmaps').insertOne({
        title: 'Shared', description: 'Shared', featureDescription: 'Shared', phases: [], status: 'draft', tags: [],
        createdByUserId: new ObjectId(alice.id), collaboratorUserIds: [new ObjectId(bob.id)], createdAt: now, updatedAt: now,
    });
    await db.collection('items').updateOne({ _id: new ObjectId(task._id) }, { $set: { roadmapId: insertedId } });

    const path = `/api/roadmaps/${insertedId}`;
    assert.ok((await alice.request('GET', path)).text.includes('linked-secret'));
    for (const url of [path, `/roadmaps/${insertedId}`, `/roadmaps/${insertedId}/print`]) {
        const { status, text } = await bob.request('GET', url);
        assert.equal(status, 200, url);
        assert.ok(!text.includes('linked-secret'), url);
    }
});

test('deleting a project removes its subprojects, tasks and comments straight away', async () => {
    const project = await alice.createProject('doomed');
    const child = await alice.createProject('doomed-child', { parentProjectId: project._id });
    const keep = await alice.createProject('kept');
    const tasks = await Promise.all([
        alice.createTask(project._id, 'doomed-task'),
        alice.createTask(child._id, 'doomed-child-task'),
    ]);
    const kept = await alice.createTask(keep._id, 'kept-task');
    await alice.request('POST', '/api/comments', { itemId: tasks[0]._id, content: 'doomed comment' });

    assert.equal((await alice.request('DELETE', `/api/projects/${project._id}`)).status, 200);

    const gone = [`projects/${project._id}`, `projects/${child._id}`, ...tasks.map(task => `items/${task._id}`)];
    for (const path of gone) {
        assert.equal((await alice.request('GET', `/api/${path}`)).status, 404, path);
    }
    assert.equal(await db.collection('comments').countDocuments({ itemId: new ObjectId(tasks[0]._id) }), 0);
    assert.equal((await alice.request('GET', `/api/items/${kept._id}`)).status, 200);
});

test('deleting a project keeps a resource that another project still uses', async () => {
    const project = await alice.createProject('first');
    const other = await alice.createProject('second');
    const data = new FormData();
    data.set('externalUrl', 'https://example.test/shared');
    data.set('title', 'shared-file');
    data.append('projectIds', project._id);
    data.append('projectIds', other._id);
    const only = new FormData();
    only.set('externalUrl', 'https://example.test/only');
    only.set('title', 'only-file');
    only.set('projectId', project._id);
    await alice.request('POST', '/api/resources', data);
    await alice.request('POST', '/api/resources', only);

    await alice.request('DELETE', `/api/projects/${project._id}`);

    const { body } = await alice.request('GET', `/api/resources?projectId=${other._id}`);
    assert.deepEqual(body.data.map((r: Json) => [r.title, r.projectId, r.projectIds]), [['shared-file', other._id, [other._id]]]);
    assert.ok(!(await alice.request('GET', '/api/resources?limit=100')).text.includes('only-file'));
});

test('the admin deletion request flow can no longer remove projects', async () => {
    const project = await alice.createProject('requested');
    const payload = { projectId: project._id, deletionMode: 'permanent', reason: 'Trying the old admin route' };
    assert.equal((await bob.request('POST', '/api/deletion-requests', payload)).status, 410);
    assert.equal((await bob.request('POST', `/api/deletion-requests/${new ObjectId()}/approve`)).status, 410);
    assert.equal((await alice.request('GET', `/api/projects/${project._id}`)).status, 200);
});

test('the owner can archive, restore, move and edit', async () => {
    const parent = await alice.createProject('parent');
    const project = await alice.createProject('own-flow');
    const task = await alice.createTask(project._id, 'own-task');
    const base = `/api/projects/${project._id}`;
    assert.equal((await alice.request('POST', `${base}/archive`)).status, 200);
    assert.ok(!(await alice.request('GET', '/api/projects?limit=100')).text.includes(project._id));
    assert.equal((await alice.request('POST', `${base}/unarchive`)).status, 200);
    assert.equal((await alice.request('POST', `${base}/move`, { parentProjectId: parent._id })).status, 200);
    assert.equal((await alice.request('PATCH', base, { name: 'renamed' })).body.project.name, 'renamed');
    assert.equal((await alice.request('PATCH', `/api/items/${task._id}`, { status: 'done' })).body.item.status, 'done');
    assert.equal((await alice.request('PATCH', `/api/items/${task._id}`, { status: 'todo' })).body.item.status, 'todo');
    const stats = (await alice.request('GET', `${base}?includeStats=true`)).body.project;
    assert.equal(stats.openTasksCount, 1);
    assert.equal((await alice.request('DELETE', `/api/items/${task._id}`)).status, 200);
});

test('ids that do not exist or are malformed return 404', async () => {
    for (const id of [new ObjectId().toString(), 'not-an-id']) {
        assert.equal((await alice.request('GET', `/api/projects/${id}`)).status, 404);
        assert.equal((await alice.request('GET', `/api/items/${id}`)).status, 404);
    }
});

test('user records never expose emails or calendar tokens', async () => {
    await db.collection('users').updateOne({ _id: new ObjectId(alice.id) }, { $set: { googleCalendarRefreshToken: 'token-secret' } });
    for (const account of [alice, bob]) {
        for (const path of [
            '/api/people', `/api/people/${alice.id}`, `/api/people/${bob.id}`, '/api/chat/presence',
            '/people', `/people/${account === alice ? bob.id : alice.id}`, '/chat',
        ]) {
            const { status, text } = await account.request('GET', path);
            assert.equal(status, 200, path);
            const other = account === alice ? bob : alice;
            assert.ok(!text.includes(`${other.id}@example.test`), path);
        }
        assert.ok((await account.request('GET', '/api/chat/presence')).text.includes('Alice'));
        assert.ok((await account.request('GET', '/api/people')).text.includes('Alice'));
        for (const path of ['/api/users', '/api/users?includeSuspended=true']) {
            const { status, body, text } = await account.request('GET', path);
            assert.equal(status, 200, path);
            assert.equal(body.users.find((user: Json) => user._id === alice.id)?.name, 'Alice');
            assert.ok(!text.includes('token-secret') && !text.includes('@example.test'), path);
            for (const user of body.users) {
                assert.deepEqual(Object.keys(user).filter(key => !['_id', 'name', 'avatarUrl', 'suspended'].includes(key)), []);
            }
        }
    }
    const updated = await alice.request('PATCH', `/api/users/${alice.id}`, { commentDigestMode: 'daily' });
    assert.equal(updated.body.user.commentDigestMode, 'daily');
    assert.equal(updated.body.user.notificationEnabled, false);
    assert.ok(!updated.text.includes('token-secret'));

    const invitationId = new ObjectId();
    const now = new Date();
    await db.collection('invitations').insertOne({
        _id: invitationId, email: 'invitee@example.test', name: 'Invitee', tokenHash: `test-${invitationId}`, status: 'pending',
        invitedByUserId: new ObjectId(alice.id), expiresAt: new Date(now.getTime() + 86_400_000), createdAt: now, updatedAt: now,
    });
    try {
        for (const path of ['/api/invitations', '/people']) {
            const { status, text } = await bob.request('GET', path);
            assert.equal(status, 200, path);
            assert.ok(text.includes('invitee@example.test'), path);
            assert.ok(!text.includes('token-secret'), path);
        }
    } finally {
        await db.collection('invitations').deleteOne({ _id: invitationId });
    }
});

test('only admins can change the platform name and icon', async () => {
    const before = (await alice.request('GET', '/api/platform-settings')).body.settings;
    const { status } = await alice.request('PATCH', '/api/platform-settings', { name: 'Renamed by a member' });
    assert.equal(status, 403);
    assert.equal((await alice.request('GET', '/api/platform-settings')).body.settings.name, before.name);
    assert.ok(!(await alice.request('GET', '/settings')).text.includes('Platform branding'));

    assert.equal((await bob.request('PATCH', '/api/platform-settings', { name: before.name })).status, 200);
    assert.ok((await bob.request('GET', '/settings')).text.includes('Platform branding'));
});

test('signed-out requests are refused', async () => {
    for (const path of ['/api/projects', '/api/items', '/api/resources', '/api/comments?itemId=x']) {
        assert.equal((await fetch(`${BASE_URL}${path}`)).status, 401, path);
    }
});
