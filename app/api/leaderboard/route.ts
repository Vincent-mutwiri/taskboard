import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { GamificationRepository } from '@/lib/db/repositories/gamification.repository';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import { formatErrorResponse, AuthenticationError } from '@/lib/utils/errors';
import type { LeaderboardEntry, LeaderboardPeriod } from '@/lib/types/gamification.types';

const VALID_PERIODS: LeaderboardPeriod[] = ['weekly', 'monthly', 'allTime'];

/**
 * GET /api/leaderboard?period=weekly|monthly|allTime
 *
 * Returns top 50 users ranked by points for the requested period,
 * with user names and avatars joined in.
 */
export async function GET(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        const periodParam = request.nextUrl.searchParams.get('period') ?? 'allTime';
        const period = VALID_PERIODS.includes(periodParam as LeaderboardPeriod)
            ? (periodParam as LeaderboardPeriod)
            : 'allTime';

        const gamificationRepo = new GamificationRepository();
        const userRepo = new UserRepository();

        const [entries, allUsers] = await Promise.all([
            gamificationRepo.getLeaderboard(period, 50),
            userRepo.findAllIncludingSuspended(),
        ]);

        const userMap = new Map(allUsers.map(u => [u._id, u]));

        const leaderboard: LeaderboardEntry[] = entries
            .flatMap((entry, index) => {
                const user = userMap.get(entry.userId);
                if (!user) return [];
                const item: LeaderboardEntry = {
                    rank: index + 1,
                    userId: entry.userId,
                    name: user.name,
                    avatarUrl: user.avatarUrl,
                    suspended: user.suspended,
                    points: entry.points,
                    badges: entry.badges,
                    streak: entry.streak,
                };
                return [item];
            });

        // Find the current user's rank (may be beyond top 50)
        const currentUserRank = leaderboard.find(e => e.userId === session.userId)?.rank
            ?? (await gamificationRepo.getRankForUser(session.userId, period));

        return NextResponse.json({ leaderboard, currentUserRank, period });
    } catch (error) {
        console.error('Error fetching leaderboard:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
