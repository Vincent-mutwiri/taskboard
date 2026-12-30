'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useToast } from '@/components/providers/ToastProvider';
import { getGamificationChangedEventName } from '@/lib/utils/gamification-client';

interface GamificationResponse {
    stats?: {
        points?: {
            allTime?: number;
        };
        badgesWithDefs?: Array<{
            id: string;
            definition?: {
                name?: string;
            } | null;
        }>;
    };
}

interface Snapshot {
    allTimePoints: number;
    badgeIds: Set<string>;
    badgeNamesById: Record<string, string>;
}

interface Burst {
    id: number;
    count: number;
}

function randomBetween(min: number, max: number): number {
    return Math.random() * (max - min) + min;
}

export function GamificationCelebrationProvider() {
    const toast = useToast();
    const [bursts, setBursts] = useState<Burst[]>([]);
    const previousRef = useRef<Snapshot | null>(null);
    const toastTimeoutRef = useRef<number | null>(null);

    const seed = useMemo(() => Array.from({ length: 48 }, (_, i) => i), []);

    useEffect(() => {
        let mounted = true;

        const fireConfetti = (count: number) => {
            const id = Date.now() + Math.floor(Math.random() * 1000);
            setBursts(prev => [...prev, { id, count }]);
            window.setTimeout(() => {
                setBursts(prev => prev.filter(b => b.id !== id));
            }, 2200);
        };

        const fetchSnapshot = async (): Promise<Snapshot | null> => {
            const res = await fetch('/api/gamification/me', { credentials: 'same-origin', cache: 'no-store' });
            if (!res.ok) return null;
            const data = (await res.json()) as GamificationResponse;
            const allTimePoints = data.stats?.points?.allTime ?? 0;
            const badges = data.stats?.badgesWithDefs ?? [];
            const badgeIds = new Set(badges.map(b => b.id));
            const badgeNamesById: Record<string, string> = {};
            for (const badge of badges) {
                badgeNamesById[badge.id] = badge.definition?.name ?? badge.id;
            }
            return { allTimePoints, badgeIds, badgeNamesById };
        };

        const checkForMilestones = async () => {
            try {
                const current = await fetchSnapshot();
                if (!mounted || !current) return;

                if (!previousRef.current) {
                    previousRef.current = current;
                    return;
                }

                const previous = previousRef.current;
                const pointsDelta = current.allTimePoints - previous.allTimePoints;
                const unlockedBadgeIds = Array.from(current.badgeIds).filter(id => !previous.badgeIds.has(id));

                if (unlockedBadgeIds.length > 0) {
                    const label =
                        unlockedBadgeIds.length === 1
                            ? `Badge unlocked: ${current.badgeNamesById[unlockedBadgeIds[0]]}`
                            : `${unlockedBadgeIds.length} new badges unlocked`;
                    toast(label, 'success');
                    fireConfetti(40);
                }

                if (pointsDelta > 0) {
                    if (toastTimeoutRef.current) {
                        window.clearTimeout(toastTimeoutRef.current);
                    }
                    toastTimeoutRef.current = window.setTimeout(() => {
                        toast(`+${pointsDelta} points earned`, 'success');
                    }, unlockedBadgeIds.length > 0 ? 250 : 0);

                    if (unlockedBadgeIds.length === 0) {
                        fireConfetti(22);
                    }
                }

                previousRef.current = current;
            } catch {
                // Silent failure: celebrations should never block UI.
            }
        };

        const onFocus = () => {
            void checkForMilestones();
        };
        const onGamificationChanged = () => {
            void checkForMilestones();
        };

        void checkForMilestones();
        const interval = window.setInterval(() => void checkForMilestones(), 10000);
        window.addEventListener('focus', onFocus);
        window.addEventListener(getGamificationChangedEventName(), onGamificationChanged);

        return () => {
            mounted = false;
            window.clearInterval(interval);
            window.removeEventListener('focus', onFocus);
            window.removeEventListener(getGamificationChangedEventName(), onGamificationChanged);
            if (toastTimeoutRef.current) window.clearTimeout(toastTimeoutRef.current);
        };
    }, [toast]);

    return (
        <>
            <div className="pointer-events-none fixed inset-0 z-[205] overflow-hidden">
                {bursts.map(burst => (
                    <div key={burst.id} className="absolute inset-0">
                        {seed.slice(0, burst.count).map(i => (
                            <span
                                key={`${burst.id}-${i}`}
                                className="celebration-confetti"
                                style={{
                                    left: `${randomBetween(4, 96)}%`,
                                    animationDelay: `${randomBetween(0, 0.35)}s`,
                                    animationDuration: `${randomBetween(1.1, 1.9)}s`,
                                    transform: `rotate(${Math.floor(randomBetween(0, 360))}deg)`,
                                    backgroundColor: `hsl(${Math.floor(randomBetween(0, 360))} 90% 60%)`,
                                    ['--confetti-x' as string]: `${randomBetween(-120, 120)}px`,
                                }}
                            />
                        ))}
                    </div>
                ))}
            </div>
            <style jsx global>{`
                .celebration-confetti {
                    position: absolute;
                    top: -10px;
                    width: 8px;
                    height: 14px;
                    border-radius: 2px;
                    opacity: 0;
                    animation-name: celebration-fall;
                    animation-timing-function: cubic-bezier(0.2, 0.8, 0.25, 1);
                    animation-fill-mode: forwards;
                }

                @keyframes celebration-fall {
                    0% {
                        opacity: 1;
                        transform: translate3d(0, -10px, 0) rotate(0deg);
                    }
                    100% {
                        opacity: 0;
                        transform: translate3d(var(--confetti-x, 0px), 105vh, 0) rotate(720deg);
                    }
                }
            `}</style>
        </>
    );
}
