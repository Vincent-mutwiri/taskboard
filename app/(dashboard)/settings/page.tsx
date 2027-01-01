import { getSession } from '@/lib/auth/session';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import NotificationPreferences from '@/components/settings/NotificationPreferences';
import { BadgeGrid } from '@/components/gamification/BadgeGrid';
import { StreakWidget } from '@/components/gamification/StreakWidget';
import { PointsWidget } from '@/components/gamification/PointsWidget';
import PlatformBrandingSettings from '@/components/settings/PlatformBrandingSettings';
import { getPlatformSettings } from '@/lib/services/platform-settings.service';

const userRepository = new UserRepository();

export const metadata = {
    title: 'Settings',
    description: 'Profile and notification preferences',
};

function OilPanel({
    title,
    children,
    action,
}: {
    title: string;
    children: React.ReactNode;
    action?: React.ReactNode;
}) {
    return (
        <section
            className="mb-5 rounded-2xl p-5 sm:p-6"
            style={{
                background: 'var(--oil-lowest)',
                border: '1px solid var(--gb-1)',
                boxShadow: 'var(--g-shadow-1)',
            }}
        >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                    {title}
                </h2>
                {action}
            </div>
            {children}
        </section>
    );
}

export default async function SettingsPage() {
    const session = await getSession();
    if (!session.isAuthenticated) redirect('/login');

    const user = await userRepository.findById(session.userId);
    if (!user) redirect('/login');

    // The name and icon are shared by everyone, so only admins can change them.
    const platformSettings = session.role === 'admin' ? await getPlatformSettings() : null;

    return (
        <div className="w-full">
            <div className="mb-6 space-y-1 sm:mb-8">
                <h1
                    className="text-[26px] font-semibold tracking-tight md:text-[32px]"
                    style={{ color: 'var(--g-on-surface)', letterSpacing: '-0.02em' }}
                >
                    Settings
                </h1>
                <p className="text-[14px]" style={{ color: 'var(--g-on-surface-variant)' }}>
                    {platformSettings ? 'Profile, branding, gamification, and notifications.' : 'Profile, gamification, and notifications.'}
                </p>
            </div>

            <OilPanel title="Profile">
                <div className="flex items-center gap-4">
                    {user.avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                            src={user.avatarUrl}
                            alt={user.name}
                            className="h-16 w-16 rounded-full object-cover"
                            style={{ border: '1px solid var(--gb-1)' }}
                        />
                    ) : (
                        <div
                            className="flex h-16 w-16 items-center justify-center rounded-full text-2xl font-semibold"
                            style={{ background: 'var(--g-accent)', color: 'var(--g-on-primary)' }}
                        >
                            {user.name.charAt(0).toUpperCase()}
                        </div>
                    )}
                    <div className="min-w-0">
                        <p className="truncate text-lg font-medium" style={{ color: 'var(--g-on-surface)' }}>
                            {user.name}
                        </p>
                        <p className="truncate text-sm" style={{ color: 'var(--g-outline)' }}>
                            {user.email}
                        </p>
                    </div>
                </div>

                <dl
                    className="mt-5 grid grid-cols-1 gap-4 pt-5 sm:grid-cols-2"
                    style={{ borderTop: '1px solid var(--gb-1)' }}
                >
                    <div>
                        <dt className="text-sm" style={{ color: 'var(--g-outline)' }}>
                            Member since
                        </dt>
                        <dd className="mt-1 text-sm" style={{ color: 'var(--g-on-surface)' }}>
                            {new Date(user.createdAt).toLocaleDateString('en-US', {
                                year: 'numeric',
                                month: 'long',
                                day: 'numeric',
                            })}
                        </dd>
                    </div>
                    <div>
                        <dt className="text-sm" style={{ color: 'var(--g-outline)' }}>
                            Last updated
                        </dt>
                        <dd className="mt-1 text-sm" style={{ color: 'var(--g-on-surface)' }}>
                            {new Date(user.updatedAt).toLocaleDateString('en-US', {
                                year: 'numeric',
                                month: 'long',
                                day: 'numeric',
                            })}
                        </dd>
                    </div>
                </dl>
            </OilPanel>

            {platformSettings && (
                <OilPanel title="Platform branding">
                    <PlatformBrandingSettings initialSettings={platformSettings} />
                </OilPanel>
            )}

            <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <StreakWidget />
                <PointsWidget />
            </div>

            <OilPanel
                title="Badges"
                action={
                    <Link
                        href="/leaderboard"
                        className="inline-flex items-center gap-1 text-sm font-medium"
                        style={{ color: 'var(--g-accent)' }}
                    >
                        Leaderboard
                        <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                    </Link>
                }
            >
                <BadgeGrid />
            </OilPanel>

            <OilPanel title="Notifications">
                <NotificationPreferences
                    userId={user._id}
                    initialEnabled={user.notificationEnabled}
                    initialCommentDigestMode={user.commentDigestMode ?? 'instant'}
                />
            </OilPanel>
        </div>
    );
}
