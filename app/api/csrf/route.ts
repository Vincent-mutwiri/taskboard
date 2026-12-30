import { NextResponse } from 'next/server';
import { getCsrfToken } from '@/lib/auth/session';
import { formatErrorResponse, AuthenticationError } from '@/lib/utils/errors';
import { getSession } from '@/lib/auth/session';

/**
 * GET /api/csrf
 * Get a CSRF token for the current session
 */
export async function GET() {
    try {
        const session = await getSession();

        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        const token = await getCsrfToken();

        return NextResponse.json({ csrfToken: token });
    } catch (error) {
        console.error('Error generating CSRF token:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
