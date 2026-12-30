import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { ChatService } from '@/lib/services/chat.service';
import { formatErrorResponse, AuthenticationError } from '@/lib/utils/errors';

/**
 * GET /api/chat/presence
 * All teammates with online (live WS) and lastSeen from DB.
 */
export async function GET() {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }
        const chat = new ChatService();
        const users = await chat.getPresenceList();
        return NextResponse.json({ users });
    } catch (error) {
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
