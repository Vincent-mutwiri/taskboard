import { getSession } from '@/lib/auth/session';
import { redirect } from 'next/navigation';
import { DashboardStats } from '@/components/dashboard/DashboardStats';
import { DashboardCalendar } from '@/components/dashboard/DashboardCalendar';
import { WorkItemListWrapper } from '@/components/dashboard/WorkItemListWrapper';
import { TeamActivity } from '@/components/dashboard/TeamActivity';
import { StreakWidget } from '@/components/gamification/StreakWidget';
import { PointsWidget } from '@/components/gamification/PointsWidget';
import { DashboardActions } from '@/components/dashboard/DashboardActions';

export default async function DashboardPage({
    searchParams,
}: {
    searchParams: Promise<{ itemId?: string; tab?: string }>;
}) {
    const session = await getSession();
    const { itemId: openItemId, tab } = await searchParams;
    const initialTab = tab === 'team' || tab === 'assigned' || tab === 'mine' ? tab : undefined;

    if (!session.isAuthenticated) {
        redirect('/login');
    }

    const currentDate = new Date().toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
    });
    const firstName = session.name.split(' ')[0] || session.name;

    return (
        <div className="flex w-full flex-col gap-3 sm:gap-4">
            <div className="flex items-end justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-[12px] text-outline" style={{ fontFamily: 'var(--font-jetbrains), monospace' }}>
                        {currentDate}
                    </p>
                    <h1 className="truncate text-[20px] font-semibold text-primary sm:text-[23px]" style={{ letterSpacing: '-0.2px' }}>
                        Welcome back, {firstName}
                    </h1>
                </div>
                <DashboardActions />
            </div>

            <DashboardStats userId={session.userId} />

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 sm:gap-4">
                <StreakWidget />
                <PointsWidget />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(340px,400px)]">
                <div className="min-w-0">
                    <WorkItemListWrapper userId={session.userId} openItemId={openItemId} initialTab={initialTab} />
                </div>
                <div className="grid min-w-0 grid-cols-1 content-start gap-3 sm:gap-4 lg:grid-cols-2 xl:grid-cols-1">
                    <TeamActivity currentUserId={session.userId} />
                    <DashboardCalendar />
                </div>
            </div>
        </div>
    );
}
