import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { formatErrorResponse, AuthenticationError } from '@/lib/utils/errors';
import { CommentDigestService } from '@/lib/services/comment-digest.service';

const digestService = new CommentDigestService();

/**
 * GET /api/notifications/comment-digest
 * Vercel Cron entrypoint for daily comment digests and planner summaries.
 */
export async function GET(request: NextRequest) {
    try {
        const authHeader = request.headers.get('authorization');
        if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
            throw new AuthenticationError();
        }

        const result = await digestService.flushDailyUpdates({
            timeframeLabel: 'today',
        });

        return NextResponse.json({
            success: true,
            mode: digestService.getMode(),
            ...result,
        });
    } catch (error) {
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}

/**
 * POST /api/notifications/comment-digest
 * Trigger pending comment digest delivery.
 * - default: send for current user only
 * - body: { allUsers: true, timeframeLabel?: string } to flush all users
 */
export async function POST(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        const body = (await request.json().catch(() => ({}))) as {
            allUsers?: boolean;
            timeframeLabel?: string;
        };

        const result = await digestService.flushPending({
            userIds: body.allUsers ? undefined : [session.userId],
            timeframeLabel: body.timeframeLabel ?? 'today',
            includeDailySummary: true,
        });

        return NextResponse.json({
            success: true,
            mode: digestService.getMode(),
            ...result,
        });
    } catch (error) {
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
