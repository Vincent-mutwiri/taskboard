import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { GamificationRepository } from '@/lib/db/repositories/gamification.repository';
import { getBadgeDefinition } from '@/lib/gamification/badges';
import { formatErrorResponse, AuthenticationError } from '@/lib/utils/errors';
import type { UserGamificationStats } from '@/lib/types/gamification.types';

/**
 * GET /api/gamification/me
 *
 * Returns the current user's gamification stats: points, streak, badges,
 * and all-time rank.
 */
export async function GET() {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        const repo = new GamificationRepository();
        const [record, rank] = await Promise.all([
            repo.getOrInit(session.userId),
            repo.getRankForUser(session.userId, 'allTime'),
        ]);

        const badges = record.badges.map(b => ({
            ...b,
            definition: getBadgeDefinition(b.id) ?? null,
        }));

        const stats: UserGamificationStats & { badgesWithDefs: typeof badges } = {
            points: {
                allTime: record.points.allTime,
                weekly: record.points.weekly,
                monthly: record.points.monthly,
            },
            streak: {
                current: record.streak.current,
                longest: record.streak.longest,
            },
            badges: record.badges,
            badgesWithDefs: badges,
            rank,
        };

        return NextResponse.json({ stats });
    } catch (error) {
        console.error('Error fetching gamification stats:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
