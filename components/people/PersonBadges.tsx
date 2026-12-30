import { getBadgeDefinition } from '@/lib/gamification/badges';
import type { EarnedBadge } from '@/lib/types/gamification.types';

export function PersonBadges({ badges }: { badges: EarnedBadge[] }) {
    if (badges.length === 0) {
        return (
            <section
                className="rounded-2xl p-5"
                style={{
                    background: 'var(--oil-lowest)',
                    border: '1px solid var(--gb-1)',
                    boxShadow: 'var(--g-shadow-1)',
                }}
            >
                <h2 className="text-base font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                    Badges
                </h2>
                <p className="mt-3 text-sm" style={{ color: 'var(--g-outline)' }}>
                    No badges earned yet.
                </p>
            </section>
        );
    }

    return (
        <section
            className="rounded-2xl p-5"
            style={{
                background: 'var(--oil-lowest)',
                border: '1px solid var(--gb-1)',
                boxShadow: 'var(--g-shadow-1)',
            }}
        >
            <h2 className="text-base font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                Badges
            </h2>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {badges.map(badge => {
                    const def = getBadgeDefinition(badge.id);
                    return (
                        <div
                            key={badge.id}
                            className="rounded-xl p-3"
                            style={{ background: 'var(--oil-low)' }}
                        >
                            <span
                                className="material-symbols-outlined text-[28px]"
                                style={{ color: 'var(--g-accent)' }}
                            >
                                {def?.icon ?? 'military_tech'}
                            </span>
                            <p
                                className="mt-2 text-sm font-semibold"
                                style={{ color: 'var(--g-on-surface)' }}
                            >
                                {def?.name ?? badge.id}
                            </p>
                            <p className="mt-1 text-xs" style={{ color: 'var(--g-outline)' }}>
                                {new Date(badge.awardedAt).toLocaleDateString()}
                            </p>
                        </div>
                    );
                })}
            </div>
        </section>
    );
}
