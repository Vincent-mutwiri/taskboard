import type { EarnedBadge, GamificationCounters, LeaderboardPeriod } from './gamification.types';
import type { Item } from './item.types';
import type { User, UserRole } from './user.types';

export interface PersonStats {
    user: Pick<User, '_id' | 'name' | 'email' | 'avatarUrl' | 'role' | 'suspended' | 'createdAt'>;
    tasksCreated: number;
    tasksAssigned: number;
    tasksCompleted: number;
    completionPercentage: number;
    bugsReported: number;
    bugsFixed: number;
    projectsCreated: number;
    projectsInvolved: number;
    points: {
        weekly: number;
        monthly: number;
        allTime: number;
    };
    badges: EarnedBadge[];
    streak: {
        current: number;
        longest: number;
        lastActiveDate: string;
    };
    counters: GamificationCounters;
    leaderboardRank: {
        weekly: number;
        monthly: number;
        allTime: number;
    };
}

export interface PeopleListEntry extends PersonStats {
    pendingApproval: boolean;
}

export interface PeopleItemsResult {
    data: Item[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    projectNames: Record<string, string>;
    assignees: Record<string, {
        name: string;
        avatarUrl?: string;
        suspended?: boolean;
    }>;
}

export type PeopleItemsTab = 'all' | 'created' | 'assigned';
export type PeopleUserRole = UserRole;
export type PeoplePeriod = LeaderboardPeriod;
