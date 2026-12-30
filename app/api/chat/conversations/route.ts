import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { ChatService } from '@/lib/services/chat.service';
import { formatErrorResponse, AuthenticationError } from '@/lib/utils/errors';

/**
 * GET /api/chat/conversations
 * Team chat + DM threads for the current user.
 */
export async function GET() {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }
        const chat = new ChatService();
        await chat.ensureTeamConversation();
        const conversations = await chat.listConversationsForUser(session.userId);
        return NextResponse.json({ conversations });
    } catch (error) {
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
