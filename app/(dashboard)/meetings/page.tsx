import { getSession } from '@/lib/auth/session';
import { redirect } from 'next/navigation';
import { MeetingsView } from '@/components/meetings/MeetingsView';

export const metadata = {
    title: 'Meetings',
    description: 'Schedule meetings and track action items',
};

export default async function MeetingsPage() {
    const session = await getSession();
    if (!session.isAuthenticated) redirect('/login');

    return (
        <div className="w-full">
            <div className="mb-5 space-y-1 sm:mb-6">
                <h1
                    className="text-[26px] font-semibold tracking-tight md:text-[32px]"
                    style={{ color: 'var(--g-on-surface)', letterSpacing: '-0.02em' }}
                >
                    Meetings
                </h1>
                <p className="text-[14px]" style={{ color: 'var(--g-on-surface-variant)' }}>
                    Schedule meetings and track action items.
                </p>
            </div>
            <MeetingsView />
        </div>
    );
}
