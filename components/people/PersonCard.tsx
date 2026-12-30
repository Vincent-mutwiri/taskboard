import Link from 'next/link';
import type { PeopleListEntry } from '@/lib/types/people.types';
import { getBadgeDefinition } from '@/lib/gamification/badges';

function roleTone(role: string): { bg: string; color: string } {
    if (role === 'admin') return { bg: 'var(--g-accent-dim)', color: 'var(--g-accent)' };
    if (role === 'pending') return { bg: 'rgba(226,87,76,0.12)', color: 'var(--g-error)' };
    return { bg: 'var(--oil-high)', color: 'var(--g-on-surface-variant)' };
}

export function PersonCard({ person }: { person: PeopleListEntry }) {
    const topBadges = person.badges
        .slice(0, 3)
        .map(badge => getBadgeDefinition(badge.id))
        .filter(Boolean);
    const tone = roleTone(person.user.role);

    return (
        <Link
            href={`/people/${person.user._id}`}
            className="rounded-2xl p-5 transition-all duration-200 hover:bg-[var(--oil-low)]"
            style={{
                background: 'var(--oil-lowest)',
                border: '1px solid var(--gb-1)',
                boxShadow: 'var(--g-shadow-1)',
            }}
        >
            <div className="flex items-start gap-4">
                {person.user.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                        src={person.user.avatarUrl}
                        alt=""
                        className="h-12 w-12 rounded-full object-cover"
                        style={{ border: '1px solid var(--gb-1)' }}
                    />
                ) : (
                    <div
                        className="flex h-12 w-12 items-center justify-center rounded-full text-lg font-bold"
                        style={{ background: 'var(--g-accent)', color: 'var(--g-on-primary)' }}
                    >
                        {person.user.name.charAt(0).toUpperCase()}
                    </div>
                )}
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <h2
                            className="truncate text-base font-semibold"
                            style={{ color: 'var(--g-on-surface)' }}
                        >
                            {person.user.name}
                        </h2>
                        <span
                            className="rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize"
                            style={tone}
                        >
                            {person.user.role}
                        </span>
                    </div>
                    <p className="truncate text-sm" style={{ color: 'var(--g-outline)' }}>
                        {person.user.email}
                    </p>
                </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2.5 text-sm">
                <Stat label="Tasks done" value={person.tasksCompleted} />
                <Stat label="Completion" value={`${person.completionPercentage}%`} />
                <Stat label="Points" value={person.points.allTime} />
                <Stat label="Streak" value={`${person.streak.current}d`} />
            </div>

            <div className="mt-4 flex min-h-7 items-center gap-1.5">
                {topBadges.length > 0 ? (
                    topBadges.map(
                        badge =>
                            badge && (
                                <span
                                    key={badge.id}
                                    title={badge.name}
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg"
                                    style={{
                                        background: 'var(--oil-high)',
                                        color: 'var(--g-accent)',
                                    }}
                                >
                                    <span className="material-symbols-outlined text-[16px]">
                                        {badge.icon}
                                    </span>
                                </span>
                            )
                    )
                ) : (
                    <span className="text-xs" style={{ color: 'var(--g-outline)' }}>
                        No badges yet
                    </span>
                )}
            </div>
        </Link>
    );
}

function Stat({ label, value }: { label: string; value: string | number }) {
    return (
        <div className="rounded-xl p-3" style={{ background: 'var(--oil-low)' }}>
            <p className="text-xs" style={{ color: 'var(--g-outline)' }}>
                {label}
            </p>
            <p className="mt-1 font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                {value}
            </p>
        </div>
    );
}
