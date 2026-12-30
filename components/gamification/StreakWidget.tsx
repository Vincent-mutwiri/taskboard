'use client';

import { useEffect, useState } from 'react';

interface StreakData {
    current: number;
    longest: number;
}

export function StreakWidget() {
    const [streak, setStreak] = useState<StreakData | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetch('/api/gamification/me', { credentials: 'same-origin' })
            .then(r => r.json())
            .then((d: { stats?: { streak?: StreakData } }) => {
                setStreak(d.stats?.streak ?? null);
            })
            .catch(console.error)
            .finally(() => setLoading(false));
    }, []);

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
                                <path d="M12 2s-5 5.5-5 10a5 5 0 0 0 10 0c0-1.5-.5-2.5-1.5-3.5.2 1.5-.5 2.5-1.5 2.5.5-2-1-3.5-2-6-.3 1.3-1.2 2.3-2 3.5C9.3 9.7 9 10.8 9 12"/>
                            </svg>
                        </div>
                        <div className="w-32 h-4 rounded" style={{ background: 'var(--oil-highest)' }}></div>
                    </div>
                </div>
            </div>
        );
    }

    const current = streak?.current ?? 0;
    const longest = streak?.longest ?? 0;

    return (
        <div 
            className="rounded-lg p-[13px] flex items-center justify-between gap-4 flex-wrap"
            style={{
                background: 'var(--oil-lowest)',
                border: '1px solid var(--gb-1)',
                boxShadow: 'var(--g-shadow-1)',
            }}
        >
            <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg accent-badge flex-shrink-0">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M12 2s-5 5.5-5 10a5 5 0 0 0 10 0c0-1.5-.5-2.5-1.5-3.5.2 1.5-.5 2.5-1.5 2.5.5-2-1-3.5-2-6-.3 1.3-1.2 2.3-2 3.5C9.3 9.7 9 10.8 9 12"/>
                        </svg>
                    </div>
                    <div className="min-w-0">
                        <div className="text-[13px] font-medium text-primary">
                            {current} day streak <span className="text-outline font-normal">· active</span>
                        </div>
                        <div className="text-[11.5px]" style={{ color: 'var(--g-outline)' }}>
                            Personal record: {longest} consecutive working days
                        </div>
                    </div>
                </div>
                <div className="flex shrink-0 gap-[3px]">
                    {[...Array(5)].map((_, i) => (
                        <span 
                            key={i} 
                            className="w-[5px] h-4 rounded-sm" 
                            style={{ background: i < current ? 'var(--g-accent)' : 'var(--oil-highest)' }}
                        />
                    ))}
                </div>
            </div>
        </div>
    );
}
