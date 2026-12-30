import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import { formatErrorResponse, AuthenticationError } from '@/lib/utils/errors';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';

/**
 * POST /api/chat/ping
 * Updates lastSeen while the user keeps the app open (no WebSocket send required).
 */
export async function POST(request: NextRequest) {
    try {
        await validateCsrfFromRequest(request);
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }
        const repo = new UserRepository();
        await repo.update(session.userId, { lastSeenAt: new Date() });
        return NextResponse.json({ ok: true });
    } catch (error) {
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
