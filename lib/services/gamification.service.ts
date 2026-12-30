import {
    GamificationRepository,
    toUtcDateString,
    getWeekStart,
    getMonthStart,
} from '@/lib/db/repositories/gamification.repository';
import { POINT_VALUES, CHAT_DAILY_CAP, COMMENT_DAILY_CAP } from '@/lib/gamification/points';
import { BADGE_RULES } from '@/lib/gamification/badge-rules';
import type { PointAction, UserGamification, EarnedBadge } from '@/lib/types/gamification.types';

export class GamificationService {
    private repo = new GamificationRepository();

    /**
     * Award points for a user action, update streak, and check for new badges.
     * Safe to call fire-and-forget — all errors are caught and logged.
     */
    async awardPoints(userId: string, action: PointAction): Promise<void> {
        try {
            const record = await this.repo.getOrInit(userId);
            const now = new Date();
            const today = toUtcDateString(now);

            // --- Chat daily cap ---
            if (action === 'chat_message_sent') {
                const chatDate = record.counters.chatPointsTodayDate;
                const earnedToday = chatDate === today ? record.counters.chatPointsToday : 0;
                if (earnedToday >= CHAT_DAILY_CAP) return;
            }

            // --- Comment daily cap ---
            if (action === 'comment_added') {
                const commentDate = record.counters.commentPointsTodayDate;
                const earnedToday = commentDate === today ? record.counters.commentPointsToday : 0;
                if (earnedToday >= COMMENT_DAILY_CAP) return;
            }

            // --- Streak ---
            const streak = computeStreak(record, today);

            // --- Period reset ---
            const currentWeekStart = getWeekStart(now);
            const currentMonthStart = getMonthStart(now);
            const doWeeklyReset = record.points.weekStart !== currentWeekStart;
            const doMonthlyReset = record.points.monthStart !== currentMonthStart;

            const basePoints = POINT_VALUES[action];
            const totalPoints = basePoints + streak.bonusPoints;

            // --- Counter increments ---
            const counterInc = counterIncForAction(action);

            // Chat cap tracking
            const counterSet: Record<string, number | string> = {};
            if (action === 'chat_message_sent') {
                const chatDate = record.counters.chatPointsTodayDate;
                const prevToday = chatDate === today ? record.counters.chatPointsToday : 0;
                counterSet['chatPointsToday'] = prevToday + POINT_VALUES.chat_message_sent;
                counterSet['chatPointsTodayDate'] = today;
            }

            // Comment cap tracking
            if (action === 'comment_added') {
                const commentDate = record.counters.commentPointsTodayDate;
                const prevToday = commentDate === today ? record.counters.commentPointsToday : 0;
                counterSet['commentPointsToday'] = prevToday + POINT_VALUES.comment_added;
                counterSet['commentPointsTodayDate'] = today;
            }

            // --- Projected counters for badge detection ---
            const projectedCounters = {
                tasksCompleted: record.counters.tasksCompleted + (counterInc.tasksCompleted ?? 0),
                projectsCreated: record.counters.projectsCreated + (counterInc.projectsCreated ?? 0),
                resourcesUploaded: record.counters.resourcesUploaded + (counterInc.resourcesUploaded ?? 0),
                chatMessagesSent: record.counters.chatMessagesSent + (counterInc.chatMessagesSent ?? 0),
                meetingsOrganized: record.counters.meetingsOrganized + (counterInc.meetingsOrganized ?? 0),
                commentsAdded: record.counters.commentsAdded + (counterInc.commentsAdded ?? 0),
                streakCurrent: streak.newStreak.current,
                pointsAllTime: record.points.allTime + totalPoints,
            };

            const newBadges = detectNewBadges(record.badges, projectedCounters);

            await this.repo.applyUpdate(userId, {
                pointsDelta: totalPoints,
                weeklyReset: doWeeklyReset
                    ? { value: totalPoints, weekStart: currentWeekStart }
                    : undefined,
                monthlyReset: doMonthlyReset
                    ? { value: totalPoints, monthStart: currentMonthStart }
                    : undefined,
                streakSet: streak.changed ? streak.newStreak : undefined,
                counterInc,
                counterSet: Object.keys(counterSet).length > 0 ? counterSet : undefined,
                newBadges,
            });
        } catch (err) {
            console.error('[GamificationService] awardPoints error for user', userId, err);
        }
    }
}

// ── Pure helpers ─────────────────────────────────────────────────────────────

function computeStreak(
    record: UserGamification,
    today: string
): {
    newStreak: { current: number; longest: number; lastActiveDate: string };
    bonusPoints: number;
    changed: boolean;
} {
    const last = record.streak.lastActiveDate;

    if (last === today) {
        return { newStreak: record.streak, bonusPoints: 0, changed: false };
    }

    const yesterday = toUtcDateString(new Date(Date.now() - 86_400_000));
    const newCurrent = last === yesterday ? record.streak.current + 1 : 1;
    const newLongest = Math.max(record.streak.longest, newCurrent);

    return {
        newStreak: { current: newCurrent, longest: newLongest, lastActiveDate: today },
        bonusPoints: POINT_VALUES.streak_bonus,
        changed: true,
    };
}

function counterIncForAction(action: PointAction): Partial<Record<string, number>> {
    switch (action) {
        case 'item_completed':    return { tasksCompleted: 1 };
        case 'project_created':   return { projectsCreated: 1 };
        case 'resource_uploaded': return { resourcesUploaded: 1 };
        case 'chat_message_sent': return { chatMessagesSent: 1 };
        case 'meeting_organized': return { meetingsOrganized: 1 };
        case 'comment_added':     return { commentsAdded: 1 };
        default:                  return {};
    }
}

type BadgeCounters = {
    streakCurrent: number;
    tasksCompleted: number;
    projectsCreated: number;
    resourcesUploaded: number;
    chatMessagesSent: number;
    meetingsOrganized: number;
    commentsAdded: number;
    pointsAllTime: number;
};

function detectNewBadges(
    existingBadges: EarnedBadge[],
    counters: BadgeCounters
): EarnedBadge[] {
    const earned = new Set(existingBadges.map(b => b.id));
    const now = new Date();
    return BADGE_RULES
        .filter(rule => !earned.has(rule.id) && rule.check(counters))
        .map(rule => ({ id: rule.id, awardedAt: now }));
}
