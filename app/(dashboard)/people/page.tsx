import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth/session';
import { InvitationRepository } from '@/lib/db/repositories/invitation.repository';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import { toUserDisplayInfo } from '@/lib/utils/user-display';
import { PeopleListCached } from '@/components/people/PeopleListCached';
import { InvitePersonButton } from '@/components/people/InvitePersonButton';
import { PendingApprovals } from '@/components/people/PendingApprovals';

export const metadata = {
    title: 'People',
    description: 'View teammates, performance, and access status',
};

export default async function PeoplePage() {
    const session = await getSession();
    if (!session.isAuthenticated) redirect('/login');
    if (session.role === 'pending') redirect(`/people/${session.userId}`);

    const pendingInvitations =
        session.role === 'admin' ? await getPendingInvitations() : [];

    return (
        <div className="w-full">
            <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
                <div className="space-y-1">
                    <h1
                        className="text-[26px] font-semibold tracking-tight md:text-[32px]"
                        style={{ color: 'var(--g-on-surface)', letterSpacing: '-0.02em' }}
                    >
                        People
                    </h1>
                    <p className="text-[14px]" style={{ color: 'var(--g-on-surface-variant)' }}>
                        Teammates, performance, badges, and access status.
                    </p>
                </div>
                <InvitePersonButton />
            </div>

            {session.role === 'admin' && <PendingApprovals invitations={pendingInvitations} />}

            <PeopleListCached />
        </div>
    );
}

async function getPendingInvitations() {
    const [invitations, users] = await Promise.all([
        new InvitationRepository().findPending(),
        new UserRepository().findAllIncludingSuspended(),
    ]);
    const userMap = new Map(users.map(user => [user._id, toUserDisplayInfo(user)]));
    return invitations.map(invitation => ({
        ...invitation,
        inviter: userMap.get(invitation.invitedByUserId),
        invitedUser: invitation.invitedUserId
            ? userMap.get(invitation.invitedUserId)
            : undefined,
    }));
}
