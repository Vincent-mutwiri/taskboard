'use client';

import { useCallback, useEffect, useState } from 'react';
import { UserRankCard } from './UserRankCard';
import type { LeaderboardEntry, LeaderboardPeriod } from '@/lib/types/gamification.types';

interface LeaderboardResponse {
    leaderboard: LeaderboardEntry[];
    currentUserRank: number;
    period: LeaderboardPeriod;
}

interface LeaderboardTableProps {
    currentUserId: string;
}

const PERIOD_LABELS: Record<LeaderboardPeriod, string> = {
    weekly: 'This Week',
    monthly: 'This Month',
    allTime: 'All Time',
};

export function LeaderboardTable({ currentUserId }: LeaderboardTableProps) {
    const [period, setPeriod] = useState<LeaderboardPeriod>('allTime');
    const [data, setData] = useState<LeaderboardResponse | null>(null);
    const [loading, setLoading] = useState(true);

    const fetchLeaderboard = useCallback(async (p: LeaderboardPeriod) => {
        setLoading(true);
        try {
            const res = await fetch(`/api/leaderboard?period=${p}`, {
                credentials: 'same-origin',
            });
            if (!res.ok) return;
            const json = (await res.json()) as LeaderboardResponse;
            setData(json);
        } catch (err) {
            console.error('LeaderboardTable: fetch failed', err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void fetchLeaderboard(period);
    }, [period, fetchLeaderboard]);

    const currentUserEntry = data?.leaderboard.find(e => e.userId === currentUserId);
    const isCurrentUserInTop = currentUserEntry != null;

    return (
        <div
            className="rounded-2xl overflow-hidden"
            style={{
                background: 'var(--oil-lowest)',
                border: '1px solid var(--gb-1)',
                boxShadow: 'var(--g-shadow-1)',
            }}
        >
            <div
                className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                style={{ borderBottom: '1px solid var(--gb-1)' }}
            >
                <h2
                    className="flex items-center gap-2 text-lg font-semibold"
                    style={{ color: 'var(--g-on-surface)' }}
                >
                    <span
                        className="material-symbols-outlined text-[22px]"
                        style={{ color: 'var(--g-accent)' }}
                    >
                        leaderboard
                    </span>
                    Rankings
                </h2>

                <div
                    className="flex w-full gap-1 overflow-x-auto rounded-xl p-1 scrollbar-none sm:w-auto"
                    style={{ background: 'var(--oil-low)', border: '1px solid var(--gb-1)' }}
                >
                    {(Object.keys(PERIOD_LABELS) as LeaderboardPeriod[]).map(p => {
                        const active = period === p;
                        return (
                            <button
                                key={p}
                                type="button"
                                onClick={() => setPeriod(p)}
                                className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors"
                                style={
                                    active
                                        ? {
                                              background: 'var(--g-on-surface)',
                                              color: 'var(--oil-base)',
                                          }
                                        : { color: 'var(--g-on-surface-variant)' }
                                }
                            >
                                {PERIOD_LABELS[p]}
                            </button>
                        );
                    })}
                </div>
            </div>

            <div className="p-4">
                {loading ? (
                    <div className="space-y-3">
                        {Array.from({ length: 5 }).map((_, i) => (
                            <div
                                key={i}
                                className="flex animate-pulse items-center gap-4 rounded-xl p-4"
                                style={{
                                    background: 'var(--oil-low)',
                                    border: '1px solid var(--gb-1)',
                                }}
                            >
                                <div
                                    className="h-8 w-8 rounded-full"
                                    style={{ background: 'var(--oil-high)' }}
                                />
                                <div
                                    className="h-10 w-10 rounded-full"
                                    style={{ background: 'var(--oil-high)' }}
                                />
                                <div className="flex-1 space-y-2">
                                    <div
                                        className="h-4 w-32 rounded"
                                        style={{ background: 'var(--oil-high)' }}
                                    />
                                    <div
                                        className="h-3 w-20 rounded"
                                        style={{ background: 'var(--oil-high)' }}
                                    />
                                </div>
                            </div>
                        ))}
                    </div>
                ) : !data || data.leaderboard.length === 0 ? (
                    <div className="py-12 text-center">
                        <span
                            className="material-symbols-outlined mb-3 text-[36px]"
                            style={{ color: 'var(--g-outline)' }}
                        >
                            emoji_events
                        </span>
                        <p style={{ color: 'var(--g-on-surface-variant)' }}>No entries yet.</p>
                        <p className="mt-1 text-sm" style={{ color: 'var(--g-outline)' }}>
                            Start completing tasks to earn points.
                        </p>
                    </div>
                ) : (
                    <div className="space-y-2">
                        {data.leaderboard.map(entry => (
                            <UserRankCard
                                key={entry.userId}
                                entry={entry}
                                isCurrentUser={entry.userId === currentUserId}
                            />
                        ))}

                        {!isCurrentUserInTop && data.currentUserRank > 0 && (
                            <>
                                <div className="my-2 flex items-center gap-2">
                                    <div
                                        className="h-px flex-1"
                                        style={{ borderTop: '1px dashed var(--gb-2)' }}
                                    />
                                    <span className="text-xs" style={{ color: 'var(--g-outline)' }}>
                                        your position
                                    </span>
                                    <div
                                        className="h-px flex-1"
                                        style={{ borderTop: '1px dashed var(--gb-2)' }}
                                    />
                                </div>
                                <UserRankCard
                                    entry={{
                                        rank: data.currentUserRank,
                                        userId: currentUserId,
                                        name: 'You',
                                        points: 0,
                                        badges: [],
                                        streak: 0,
                                    }}
                                    isCurrentUser
                                />
                            </>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
