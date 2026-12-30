import type { ItemStatus, ItemType } from './item.types';

export type CalendarMilestoneKind =
    | 'deadline'
    | 'meeting'
    | 'task_created'
    | 'task_completed';

export interface CalendarMilestone {
    kind: CalendarMilestoneKind;
    id: string;
    title: string;
    /** ISO datetime — due, created, completed (done), or meeting start */
    at: string;
    projectName?: string;
    durationMinutes?: number;
    itemType?: ItemType;
    itemStatus?: ItemStatus;
}
