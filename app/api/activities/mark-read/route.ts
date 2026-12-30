import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import { formatErrorResponse, AuthenticationError } from '@/lib/utils/errors';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';

const userRepository = new UserRepository();

/**
 * POST /api/activities/mark-read
 * Sets lastReadActivityAt to now (clears unread badge).
 */
export async function POST(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        await validateCsrfFromRequest(request);

        const now = new Date();
        const user = await userRepository.update(session.userId, { lastReadActivityAt: now });

        return NextResponse.json({
            success: true,
            lastReadActivityAt: user?.lastReadActivityAt ?? now,
        });
    } catch (error) {
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
