import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth/session';
import type { DashboardShellSession } from '@/lib/types/dashboard-shell.types';
import { DashboardHeader } from '@/components/layout/DashboardHeader';
import { Sidebar } from '@/components/layout/Sidebar';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { ActivityRealtimeProvider } from '@/components/providers/ActivityRealtimeProvider';
import { GamificationCelebrationProvider } from '@/components/providers/GamificationCelebrationProvider';
import { QueryProvider } from '@/components/providers/QueryProvider';
import { getPlatformSettings } from '@/lib/services/platform-settings.service';

export default async function DashboardLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const session = await getSession();
    if (!session.isAuthenticated) {
        redirect('/login');
    }
    const platformSettings = await getPlatformSettings();

    /** Plain object only — iron-session values are not safe to pass directly to client components. */
    const shellSession: DashboardShellSession = {
        userId: session.userId,
        email: session.email,
        name: session.name,
        ...(session.avatarUrl ? { avatarUrl: session.avatarUrl } : {}),
        ...(session.role ? { role: session.role } : {}),
    };

    return (
        <QueryProvider>
            <ActivityRealtimeProvider>
                <GamificationCelebrationProvider />
                <div className="glass-shell dark">
                    <DashboardHeader session={shellSession} platformName={platformSettings.name} />
                    <div className="flex min-w-0 w-full">
                        <Sidebar role={session.role} />
                        <main className="dashboard-main min-w-0 flex-1 overflow-x-clip px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8 pb-[max(6.25rem,calc(5.75rem+env(safe-area-inset-bottom)))] md:pb-[max(1rem,env(safe-area-inset-bottom))]">
                            {children}
                        </main>
                    </div>
                    <MobileBottomNav userId={session.userId} />
                </div>
            </ActivityRealtimeProvider>
        </QueryProvider>
    );
}
