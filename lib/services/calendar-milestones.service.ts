import { ItemRepository } from '@/lib/db/repositories/item.repository';
import { MeetingRepository } from '@/lib/db/repositories/meeting.repository';
import { ProjectRepository } from '@/lib/db/repositories/project.repository';
import type { CalendarMilestone } from '@/lib/types/calendar.types';

export class CalendarMilestonesService {
    private items = new ItemRepository();
    private meetings = new MeetingRepository();
    private projects = new ProjectRepository();

    async getMilestonesForUser(
        userId: string,
        rangeStart: Date,
        rangeEnd: Date
    ): Promise<CalendarMilestone[]> {
        const [dueRows, createdRows, completedRows, meetingRows] = await Promise.all([
            this.items.findOwnedDueInRange(userId, rangeStart, rangeEnd),
            this.items.findOwnedCreatedInRange(userId, rangeStart, rangeEnd),
            this.items.findOwnedCompletedInRange(userId, rangeStart, rangeEnd),
            this.meetings.findInvolvingUserInDateRange(userId, rangeStart, rangeEnd),
        ]);

        const itemProjectIds = [...dueRows, ...createdRows, ...completedRows].map(i => i.projectId);
        const meetingProjectIds = meetingRows
            .map(m => m.projectId)
            .filter((id): id is string => Boolean(id));
        const allProjectIds = [...new Set([...itemProjectIds, ...meetingProjectIds])];
        const projectList = await this.projects.findOwnedByIds(allProjectIds, userId);
        const projectNameById = new Map(projectList.map(p => [p._id, p.name]));

        const deadlines: CalendarMilestone[] = dueRows.map(i => ({
            kind: 'deadline' as const,
            id: i._id,
            title: i.title,
            at: (i.dueDate ?? i.updatedAt).toISOString(),
            projectName: projectNameById.get(i.projectId),
            itemType: i.type,
            itemStatus: i.status,
        }));

        const created: CalendarMilestone[] = createdRows.map(i => ({
            kind: 'task_created' as const,
            id: i._id,
            title: i.title,
            at: i.createdAt.toISOString(),
            projectName: projectNameById.get(i.projectId),
            itemType: i.type,
            itemStatus: i.status,
        }));

        const completed: CalendarMilestone[] = completedRows.map(i => ({
            kind: 'task_completed' as const,
            id: i._id,
            title: i.title,
            at: i.updatedAt.toISOString(),
            projectName: projectNameById.get(i.projectId),
            itemType: i.type,
            itemStatus: i.status,
        }));

        const meetingMilestones: CalendarMilestone[] = meetingRows.map(m => ({
            kind: 'meeting' as const,
            id: m._id,
            title: m.title,
            at: new Date(m.scheduledAt).toISOString(),
            projectName: m.projectId ? projectNameById.get(m.projectId) : undefined,
            durationMinutes: m.duration,
        }));

        const combined = [
            ...deadlines,
            ...created,
            ...completed,
            ...meetingMilestones,
        ];
        combined.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
        return combined;
    }
}
