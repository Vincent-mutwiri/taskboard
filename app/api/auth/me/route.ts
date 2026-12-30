import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { formatErrorResponse } from '@/lib/utils/errors';

/**
 * GET /api/auth/me
 * Returns the current session user. Used by external embeds
 * (e.g. an external bug reporter) to detect sign-in state.
 */
export async function GET() {
    try {
        const session = await getSession();

        return NextResponse.json({
            authenticated: session.isAuthenticated,
            user: session.isAuthenticated
                ? {
                    _id: session.userId,
                    name: session.name,
                    email: session.email,
                    avatarUrl: session.avatarUrl,
                    role: session.role,
                }
                : null,
        });
    } catch (error) {
        console.error('Error reading session:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
