'use client';

import { useState } from 'react';
import type { RoadmapPhase, RoadmapProgressStats, RoadmapTask } from '@/lib/types/roadmap.types';
import type { Item } from '@/lib/types/item.types';
import { RoadmapTaskCard } from './RoadmapTaskCard';

interface PhaseAccordionProps {
    phases: RoadmapPhase[];
    linkedItems: Item[];
    progressStats: RoadmapProgressStats;
    onConvertTask?: (phaseId: string, milestoneId: string, task: RoadmapTask) => void;
    onEditTask?: (phaseId: string, milestoneId: string, task: RoadmapTask) => void;
    onToggleCompleteTask?: (phaseId: string, milestoneId: string, task: RoadmapTask) => void;
    togglingTaskIds?: Set<string>;
}

export function PhaseAccordion({
    phases,
    linkedItems,
    progressStats,
    onConvertTask,
    onEditTask,
    onToggleCompleteTask,
    togglingTaskIds,
}: PhaseAccordionProps) {
    const [openPhaseIds, setOpenPhaseIds] = useState<Set<string>>(
        new Set(phases[0] ? [phases[0].id] : [])
    );
    const [openMilestoneIds, setOpenMilestoneIds] = useState<Set<string>>(new Set());

    const togglePhase = (id: string) => {
        setOpenPhaseIds(prev => {
            const next = new Set(prev);
            next.has(id) ? next.delete(id) : next.add(id);
            return next;
        });
    };

    const toggleMilestone = (id: string) => {
        setOpenMilestoneIds(prev => {
            const next = new Set(prev);
            next.has(id) ? next.delete(id) : next.add(id);
            return next;
        });
    };

    const phaseProgressMap = new Map(progressStats.phases.map(p => [p.phaseId, p.progress]));

    return (
        <div className="space-y-3">
            <div className="mb-1 flex items-baseline justify-between">
                <div>
                    <span
                        className="text-[11px] font-semibold uppercase tracking-[0.08em]"
                        style={{
                            color: 'var(--g-outline)',
                            fontFamily: 'var(--font-jetbrains), monospace',
                        }}
                    >
                        Release Gates
                    </span>
                    <h2
                        className="text-lg font-semibold tracking-tight"
                        style={{ color: 'var(--g-on-surface)' }}
                    >
                        Phase Tracks
                    </h2>
                </div>
                <span
                    className="text-[12px]"
                    style={{
                        color: 'var(--g-outline)',
                        fontFamily: 'var(--font-jetbrains), monospace',
                    }}
                >
                    {phases.length} phase{phases.length !== 1 ? 's' : ''}
                </span>
            </div>

            {phases.map((phase, phaseIndex) => {
                const isPhaseOpen = openPhaseIds.has(phase.id);
                const phaseProgress = phaseProgressMap.get(phase.id) ?? 0;

                return (
                    <div
                        key={phase.id}
                        className="overflow-hidden rounded-2xl"
                        style={{
                            background: 'var(--oil-lowest)',
                            border: '1px solid var(--gb-1)',
                            boxShadow: 'var(--g-shadow-1)',
                        }}
                    >
                        <button
                            type="button"
                            onClick={() => togglePhase(phase.id)}
                            className="flex w-full items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-[var(--oil-low)]"
                        >
                            <span
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold"
                                style={{
                                    background: 'var(--oil-highest)',
                                    color: 'var(--g-on-surface)',
                                    fontFamily: 'var(--font-jetbrains), monospace',
                                }}
                            >
                                {String(phaseIndex + 1).padStart(2, '0')}
                            </span>

                            <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-3">
                                    <span
                                        className="font-semibold"
                                        style={{ color: 'var(--g-on-surface)' }}
                                    >
                                        {phase.title}
                                    </span>
                                    {phase.estimatedDuration && (
                                        <span
                                            className="inline-flex items-center gap-1 text-xs"
                                            style={{ color: 'var(--g-outline)' }}
                                        >
                                            <span className="material-symbols-outlined text-[14px]">
                                                schedule
                                            </span>
                                            {phase.estimatedDuration}
                                        </span>
                                    )}
                                </div>
                                <div className="mt-2 flex items-center gap-3">
                                    <div
                                        className="h-1.5 flex-1 overflow-hidden rounded-full"
                                        style={{ background: 'var(--oil-high)' }}
                                    >
                                        <div
                                            className="h-full rounded-full transition-all duration-500"
                                            style={{
                                                width: `${phaseProgress}%`,
                                                background:
                                                    phaseProgress >= 100
                                                        ? 'var(--g-done)'
                                                        : 'var(--g-accent)',
                                            }}
                                        />
                                    </div>
                                    <span
                                        className="text-xs font-medium"
                                        style={{
                                            color: 'var(--g-on-surface-variant)',
                                            fontFamily: 'var(--font-jetbrains), monospace',
                                        }}
                                    >
                                        {phaseProgress}%
                                    </span>
                                </div>
                            </div>

                            <span
                                className="material-symbols-outlined text-[20px] transition-transform"
                                style={{
                                    color: 'var(--g-outline)',
                                    transform: isPhaseOpen ? 'rotate(180deg)' : undefined,
                                }}
                            >
                                expand_more
                            </span>
                        </button>

                        {isPhaseOpen && (
                            <div style={{ borderTop: '1px solid var(--gb-1)' }}>
                                {phase.description && (
                                    <p
                                        className="px-5 py-3 text-sm"
                                        style={{ color: 'var(--g-on-surface-variant)' }}
                                    >
                                        {phase.description}
                                    </p>
                                )}

                                {phase.milestones.map((milestone, mIndex) => {
                                    const isMilestoneOpen = openMilestoneIds.has(milestone.id);

                                    return (
                                        <div
                                            key={milestone.id}
                                            style={{
                                                borderTop: '1px solid var(--gb-1)',
                                                background: 'var(--oil-low)',
                                            }}
                                        >
                                            <button
                                                type="button"
                                                onClick={() => toggleMilestone(milestone.id)}
                                                className="flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-[var(--oil-mid)]"
                                            >
                                                <span
                                                    className="text-sm font-medium"
                                                    style={{
                                                        color: 'var(--g-outline)',
                                                        fontFamily:
                                                            'var(--font-jetbrains), monospace',
                                                    }}
                                                >
                                                    {phaseIndex + 1}.{mIndex + 1}
                                                </span>
                                                <div className="min-w-0 flex-1">
                                                    <span
                                                        className="font-medium"
                                                        style={{ color: 'var(--g-on-surface)' }}
                                                    >
                                                        {milestone.title}
                                                    </span>
                                                    {milestone.estimatedDuration && (
                                                        <span
                                                            className="ml-2 text-xs"
                                                            style={{ color: 'var(--g-outline)' }}
                                                        >
                                                            {milestone.estimatedDuration}
                                                        </span>
                                                    )}
                                                </div>
                                                <span
                                                    className="text-sm"
                                                    style={{ color: 'var(--g-outline)' }}
                                                >
                                                    {milestone.tasks.length} task
                                                    {milestone.tasks.length !== 1 ? 's' : ''}
                                                </span>
                                                <span
                                                    className="material-symbols-outlined text-[18px] transition-transform"
                                                    style={{
                                                        color: 'var(--g-outline)',
                                                        transform: isMilestoneOpen
                                                            ? 'rotate(180deg)'
                                                            : undefined,
                                                    }}
                                                >
                                                    expand_more
                                                </span>
                                            </button>

                                            {isMilestoneOpen && (
                                                <div className="space-y-2 px-5 pb-4 pt-1">
                                                    {milestone.tasks.map(task => (
                                                        <RoadmapTaskCard
                                                            key={task.id}
                                                            task={task}
                                                            linkedItems={linkedItems}
                                                            onConvert={
                                                                onConvertTask
                                                                    ? t =>
                                                                          onConvertTask(
                                                                              phase.id,
                                                                              milestone.id,
                                                                              t
                                                                          )
                                                                    : undefined
                                                            }
                                                            onEdit={
                                                                onEditTask
                                                                    ? t =>
                                                                          onEditTask(
                                                                              phase.id,
                                                                              milestone.id,
                                                                              t
                                                                          )
                                                                    : undefined
                                                            }
                                                            onToggleComplete={
                                                                onToggleCompleteTask
                                                                    ? t =>
                                                                          onToggleCompleteTask(
                                                                              phase.id,
                                                                              milestone.id,
                                                                              t
                                                                          )
                                                                    : undefined
                                                            }
                                                            togglingComplete={togglingTaskIds?.has(
                                                                task.id
                                                            )}
                                                        />
                                                    ))}
                                                    {milestone.tasks.length === 0 && (
                                                        <p
                                                            className="py-3 text-center text-sm"
                                                            style={{ color: 'var(--g-outline)' }}
                                                        >
                                                            No tasks in this milestone.
                                                        </p>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}

                                {phase.milestones.length === 0 && (
                                    <p
                                        className="px-5 py-4 text-center text-sm"
                                        style={{ color: 'var(--g-outline)' }}
                                    >
                                        No milestones in this phase.
                                    </p>
                                )}
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
}
