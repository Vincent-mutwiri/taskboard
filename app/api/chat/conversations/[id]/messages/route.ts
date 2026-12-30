import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { ChatService } from '@/lib/services/chat.service';
import { formatErrorResponse, AuthenticationError, ValidationError } from '@/lib/utils/errors';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';
import { GamificationService } from '@/lib/services/gamification.service';

/**
 * GET /api/chat/conversations/[id]/messages
 * Query: before (ISO date) optional pagination
 */
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }
        const { id } = await params;
        const before = request.nextUrl.searchParams.get('before') ?? undefined;
        const chat = new ChatService();
        const messages = await chat.getMessages(id, session.userId, before);
        return NextResponse.json({ messages });
    } catch (error) {
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}

/**
 * POST /api/chat/conversations/[id]/messages
 * Body: { body: string }
 */
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        await validateCsrfFromRequest(request);
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }
        const { id } = await params;
        const json = (await request.json()) as { body?: string };
        if (typeof json.body !== 'string') {
            throw new ValidationError('body is required');
        }
        const chat = new ChatService();
        const message = await chat.sendMessage(session.userId, id, json.body);

        new GamificationService().awardPoints(session.userId, 'chat_message_sent');

        return NextResponse.json({ message });
    } catch (error) {
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
