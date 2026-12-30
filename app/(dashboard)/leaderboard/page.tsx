import { getSession } from '@/lib/auth/session';
import { redirect } from 'next/navigation';
import { LeaderboardTable } from '@/components/leaderboard/LeaderboardTable';
import { BADGE_DEFINITIONS } from '@/lib/gamification/badges';
import { POINT_VALUES } from '@/lib/gamification/points';
import { GamificationRepository } from '@/lib/db/repositories/gamification.repository';

const gamificationRepository = new GamificationRepository();

export const metadata = {
    title: 'Leaderboard',
    description: 'Earn points by completing work and collaborating',
};

const POINT_ACTIONS: {
    label: string;
    action: keyof typeof POINT_VALUES;
    icon: string;
}[] = [
    { label: 'Create a task', action: 'item_created', icon: 'add_task' },
    { label: 'Complete a task', action: 'item_completed', icon: 'check_circle' },
    { label: 'Create a project', action: 'project_created', icon: 'terminal' },
    { label: 'Upload a resource', action: 'resource_uploaded', icon: 'inventory_2' },
    { label: 'Organize a meeting', action: 'meeting_organized', icon: 'event' },
    { label: 'Attend a meeting', action: 'meeting_attended', icon: 'group' },
    { label: 'Send a chat message', action: 'chat_message_sent', icon: 'forum' },
    { label: 'Add a comment', action: 'comment_added', icon: 'chat_bubble' },
    { label: 'Daily streak bonus', action: 'streak_bonus', icon: 'local_fire_department' },
];

export default async function LeaderboardPage() {
    const session = await getSession();
    if (!session.isAuthenticated) redirect('/login');

    const userGamification = await gamificationRepository.getOrInit(session.userId);
    const earnedBadgeIds = new Set(userGamification.badges.map(b => b.id));

    return (
        <div className="w-full">
            <div className="mb-5 space-y-1 sm:mb-6">
                <h1
                    className="text-[26px] font-semibold tracking-tight md:text-[32px]"
                    style={{ color: 'var(--g-on-surface)', letterSpacing: '-0.02em' }}
                >
                    Leaderboard
                </h1>
                <p className="text-[14px]" style={{ color: 'var(--g-on-surface-variant)' }}>
                    Earn points by shipping work and collaborating with the team.
                </p>
            </div>

            <LeaderboardTable currentUserId={session.userId} />

            <div
                className="mt-6 rounded-2xl p-5"
                style={{
                    background: 'var(--oil-lowest)',
                    border: '1px solid var(--gb-1)',
                    boxShadow: 'var(--g-shadow-1)',
                }}
            >
                <h2 className="mb-4 text-base font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                    How to earn points
                </h2>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {POINT_ACTIONS.map(({ label, action, icon }) => (
                        <div
                            key={action}
                            className="flex items-center gap-3 rounded-xl p-3"
                            style={{ background: 'var(--oil-low)' }}
                        >
                            <span
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                                style={{
                                    background: 'var(--oil-high)',
                                    color: 'var(--g-accent)',
                                }}
                            >
                                <span className="material-symbols-outlined text-[18px]">{icon}</span>
                            </span>
                            <div className="min-w-0">
                                <p
                                    className="text-xs font-medium"
                                    style={{ color: 'var(--g-on-surface)' }}
                                >
                                    {label}
                                </p>
                                <p
                                    className="text-[11px] font-bold"
                                    style={{ color: 'var(--g-done)' }}
                                >
                                    +{POINT_VALUES[action]} pts
                                    {action === 'chat_message_sent' && (
                                        <span className="font-normal" style={{ color: 'var(--g-outline)' }}>
                                            {' '}
                                            /msg (cap 20/day)
                                        </span>
                                    )}
                                    {action === 'comment_added' && (
                                        <span className="font-normal" style={{ color: 'var(--g-outline)' }}>
                                            {' '}
                                            /comment (cap 30/day)
                                        </span>
                                    )}
                                </p>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            <div
                className="mt-5 rounded-2xl p-5"
                style={{
                    background: 'var(--oil-lowest)',
                    border: '1px solid var(--gb-1)',
                    boxShadow: 'var(--g-shadow-1)',
                }}
            >
                <h2 className="mb-4 text-base font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                    Available badges
                </h2>
                <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-6">
                    {BADGE_DEFINITIONS.map(def => {
                        const earned = earnedBadgeIds.has(def.id);
                        return (
                            <div
                                key={def.id}
                                title={def.description}
                                className="flex flex-col items-center rounded-xl border p-3 text-center"
                                style={{
                                    background: earned ? 'var(--g-accent-dim)' : 'var(--oil-low)',
                                    borderColor: earned
                                        ? 'rgba(62,140,130,0.35)'
                                        : 'var(--gb-1)',
                                    opacity: earned ? 1 : 0.55,
                                }}
                            >
                                <span
                                    className="material-symbols-outlined mb-1.5 text-[24px]"
                                    style={{ color: earned ? 'var(--g-accent)' : 'var(--g-outline)' }}
                                >
                                    {def.icon}
                                </span>
                                <p
                                    className="text-[10px] font-semibold leading-tight"
                                    style={{
                                        color: earned
                                            ? 'var(--g-on-surface)'
                                            : 'var(--g-on-surface-variant)',
                                    }}
                                >
                                    {def.name}
                                </p>
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
