import { ProjectService } from '@/lib/services/project.service';
import { ItemRepository } from '@/lib/db/repositories/item.repository';
import { MeetingRepository } from '@/lib/db/repositories/meeting.repository';
import type { Item } from '@/lib/types/item.types';
import type { Meeting } from '@/lib/types/meeting.types';
import type { ProjectWithStats } from '@/lib/types/project.types';
import { childrenOf, loadTreeIndex } from '@/lib/docs-ai/tree-context';

const MAX_PROJECTS = 50;
const MAX_ASSIGNED_ITEMS = 50;
const MAX_DUE_ITEMS = 30;
const MEETING_HORIZON_DAYS = 60;
const DUE_HORIZON_DAYS = 30;
const DESC_PREVIEW = 280;

export interface AssistantProjectSummary {
    id: string;
    name: string;
    description: string;
    tags: string[];
    openTasksCount: number;
    openBugsCount: number;
    backlogCount: number;
}

export interface AssistantItemSummary {
    id: string;
    title: string;
    type: string;
    status: string;
    priority: string;
    projectId: string;
    projectName: string;
    dueDate?: string;
    tags?: string[];
    description: string;
}

export interface AssistantMeetingSummary {
    id: string;
    title: string;
    scheduledAt?: string;
    durationMinutes: number;
    status: string;
    location?: string;
    meetingLink?: string;
    projectId?: string;
    projectName?: string;
    description: string;
}

export interface AssistantWorkspaceSnapshot {
    generatedAt: string;
    userId: string;
    projects: AssistantProjectSummary[];
    itemsAssignedToUser: AssistantItemSummary[];
    itemsWithDueDateInNext30Days: AssistantItemSummary[];
    meetingsNext60Days: AssistantMeetingSummary[];
}

function iso(d?: Date): string | undefined {
    if (!d) return undefined;
    const t = d instanceof Date ? d.getTime() : new Date(d).getTime();
    if (Number.isNaN(t)) return undefined;
    return new Date(t).toISOString();
}

function trimDesc(s: string): string {
    const t = s.trim();
    if (t.length <= DESC_PREVIEW) return t;
    return `${t.slice(0, DESC_PREVIEW)}…`;
}

function itemSummary(
    item: Item,
    projectNameById: Map<string, string>
): AssistantItemSummary {
    return {
        id: item._id,
        title: item.title,
        type: item.type,
        status: item.status,
        priority: item.priority,
        projectId: item.projectId,
        projectName: projectNameById.get(item.projectId) ?? item.projectId,
        dueDate: iso(item.dueDate),
        tags: item.tags?.slice(0, 12),
        description: trimDesc(item.description || ''),
    };
}

function meetingSummary(
    m: Meeting,
    projectNameById: Map<string, string>
): AssistantMeetingSummary {
    return {
        id: m._id,
        title: m.title,
        scheduledAt: iso(m.scheduledAt),
        durationMinutes: m.duration,
        status: m.status,
        location: m.location,
        meetingLink: m.meetingLink,
        projectId: m.projectId,
        projectName: m.projectId ? projectNameById.get(m.projectId) : undefined,
        description: trimDesc(m.description || ''),
    };
}

/**
 * Bounded MongoDB snapshot for the Gemini assistant and workspace UI.
 */
export async function getAssistantWorkspaceSnapshot(
    userId: string
): Promise<AssistantWorkspaceSnapshot> {
    const projectService = new ProjectService();
    const itemRepository = new ItemRepository();
    const meetingRepository = new MeetingRepository();

    const now = new Date();
    const meetingEnd = new Date(now);
    meetingEnd.setDate(meetingEnd.getDate() + MEETING_HORIZON_DAYS);

    const dueEnd = new Date(now);
    dueEnd.setDate(dueEnd.getDate() + DUE_HORIZON_DAYS);
    const dueStart = new Date(now);
    dueStart.setHours(0, 0, 0, 0);

    const projectsWithStats: ProjectWithStats[] = await projectService.getAllProjectsWithStats(userId);
    const projects = projectsWithStats.slice(0, MAX_PROJECTS);

    const projectNameById = new Map<string, string>();
    for (const p of projects) {
        projectNameById.set(p._id, p.name);
    }

    const assignedItems = await itemRepository.findByCreator(userId, {
        limit: MAX_ASSIGNED_ITEMS,
    });

    const dueSoon = await itemRepository.findByCreator(userId, {
        dueAfter: dueStart,
        dueBefore: dueEnd,
        limit: MAX_DUE_ITEMS,
    });

    const meetings = await meetingRepository.findInvolvingUserInDateRange(
        userId,
        now,
        meetingEnd
    );

    return {
        generatedAt: now.toISOString(),
        userId,
        projects: projects.map(p => ({
            id: p._id,
            name: p.name,
            description: trimDesc(p.description || ''),
            tags: p.tags?.slice(0, 12) ?? [],
            openTasksCount: p.openTasksCount,
            openBugsCount: p.openBugsCount,
            backlogCount: p.backlogCount,
        })),
        itemsAssignedToUser: assignedItems.map(i => itemSummary(i, projectNameById)),
        itemsWithDueDateInNext30Days: dueSoon.map(i => itemSummary(i, projectNameById)),
        meetingsNext60Days: meetings.map(m => meetingSummary(m, projectNameById)),
    };
}

/**
 * Bounded MongoDB snapshot for the Gemini assistant (JSON string).
 * Kept compact to limit token usage and latency.
 */
export async function buildAssistantContext(userId: string): Promise<string> {
    const [snapshot, docsOutline] = await Promise.all([
        getAssistantWorkspaceSnapshot(userId),
        buildDocsOutline().catch(() => [] as string[]),
    ]);
    return JSON.stringify({ ...snapshot, docsOutline });
}

const MAX_DOCS_OUTLINE_CHARS = 25_000;

/** "Path > To > Page | /docs/url | summary" — lets the assistant answer "where is X?". */
async function buildDocsOutline(): Promise<string[]> {
    const index = await loadTreeIndex();
    const lines: string[] = [];
    let size = 0;
    const walk = (parentId: string | null) => {
        for (const id of childrenOf(index, parentId)) {
            const n = index.nodes.get(id);
            if (!n) continue;
            const summary = n.summary ? ` | ${n.summary.replace(/\s+/g, ' ').slice(0, 100)}` : '';
            const line = `${n.path} | /docs/${n.slugPath}${summary}`;
            if (size + line.length > MAX_DOCS_OUTLINE_CHARS) return;
            lines.push(line);
            size += line.length;
            walk(id);
        }
    };
    walk(null);
    if (lines.length < index.nodes.size) lines.push(`…and ${index.nodes.size - lines.length} more docs (outline truncated)`);
    return lines;
}
