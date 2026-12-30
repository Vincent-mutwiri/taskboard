import type { LeaderboardEntry } from '@/lib/types/gamification.types';
import { getBadgeDefinition } from '@/lib/gamification/badges';

interface UserRankCardProps {
    entry: LeaderboardEntry;
    isCurrentUser?: boolean;
}

export function UserRankCard({ entry, isCurrentUser }: UserRankCardProps) {
    const topBadges = entry.badges.slice(0, 3);
    const suspended = entry.suspended === true;
    const topThree = entry.rank <= 3;

    return (
        <div
            className={`flex items-center gap-3 rounded-xl p-3.5 sm:gap-4 sm:p-4 ${suspended ? 'opacity-60' : ''}`}
            style={{
                background: isCurrentUser ? 'var(--g-accent-dim)' : 'var(--oil-low)',
                border: isCurrentUser
                    ? '1px solid rgba(62,140,130,0.35)'
                    : '1px solid var(--gb-1)',
            }}
        >
            <div
                className="w-9 shrink-0 text-center sm:w-10"
                style={{
                    color: topThree ? 'var(--g-accent)' : 'var(--g-outline)',
                    fontFamily: 'var(--font-jetbrains), monospace',
                }}
            >
                {topThree ? (
                    <span className="material-symbols-outlined text-[22px]">
                        {entry.rank === 1 ? 'trophy' : entry.rank === 2 ? 'military_tech' : 'workspace_premium'}
                    </span>
                ) : (
                    <span className="text-sm font-bold">#{entry.rank}</span>
                )}
            </div>

            <div className="shrink-0">
                {entry.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                        src={entry.avatarUrl}
                        alt={entry.name}
                        className={`h-10 w-10 rounded-full object-cover ${suspended ? 'grayscale' : ''}`}
                        style={{ border: '1px solid var(--gb-1)' }}
                    />
                ) : (
                    <div
                        className="flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold"
                        style={{
                            background: suspended ? 'var(--oil-high)' : 'var(--g-accent)',
                            color: 'var(--g-on-primary)',
                        }}
                    >
                        {entry.name.charAt(0).toUpperCase()}
                    </div>
                )}
            </div>

            <div className="min-w-0 flex-1">
                <p
                    className={`truncate text-sm font-semibold ${suspended ? 'line-through' : ''}`}
                    style={{ color: 'var(--g-on-surface)' }}
                >
                    {entry.name}
                    {suspended && (
                        <span className="ml-2 text-xs font-normal" style={{ color: 'var(--g-outline)' }}>
                            (suspended)
                        </span>
                    )}
                    {isCurrentUser && (
                        <span className="ml-2 text-xs font-normal" style={{ color: 'var(--g-accent)' }}>
                            (you)
                        </span>
                    )}
                </p>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                    {entry.streak > 0 && (
                        <span
                            className="inline-flex items-center gap-0.5 text-xs"
                            style={{ color: 'var(--g-accent)' }}
                        >
                            <span className="material-symbols-outlined text-[14px]">
                                local_fire_department
                            </span>
                            {entry.streak}
                        </span>
                    )}
                    {topBadges.map(b => {
                        const def = getBadgeDefinition(b.id);
                        return def ? (
                            <span
                                key={b.id}
                                title={def.name}
                                className="inline-flex h-5 w-5 items-center justify-center rounded"
                                style={{ background: 'var(--oil-high)', color: 'var(--g-accent)' }}
                            >
                                <span className="material-symbols-outlined text-[12px]">{def.icon}</span>
                            </span>
                        ) : null;
                    })}
                    {entry.badges.length > 3 && (
                        <span className="text-[11px]" style={{ color: 'var(--g-outline)' }}>
                            +{entry.badges.length - 3}
                        </span>
                    )}
                </div>
            </div>

            <div className="shrink-0 text-right">
                <p
                    className="text-lg font-bold"
                    style={{
                        color: topThree || isCurrentUser ? 'var(--g-accent)' : 'var(--g-on-surface)',
                        fontFamily: 'var(--font-jetbrains), monospace',
                    }}
                >
                    {entry.points.toLocaleString()}
                </p>
                <p className="text-[11px]" style={{ color: 'var(--g-outline)' }}>
                    pts
                </p>
            </div>
        </div>
    );
}
