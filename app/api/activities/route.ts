import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { ActivityService } from '@/lib/services/activity.service';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import { formatErrorResponse, AuthenticationError } from '@/lib/utils/errors';

const activityService = new ActivityService();
const userRepository = new UserRepository();

/**
 * GET /api/activities
 * Query: limit (default 40), skip (default 0)
 */
export async function GET(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        const searchParams = request.nextUrl.searchParams;
        const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '40', 10)));
        const skip = Math.max(0, parseInt(searchParams.get('skip') || '0', 10));

        const user = await userRepository.findById(session.userId);
        const lastRead = user?.lastReadActivityAt;

        const [activities, unreadCount, total] = await Promise.all([
            activityService.getFeedForUser(session.userId, limit, skip),
            activityService.getUnreadCount(session.userId, lastRead),
            activityService.countFeedForUser(session.userId),
        ]);

        return NextResponse.json({
            activities,
            unreadCount,
            total,
            lastReadActivityAt: lastRead ?? null,
        });
    } catch (error) {
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
