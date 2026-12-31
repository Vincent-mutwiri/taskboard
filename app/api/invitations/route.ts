import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { InvitationRepository } from '@/lib/db/repositories/invitation.repository';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import { toUserDisplayInfo } from '@/lib/utils/user-display';
import { InvitationService } from '@/lib/services/invitation.service';
import { CreateInvitationSchema } from '@/lib/schemas/invitation.schema';
import { AuthenticationError, AuthorizationError, formatErrorResponse } from '@/lib/utils/errors';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';

export async function GET() {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) throw new AuthenticationError();
        if (session.role !== 'admin') throw new AuthorizationError('Only admins can view invitations');

        const [invitations, pendingUsers, users] = await Promise.all([
            new InvitationRepository().findPending(),
            new UserRepository().findPendingUsers(),
            new UserRepository().findAllIncludingSuspended(),
        ]);
        const userMap = new Map(users.map(user => [user._id, toUserDisplayInfo(user)]));

        return NextResponse.json({
            invitations: invitations.map(invitation => ({
                ...invitation,
                inviter: userMap.get(invitation.invitedByUserId),
                invitedUser: invitation.invitedUserId ? userMap.get(invitation.invitedUserId) : undefined,
            })),
            pendingUsers: pendingUsers.map(user => ({ ...toUserDisplayInfo(user), email: user.email })),
        });
    } catch (error) {
        console.error('Error listing invitations:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}

export async function POST(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) throw new AuthenticationError();
        if (session.role === 'pending') throw new AuthorizationError('Pending users cannot invite people');

        await validateCsrfFromRequest(request);

        const input = CreateInvitationSchema.parse(await request.json());
        const invitation = await new InvitationService().createInvitation({
            ...input,
            invitedByUserId: session.userId,
        });

        return NextResponse.json({ invitation }, { status: 201 });
    } catch (error) {
        console.error('Error creating invitation:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
