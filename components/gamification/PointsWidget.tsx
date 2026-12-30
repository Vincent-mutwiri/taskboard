'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

interface PointsData {
    allTime: number;
    weekly: number;
    monthly: number;
}

interface PointsWidgetProps {
    rank?: number;
}

export function PointsWidget({ rank: rankProp }: PointsWidgetProps) {
    const [points, setPoints] = useState<PointsData | null>(null);
    const [rank, setRank] = useState<number | null>(rankProp ?? null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetch('/api/gamification/me', { credentials: 'same-origin' })
            .then(r => r.json())
            .then((d: { stats?: { points?: PointsData; rank?: number } }) => {
                setPoints(d.stats?.points ?? null);
                if (rankProp == null) setRank(d.stats?.rank ?? null);
            })
            .catch(console.error)
            .finally(() => setLoading(false));
    }, [rankProp]);

    if (loading) {
        return (
            <div 
                className="rounded-lg p-[13px] flex items-center justify-between gap-4 flex-wrap"
                style={{
                    background: 'var(--oil-lowest)',
                    border: '1px solid var(--gb-1)',
                    boxShadow: 'var(--g-shadow-1)',
                }}
            >
                <div className="flex items-center gap-6 flex-wrap">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg accent-badge">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M8 21h8M12 17v4M7 4h10v4a5 5 0 0 1-10 0V4Z"/><path d="M7 5H4a1 1 0 0 0-1 1c0 2.5 1.5 4 4 4M17 5h3a1 1 0 0 1 1 1c0 2.5-1.5 4-4 4"/>
                            </svg>
                        </div>
                        <div className="w-32 h-4 rounded" style={{ background: 'var(--oil-highest)' }}></div>
                    </div>
                </div>
            </div>
        );
    }

    const allTime = points?.allTime ?? 0;
    const weekly = points?.weekly ?? 0;
    const monthly = points?.monthly ?? 0;

    return (
        <div 
            className="rounded-lg p-[13px] flex items-center justify-between gap-4 flex-wrap"
            style={{
                background: 'var(--oil-lowest)',
                border: '1px solid var(--gb-1)',
                boxShadow: 'var(--g-shadow-1)',
            }}
        >
            <div className="flex min-w-0 items-center gap-6">
                <div className="flex min-w-0 items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg accent-badge flex-shrink-0">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M8 21h8M12 17v4M7 4h10v4a5 5 0 0 1-10 0V4Z"/><path d="M7 5H4a1 1 0 0 0-1 1c0 2.5 1.5 4 4 4M17 5h3a1 1 0 0 1 1 1c0 2.5-1.5 4-4 4"/>
                        </svg>
                    </div>
                    <div>
                        <div className="text-[13px] font-medium text-primary">
                            {allTime.toLocaleString()} points {rank != null && rank > 0 && (
                                <span className="text-[11px] px-[7px] py-[2px] rounded-[5px] ml-1.5" style={{ background: 'var(--oil-low)', color: 'var(--g-on-surface-variant)', fontFamily: 'var(--font-jetbrains), monospace' }}>
                                    rank #{rank}
                                </span>
                            )}
                        </div>
                        <div className="text-[11.5px]" style={{ color: 'var(--g-outline)' }}>
                            Weekly +{weekly} pts · Monthly +{monthly} pts
                        </div>
                    </div>
                </div>
            </div>
            <Link 
                href="/leaderboard" 
                className="shrink-0 text-[12.5px] font-medium flex items-center gap-1" 
                style={{ color: 'var(--g-accent)' }}
            >
                Leaderboard →
            </Link>
        </div>
    );
}
