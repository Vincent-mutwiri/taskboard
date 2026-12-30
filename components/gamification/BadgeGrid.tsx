'use client';

import { useEffect, useState } from 'react';
import { BADGE_DEFINITIONS } from '@/lib/gamification/badges';

interface EarnedBadgeWithDef {
    id: string;
    awardedAt: string;
    definition: {
        id: string;
        name: string;
        description: string;
        icon: string;
        category: string;
    } | null;
}

export function BadgeGrid() {
    const [badges, setBadges] = useState<EarnedBadgeWithDef[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetch('/api/gamification/me', { credentials: 'same-origin' })
            .then(r => r.json())
            .then((d: { stats?: { badgesWithDefs?: EarnedBadgeWithDef[] } }) => {
                setBadges(d.stats?.badgesWithDefs ?? []);
            })
            .catch(console.error)
            .finally(() => setLoading(false));
    }, []);

    const earnedIds = new Set(badges.map(b => b.id));

    if (loading) {
        return (
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
                {Array.from({ length: 6 }).map((_, i) => (
                    <div
                        key={i}
                        className="animate-pulse rounded-xl p-3"
                        style={{
                            background: 'var(--oil-low)',
                            border: '1px solid var(--gb-1)',
                        }}
                    >
                        <div
                            className="mx-auto mb-2 h-8 w-8 rounded-full"
                            style={{ background: 'var(--oil-high)' }}
                        />
                        <div
                            className="h-3 w-full rounded"
                            style={{ background: 'var(--oil-high)' }}
                        />
                    </div>
                ))}
            </div>
        );
    }

    return (
        <div>
            {badges.length > 0 && (
                <p className="mb-3 text-sm" style={{ color: 'var(--g-on-surface-variant)' }}>
                    You have earned{' '}
                    <strong style={{ color: 'var(--g-on-surface)' }}>{badges.length}</strong> of{' '}
                    {BADGE_DEFINITIONS.length} badges.
                </p>
            )}
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-6">
                {BADGE_DEFINITIONS.map(def => {
                    const earned = earnedIds.has(def.id);
                    const earnedBadge = badges.find(b => b.id === def.id);
                    return (
                        <div
                            key={def.id}
                            title={`${def.name}: ${def.description}`}
                            className="group relative flex flex-col items-center rounded-xl p-3 text-center"
                            style={{
                                background: earned ? 'var(--g-accent-dim)' : 'var(--oil-low)',
                                border: earned
                                    ? '1px solid rgba(62,140,130,0.35)'
                                    : '1px solid var(--gb-1)',
                                opacity: earned ? 1 : 0.5,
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
                            {earned && earnedBadge && (
                                <p
                                    className="mt-1 text-[9px]"
                                    style={{ color: 'var(--g-accent)' }}
                                >
                                    {new Date(earnedBadge.awardedAt).toLocaleDateString('en-US', {
                                        month: 'short',
                                        day: 'numeric',
                                    })}
                                </p>
                            )}
                            <div
                                className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 w-40 -translate-x-1/2 rounded-lg px-2 py-1.5 text-[10px] opacity-0 transition-opacity group-hover:opacity-100"
                                style={{
                                    background: 'var(--oil-highest)',
                                    color: 'var(--g-on-surface)',
                                    border: '1px solid var(--gb-2)',
                                }}
                            >
                                <p className="font-semibold">{def.name}</p>
                                <p style={{ color: 'var(--g-on-surface-variant)' }}>
                                    {def.description}
                                </p>
                                {!earned && (
                                    <p
                                        className="mt-1 text-[9px] italic"
                                        style={{ color: 'var(--g-outline)' }}
                                    >
                                        Not earned yet
                                    </p>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
