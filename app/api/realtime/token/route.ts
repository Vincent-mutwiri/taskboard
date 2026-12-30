import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { signWsToken } from '@/lib/realtime/ws-token';
import { formatErrorResponse, AuthenticationError } from '@/lib/utils/errors';

/**
 * GET /api/realtime/token
 * Short-lived token for WebSocket connection to /ws (custom server only).
 */
export async function GET() {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        const token = signWsToken(session.userId, 120_000);
        return NextResponse.json({ token, expiresIn: 120 });
    } catch (error) {
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
