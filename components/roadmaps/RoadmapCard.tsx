'use client';

import Link from 'next/link';
import type { Roadmap, RoadmapStatus } from '@/lib/types/roadmap.types';

interface RoadmapCardProps {
    roadmap: Omit<Roadmap, 'phases'>;
    trackIndex?: number;
    progress?: number;
    phaseCount?: number;
    taskCount?: number;
    completedCount?: number;
    onDelete?: (id: string) => void;
}

const STATUS_LABELS: Record<RoadmapStatus, string> = {
    draft: 'Draft',
    active: 'Active',
    completed: 'Completed',
    archived: 'Archived',
};

function statusTone(status: string): { bg: string; color: string } {
    switch (status) {
        case 'active':
            return { bg: 'var(--g-accent-dim)', color: 'var(--g-accent)' };
        case 'completed':
            return { bg: 'rgba(79,163,126,0.15)', color: 'var(--g-done)' };
        case 'archived':
            return { bg: 'var(--oil-high)', color: 'var(--g-on-surface-variant)' };
        default:
            return { bg: 'var(--oil-high)', color: 'var(--g-on-surface-variant)' };
    }
}

function formatDate(d: Date): string {
    return new Date(d).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
    });
}

export function RoadmapCard({
    roadmap,
    trackIndex = 0,
    progress = 0,
    phaseCount = 0,
    taskCount = 0,
    completedCount = 0,
    onDelete,
}: RoadmapCardProps) {
    const orphanedCount = roadmap.tags.filter(t => t.startsWith('orphan:')).length;
    const cleanTags = roadmap.tags.filter(t => !t.startsWith('orphan:'));
    const tone = statusTone(roadmap.status);
    const trackId = String(trackIndex + 1).padStart(2, '0');
    const barWidth = Math.max(progress, progress > 0 ? 8 : 0);

    return (
        <Link
            href={`/roadmaps/${roadmap._id}`}
            className="group block rounded-2xl px-4 py-4 transition-all duration-300 hover:bg-[var(--oil-low)] md:px-5"
            style={{
                background: 'var(--oil-lowest)',
                border: '1px solid var(--gb-1)',
                boxShadow: 'var(--g-shadow-1)',
                backdropFilter: 'blur(32px)',
            }}
        >
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-center lg:gap-6">
                {/* Meta */}
                <div className="flex flex-col gap-2 lg:col-span-5">
                    <div className="flex flex-wrap items-center gap-2">
                        <span
                            className="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
                            style={{
                                background: 'var(--oil-highest)',
                                color: 'var(--g-on-surface)',
                                fontFamily: 'var(--font-jetbrains), monospace',
                            }}
                        >
                            TRACK-{trackId}
                        </span>
                        <span
                            className="rounded-full px-2 py-0.5 text-[11px] font-medium"
                            style={{ background: tone.bg, color: tone.color }}
                        >
                            {STATUS_LABELS[roadmap.status] ?? roadmap.status}
                        </span>
                        {orphanedCount > 0 && (
                            <span
                                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px]"
                                style={{
                                    background: 'rgba(226,87,76,0.12)',
                                    color: 'var(--g-error)',
                                }}
                            >
                                <span className="material-symbols-outlined text-[13px]">warning</span>
                                Remap needed
                            </span>
                        )}
                    </div>

                    <h3
                        className="text-[17px] font-semibold tracking-tight transition-colors group-hover:text-[var(--g-accent-hover)]"
                        style={{ color: 'var(--g-on-surface)' }}
                    >
                        {roadmap.title}
                    </h3>

                    {roadmap.description && (
                        <p
                            className="line-clamp-1 text-[13px]"
                            style={{ color: 'var(--g-on-surface-variant)' }}
                        >
                            {roadmap.description}
                        </p>
                    )}

                    <div
                        className="flex flex-wrap items-center gap-3 pt-0.5 text-[12px]"
                        style={{
                            color: 'var(--g-outline)',
                            fontFamily: 'var(--font-jetbrains), monospace',
                        }}
                    >
                        <span className="inline-flex items-center gap-1">
                            <span className="material-symbols-outlined text-[14px]">layers</span>
                            {phaseCount} phase{phaseCount !== 1 ? 's' : ''}
                        </span>
                        <span className="inline-flex items-center gap-1">
                            <span className="material-symbols-outlined text-[14px]">checklist</span>
                            {completedCount}/{taskCount} tasks
                        </span>
                        <span className="hidden sm:inline">Created {formatDate(roadmap.createdAt)}</span>
                    </div>

                    {cleanTags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                            {cleanTags.slice(0, 4).map(tag => (
                                <span
                                    key={tag}
                                    className="rounded-full px-2 py-0.5 text-[11px]"
                                    style={{
                                        background: 'var(--oil-high)',
                                        color: 'var(--g-on-surface-variant)',
                                    }}
                                >
                                    {tag}
                                </span>
                            ))}
                        </div>
                    )}
                </div>

                {/* Progress track */}
                <div className="flex flex-col justify-center gap-2 lg:col-span-7">
                    <div
                        className="relative flex h-11 items-center overflow-hidden rounded-xl p-1"
                        style={{ background: 'var(--oil-low)' }}
                    >
                        <div
                            className="pointer-events-none absolute inset-0 grid grid-cols-4 opacity-20"
                            style={{ borderColor: 'var(--g-outline)' }}
                        >
                            {[0, 1, 2, 3].map(i => (
                                <div
                                    key={i}
                                    className="h-full border-r"
                                    style={{ borderColor: 'var(--gb-2)' }}
                                />
                            ))}
                        </div>
                        <div
                            className="relative flex h-full items-center justify-between rounded-lg px-3 transition-all duration-500"
                            style={{
                                width: `${barWidth}%`,
                                minWidth: progress > 0 ? undefined : 0,
                                background:
                                    progress >= 90
                                        ? 'linear-gradient(90deg, var(--oil-bright), var(--g-accent))'
                                        : progress > 0
                                          ? 'linear-gradient(90deg, var(--oil-highest), var(--oil-bright))'
                                          : 'transparent',
                                boxShadow: progress > 0 ? 'var(--g-glow-sm)' : undefined,
                            }}
                        >
                            {progress > 0 && (
                                <>
                                    <span
                                        className="truncate text-[11px] font-semibold tracking-tight"
                                        style={{
                                            color: progress >= 50 ? 'var(--oil-base)' : 'var(--g-on-surface)',
                                            fontFamily: 'var(--font-jetbrains), monospace',
                                        }}
                                    >
                                        {progress >= 100
                                            ? 'Complete'
                                            : progress >= 50
                                              ? 'In flight'
                                              : 'Building'}
                                    </span>
                                    <span
                                        className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold"
                                        style={{
                                            background:
                                                progress >= 50
                                                    ? 'rgba(10,11,13,0.25)'
                                                    : 'var(--oil-high)',
                                            color:
                                                progress >= 50
                                                    ? 'var(--oil-base)'
                                                    : 'var(--g-on-surface)',
                                            fontFamily: 'var(--font-jetbrains), monospace',
                                        }}
                                    >
                                        {progress}%
                                    </span>
                                </>
                            )}
                            {progress === 0 && (
                                <span
                                    className="absolute left-3 text-[11px]"
                                    style={{
                                        color: 'var(--g-outline)',
                                        fontFamily: 'var(--font-jetbrains), monospace',
                                    }}
                                >
                                    Not started
                                </span>
                            )}
                        </div>
                    </div>

                    <div className="flex items-center justify-between px-1">
                        <span
                            className="text-[11px]"
                            style={{
                                color: 'var(--g-outline)',
                                fontFamily: 'var(--font-jetbrains), monospace',
                            }}
                        >
                            Updated {formatDate(roadmap.updatedAt)}
                        </span>
                        <span
                            className="inline-flex items-center gap-1 text-[12px] font-medium opacity-0 transition-opacity group-hover:opacity-100"
                            style={{ color: 'var(--g-accent)' }}
                        >
                            Open track
                            <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                        </span>
                    </div>

                    {onDelete && (
                        <button
                            type="button"
                            onClick={e => {
                                e.preventDefault();
                                e.stopPropagation();
                                onDelete(roadmap._id);
                            }}
                            className="self-start rounded-lg px-3 py-1.5 text-xs font-medium"
                            style={{
                                border: '1px solid rgba(226,87,76,0.25)',
                                color: 'var(--g-error)',
                            }}
                        >
                            Delete
                        </button>
                    )}
                </div>
            </div>
        </Link>
    );
}
