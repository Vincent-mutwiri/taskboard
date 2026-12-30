import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { formatErrorResponse, AuthenticationError } from '@/lib/utils/errors';
import { getAssistantWorkspaceSnapshot } from '@/lib/assistant/build-context';
import { isGeminiConfigured } from '@/lib/services/gemini-assistant.service';

/**
 * GET /api/assistant/context
 * Live workspace snapshot for the assistant side panel.
 */
export async function GET() {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        const snapshot = await getAssistantWorkspaceSnapshot(session.userId);

        return NextResponse.json({
            configured: isGeminiConfigured(),
            model: process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash',
            userDisplayName: session.name || session.email || 'You',
            snapshot,
        });
    } catch (error) {
        console.error('Assistant context error:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
