import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { InvitationService } from '@/lib/services/invitation.service';
import { AuthenticationError, formatErrorResponse } from '@/lib/utils/errors';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';

export async function POST(
    request: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) throw new AuthenticationError();

        await validateCsrfFromRequest(request);

        const { id } = await context.params;
        const invitation = await new InvitationService().approveUser(id, session.userId);

        return NextResponse.json({ invitation });
    } catch (error) {
        console.error('Error approving invitation:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
