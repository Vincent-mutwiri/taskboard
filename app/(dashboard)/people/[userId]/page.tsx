import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth/session';
import { PeopleService } from '@/lib/services/people.service';
import { PersonStats } from '@/components/people/PersonStats';
import { PersonBadges } from '@/components/people/PersonBadges';
import { PersonItemsList } from '@/components/people/PersonItemsList';

export default async function PersonDetailPage({
    params,
}: {
    params: Promise<{ userId: string }>;
}) {
    const session = await getSession();
    if (!session.isAuthenticated) redirect('/login');

    const { userId } = await params;
    if (session.role === 'pending' && session.userId !== userId) {
        redirect('/pending-approval');
    }

    const person = await new PeopleService().getUserStats(userId);

    return (
        <div className="space-y-5">
            <Link
                href="/people"
                className="inline-flex items-center gap-1.5 text-sm font-medium"
                style={{ color: 'var(--g-on-surface-variant)' }}
            >
                <span className="material-symbols-outlined text-[18px]">arrow_back</span>
                People
            </Link>

            <header
                className="rounded-2xl p-5 sm:p-6"
                style={{
                    background: 'var(--oil-lowest)',
                    border: '1px solid var(--gb-1)',
                    boxShadow: 'var(--g-shadow-1)',
                }}
            >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                    {person.user.avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                            src={person.user.avatarUrl}
                            alt=""
                            className="h-20 w-20 rounded-full object-cover"
                            style={{ border: '1px solid var(--gb-1)' }}
                        />
                    ) : (
                        <div
                            className="flex h-20 w-20 items-center justify-center rounded-full text-2xl font-bold"
                            style={{ background: 'var(--g-accent)', color: 'var(--g-on-primary)' }}
                        >
                            {person.user.name.charAt(0).toUpperCase()}
                        </div>
                    )}
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h1
                                className="text-[26px] font-semibold tracking-tight md:text-[32px]"
                                style={{ color: 'var(--g-on-surface)', letterSpacing: '-0.02em' }}
                            >
                                {person.user.name}
                            </h1>
                            <span
                                className="rounded-full px-2.5 py-1 text-xs font-semibold capitalize"
                                style={{
                                    background: 'var(--oil-high)',
                                    color: 'var(--g-on-surface-variant)',
                                }}
                            >
                                {person.user.role}
                            </span>
                        </div>
                        <p className="mt-1" style={{ color: 'var(--g-on-surface-variant)' }}>
                            {person.user.email}
                        </p>
                        {person.user.role === 'pending' && (
                            <p className="mt-2 text-sm font-medium" style={{ color: 'var(--g-error)' }}>
                                Pending admin approval
                            </p>
                        )}
                    </div>
                </div>
            </header>

            <PersonStats person={person} />
            <PersonBadges badges={person.badges} />
            {session.userId === userId && <PersonItemsList userId={userId} />}
        </div>
    );
}
