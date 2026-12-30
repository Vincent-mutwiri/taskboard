export type PointAction =
    | 'item_created'
    | 'item_completed'
    | 'project_created'
    | 'resource_uploaded'
    | 'meeting_organized'
    | 'meeting_attended'
    | 'chat_message_sent'
    | 'comment_added'
    | 'streak_bonus';

export interface EarnedBadge {
    id: string;
    awardedAt: Date;
}

export interface GamificationCounters {
    tasksCompleted: number;
    projectsCreated: number;
    resourcesUploaded: number;
    chatMessagesSent: number;
    meetingsOrganized: number;
    commentsAdded: number;
    /** Total chat points earned today (for daily cap enforcement) */
    chatPointsToday: number;
    /** "YYYY-MM-DD" UTC — the day chatPointsToday was last reset */
    chatPointsTodayDate: string;
    /** Total comment points earned today (for daily cap enforcement) */
    commentPointsToday: number;
    /** "YYYY-MM-DD" UTC — the day commentPointsToday was last reset */
    commentPointsTodayDate: string;
}

export interface UserGamification {
    _id: string;
    userId: string;
    points: {
        allTime: number;
        weekly: number;
        monthly: number;
        /** ISO date string of the Monday that started the current weekly period */
        weekStart: string;
        /** ISO date string of the 1st that started the current monthly period */
        monthStart: string;
    };
    streak: {
        current: number;
        longest: number;
        /** "YYYY-MM-DD" UTC date of last active day */
        lastActiveDate: string;
    };
    counters: GamificationCounters;
    badges: EarnedBadge[];
    updatedAt: Date;
}

export interface LeaderboardEntry {
    rank: number;
    userId: string;
    name: string;
    avatarUrl?: string;
    suspended?: boolean;
    points: number;
    badges: EarnedBadge[];
    streak: number;
}

export interface UserGamificationStats {
    points: {
        allTime: number;
        weekly: number;
        monthly: number;
    };
    streak: {
        current: number;
        longest: number;
    };
    badges: EarnedBadge[];
    rank: number;
}

export type LeaderboardPeriod = 'weekly' | 'monthly' | 'allTime';
