import type { PointAction } from '@/lib/types/gamification.types';

export const POINT_VALUES: Record<PointAction, number> = {
    item_created: 5,
    item_completed: 10,
    project_created: 20,
    resource_uploaded: 8,
    meeting_organized: 15,
    meeting_attended: 10,
    chat_message_sent: 1,
    comment_added: 2,
    streak_bonus: 5,
};

/** Max chat message points earnable per calendar day */
export const CHAT_DAILY_CAP = 20;

/** Max comment points earnable per calendar day */
export const COMMENT_DAILY_CAP = 30;
