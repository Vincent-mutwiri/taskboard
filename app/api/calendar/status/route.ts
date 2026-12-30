import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import { AuthenticationError, formatErrorResponse } from '@/lib/utils/errors';

export async function GET() {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        const users = new UserRepository();
        const user = await users.findById(session.userId);
        return NextResponse.json({
            connected: Boolean(user?.googleCalendarConnected && user?.googleCalendarRefreshToken),
        });
    } catch (error) {
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
