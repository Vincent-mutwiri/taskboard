import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { ChatService } from '@/lib/services/chat.service';
import { formatErrorResponse, AuthenticationError, ValidationError } from '@/lib/utils/errors';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';

/**
 * POST /api/chat/dm
 * Open or create a DM with a teammate. Body: { peerUserId: string }
 */
export async function POST(request: NextRequest) {
    try {
        await validateCsrfFromRequest(request);
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }
        const body = (await request.json()) as { peerUserId?: string };
        if (!body.peerUserId || typeof body.peerUserId !== 'string') {
            throw new ValidationError('peerUserId is required');
        }
        const chat = new ChatService();
        const conv = await chat.getOrCreateDm(session.userId, body.peerUserId);
        return NextResponse.json({ conversationId: conv._id });
    } catch (error) {
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
