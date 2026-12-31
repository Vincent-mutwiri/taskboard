import { ProjectRepository } from '@/lib/db/repositories/project.repository';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import type { DashboardQuickTaskProject } from './DashboardQuickTask';
import { WorkItemListClient } from './WorkItemListClient';

interface WorkItemListWrapperProps {
    userId: string;
    /** When set (e.g. from email link ?itemId=), open this item after load */
    openItemId?: string;
}

export async function WorkItemListWrapper({ userId, openItemId }: WorkItemListWrapperProps) {
    const [projects, users] = await Promise.all([
        new ProjectRepository().findAllByOwner(userId),
        new UserRepository().findAllIncludingSuspended(),
    ]);

    const projectMap = projects.reduce(
        (acc, project) => { acc[project._id] = project.name; return acc; },
        {} as Record<string, string>
    );

    const projectList: DashboardQuickTaskProject[] = projects.map((project) => ({
        _id: project._id,
        name: project.name,
        parentProjectId: project.parentProjectId,
    }));

    const userMap = users.reduce(
        (acc, user) => { acc[user._id] = { name: user.name, avatarUrl: user.avatarUrl, suspended: user.suspended }; return acc; },
        {} as Record<string, { name: string; avatarUrl?: string; suspended: boolean }>
    );

    return (
        <WorkItemListClient
            userId={userId}
            projects={projectMap}
            projectList={projectList}
            users={userMap}
            openItemId={openItemId}
        />
    );
}
