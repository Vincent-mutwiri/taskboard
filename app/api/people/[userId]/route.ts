import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { PeopleService } from '@/lib/services/people.service';
import { AuthenticationError, AuthorizationError, formatErrorResponse } from '@/lib/utils/errors';

export async function GET(
    _request: Request,
    context: { params: Promise<{ userId: string }> }
) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) throw new AuthenticationError();

        const { userId } = await context.params;
        if (session.role === 'pending' && session.userId !== userId) {
            throw new AuthorizationError('Pending users can only view their own profile');
        }

        const person = await new PeopleService().getUserStats(userId);
        return NextResponse.json({ person });
    } catch (error) {
        console.error('Error fetching person:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
