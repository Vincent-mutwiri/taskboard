'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { Roadmap, RoadmapStatus } from '@/lib/types/roadmap.types';
import { RoadmapCard } from './RoadmapCard';

type RoadmapSummary = Omit<Roadmap, 'phases'> & {
    progress: number;
    phaseCount: number;
    taskCount: number;
    completedCount: number;
};

const FILTERS: { id: 'all' | RoadmapStatus; label: string }[] = [
    { id: 'all', label: 'All Tracks' },
    { id: 'active', label: 'Active' },
    { id: 'draft', label: 'Draft' },
    { id: 'completed', label: 'Completed' },
    { id: 'archived', label: 'Archived' },
];

interface RoadmapsDashboardProps {
    roadmaps: RoadmapSummary[];
}

export function RoadmapsDashboard({ roadmaps }: RoadmapsDashboardProps) {
    const [filter, setFilter] = useState<'all' | RoadmapStatus>('all');

    const filtered = useMemo(
        () => (filter === 'all' ? roadmaps : roadmaps.filter(r => r.status === filter)),
        [filter, roadmaps]
    );

    const activeCount = roadmaps.filter(r => r.status === 'active').length;
    const avgProgress =
        roadmaps.length === 0
            ? 0
            : Math.round(roadmaps.reduce((sum, r) => sum + r.progress, 0) / roadmaps.length);
    const totalPhases = roadmaps.reduce((sum, r) => sum + r.phaseCount, 0);

    return (
        <div className="relative w-full overflow-hidden">
            {/* Ambient glow */}
            <div
                className="pointer-events-none absolute -top-32 left-1/4 -z-10 h-96 w-96 rounded-full blur-3xl"
                style={{ background: 'rgba(62,140,130,0.08)' }}
            />
            <div
                className="pointer-events-none absolute top-40 right-0 -z-10 h-72 w-72 rounded-full blur-3xl"
                style={{ background: 'rgba(255,255,255,0.03)' }}
            />

            {/* Header */}
            <div className="mb-6 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                <div className="max-w-2xl space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                        <span
                            className="inline-block h-1.5 w-1.5 rounded-full animate-pulse"
                            style={{ background: 'var(--g-accent)' }}
                        />
                        <span
                            className="text-[11px] font-semibold uppercase tracking-[0.08em]"
                            style={{
                                color: 'var(--g-outline)',
                                fontFamily: 'var(--font-jetbrains), monospace',
                            }}
                        >
                            Strategic Planning Matrix
                        </span>
                        <span
                            className="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
                            style={{
                                background: 'var(--oil-high)',
                                color: 'var(--g-on-surface-variant)',
                                fontFamily: 'var(--font-jetbrains), monospace',
                            }}
                        >
                            {roadmaps.length} roadmap{roadmaps.length !== 1 ? 's' : ''}
                        </span>
                    </div>
                    <h1
                        className="text-[28px] font-semibold tracking-tight md:text-[32px]"
                        style={{ color: 'var(--g-on-surface)', letterSpacing: '-0.02em' }}
                    >
                        Roadmaps
                    </h1>
                    <p className="text-[14px] leading-relaxed" style={{ color: 'var(--g-on-surface-variant)' }}>
                        Turn feature briefs into phased implementation tracks — generate, publish, and
                        drive work items from a single strategic board.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 self-start lg:self-end">
                    <Link
                        href="/roadmaps/new"
                        className="inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-[13px] font-semibold transition-all duration-200 hover:opacity-95"
                        style={{
                            background: 'var(--g-accent)',
                            color: 'var(--g-on-primary)',
                            boxShadow: 'var(--g-glow-sm)',
                        }}
                    >
                        <span className="material-symbols-outlined text-[18px]">auto_awesome</span>
                        Generate AI Roadmap
                    </Link>
                </div>
            </div>

            {/* Filter + metrics strip */}
            <div
                className="mb-6 flex flex-col gap-4 rounded-2xl px-4 py-3 md:flex-row md:items-center md:justify-between"
                style={{
                    background: 'var(--oil-low)',
                    border: '1px solid var(--gb-1)',
                    backdropFilter: 'blur(24px)',
                }}
            >
                <div className="flex flex-wrap items-center gap-2">
                    {FILTERS.map(f => {
                        const active = filter === f.id;
                        return (
                            <button
                                key={f.id}
                                type="button"
                                onClick={() => setFilter(f.id)}
                                className="rounded-lg px-3.5 py-1.5 text-[13px] font-medium transition-all duration-150"
                                style={
                                    active
                                        ? {
                                              background: 'var(--g-on-surface)',
                                              color: 'var(--oil-base)',
                                          }
                                        : {
                                              background: 'var(--oil-high)',
                                              color: 'var(--g-on-surface-variant)',
                                          }
                                }
                            >
                                {f.label}
                            </button>
                        );
                    })}
                </div>

                <div
                    className="flex flex-wrap items-center gap-4 text-[12px]"
                    style={{
                        color: 'var(--g-outline)',
                        fontFamily: 'var(--font-jetbrains), monospace',
                    }}
                >
                    <div className="flex items-center gap-2">
                        <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ background: 'var(--g-accent)' }}
                        />
                        <span style={{ color: 'var(--g-on-surface)' }}>{activeCount} active</span>
                    </div>
                    <div className="hidden items-center gap-1.5 sm:flex">
                        <span className="material-symbols-outlined text-[15px]">layers</span>
                        <span>{totalPhases} phases</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[15px]">analytics</span>
                        <span>{avgProgress}% avg progress</span>
                    </div>
                </div>
            </div>

            {/* Empty */}
            {filtered.length === 0 && (
                <div
                    className="flex flex-col items-center justify-center rounded-2xl px-6 py-20 text-center"
                    style={{
                        background: 'var(--oil-lowest)',
                        border: '1px dashed var(--gb-2)',
                    }}
                >
                    <div
                        className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl"
                        style={{ background: 'var(--oil-high)', color: 'var(--g-accent)' }}
                    >
                        <span className="material-symbols-outlined text-[28px]">map</span>
                    </div>
                    <h2
                        className="mb-2 text-lg font-semibold"
                        style={{ color: 'var(--g-on-surface)' }}
                    >
                        {roadmaps.length === 0 ? 'No roadmaps yet' : 'No matches for this filter'}
                    </h2>
                    <p
                        className="mb-6 max-w-sm text-sm"
                        style={{ color: 'var(--g-on-surface-variant)' }}
                    >
                        {roadmaps.length === 0
                            ? 'Generate your first AI-powered implementation roadmap to turn a feature description into a structured, trackable plan.'
                            : 'Try another status filter or generate a new roadmap track.'}
                    </p>
                    {roadmaps.length === 0 && (
                        <Link
                            href="/roadmaps/new"
                            className="inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold"
                            style={{
                                background: 'var(--g-accent)',
                                color: 'var(--g-on-primary)',
                            }}
                        >
                            <span className="material-symbols-outlined text-[18px]">auto_awesome</span>
                            Generate First Roadmap
                        </Link>
                    )}
                </div>
            )}

            {/* Track grid */}
            {filtered.length > 0 && (
                <div className="space-y-3">
                    {filtered.map((roadmap, index) => (
                        <RoadmapCard
                            key={roadmap._id}
                            roadmap={roadmap}
                            trackIndex={index}
                            progress={roadmap.progress}
                            phaseCount={roadmap.phaseCount}
                            taskCount={roadmap.taskCount}
                            completedCount={roadmap.completedCount}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}
