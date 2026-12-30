'use client';

import { useState } from 'react';
import type { RoadmapTask } from '@/lib/types/roadmap.types';
import type { Item } from '@/lib/types/item.types';

interface RoadmapTaskCardProps {
    task: RoadmapTask;
    linkedItems: Item[];
    onConvert?: (task: RoadmapTask) => void;
    onEdit?: (task: RoadmapTask) => void;
    onToggleComplete?: (task: RoadmapTask) => void;
    togglingComplete?: boolean;
    defaultExpanded?: boolean;
}

const ITEM_STATUS_LABELS: Record<string, string> = {
    backlog: 'Backlog',
    todo: 'To Do',
    in_progress: 'In Progress',
    blocked: 'Blocked',
    done: 'Done',
};

function itemStatusTone(status: string): { bg: string; color: string } {
    switch (status) {
        case 'done':
            return { bg: 'rgba(79,163,126,0.15)', color: 'var(--g-done)' };
        case 'in_progress':
            return { bg: 'var(--g-accent-dim)', color: 'var(--g-accent)' };
        case 'blocked':
            return { bg: 'rgba(226,87,76,0.12)', color: 'var(--g-error)' };
        default:
            return { bg: 'var(--oil-high)', color: 'var(--g-on-surface-variant)' };
    }
}

export function RoadmapTaskCard({
    task,
    linkedItems,
    onConvert,
    onEdit,
    onToggleComplete,
    togglingComplete = false,
    defaultExpanded = false,
}: RoadmapTaskCardProps) {
    const [expanded, setExpanded] = useState(defaultExpanded);

    const taskLinkedItems = linkedItems.filter(i => task.linkedTaskIds.includes(i._id));
    const isConverted = taskLinkedItems.length > 0;
    const allDone = isConverted && taskLinkedItems.every(i => i.status === 'done');
    const isComplete = task.completed === true || allDone;

    const borderColor = isComplete
        ? 'rgba(79,163,126,0.35)'
        : isConverted
          ? 'rgba(62,140,130,0.35)'
          : 'var(--gb-1)';
    const bg = isComplete
        ? 'rgba(79,163,126,0.06)'
        : isConverted
          ? 'rgba(62,140,130,0.05)'
          : 'var(--oil-mid)';

    return (
        <div
            className="rounded-xl transition-colors"
            style={{ background: bg, border: `1px solid ${borderColor}` }}
        >
            <div className="flex w-full items-start gap-2 px-4 py-3">
                <button
                    type="button"
                    onClick={() => setExpanded(v => !v)}
                    className="flex min-w-0 flex-1 items-start gap-3 text-left"
                >
                    <span
                        className="material-symbols-outlined mt-0.5 text-[18px]"
                        style={{
                            color: isComplete
                                ? 'var(--g-done)'
                                : isConverted
                                  ? 'var(--g-accent)'
                                  : 'var(--g-outline)',
                        }}
                    >
                        {isComplete ? 'check_circle' : isConverted ? 'link' : 'task_alt'}
                    </span>
                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                            <span
                                className={`font-medium ${isComplete ? 'line-through opacity-60' : ''}`}
                                style={{ color: 'var(--g-on-surface)' }}
                            >
                                {task.title}
                            </span>
                            {task.estimatedHours > 0 && (
                                <span
                                    className="rounded-full px-2 py-0.5 text-xs"
                                    style={{
                                        background: 'var(--oil-high)',
                                        color: 'var(--g-on-surface-variant)',
                                    }}
                                >
                                    ~{task.estimatedHours}h
                                </span>
                            )}
                            {isComplete && (
                                <span
                                    className="rounded-full px-2 py-0.5 text-xs font-medium"
                                    style={{
                                        background: 'rgba(79,163,126,0.15)',
                                        color: 'var(--g-done)',
                                    }}
                                >
                                    Completed
                                </span>
                            )}
                        </div>
                        <p
                            className="mt-0.5 line-clamp-1 text-sm"
                            style={{ color: 'var(--g-on-surface-variant)' }}
                        >
                            {task.objective}
                        </p>
                    </div>
                </button>

                {onToggleComplete && (
                    <button
                        type="button"
                        onClick={() => onToggleComplete(task)}
                        disabled={togglingComplete}
                        title={isComplete ? 'Mark as not complete' : 'Mark as complete'}
                        className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs transition-colors disabled:opacity-50"
                        style={
                            isComplete
                                ? {
                                      borderColor: 'var(--g-done)',
                                      background: 'var(--g-done)',
                                      color: 'var(--oil-base)',
                                  }
                                : {
                                      borderColor: 'var(--gb-2)',
                                      color: 'transparent',
                                  }
                        }
                    >
                        <span className="material-symbols-outlined text-[14px]">check</span>
                    </button>
                )}

                <button
                    type="button"
                    onClick={() => setExpanded(v => !v)}
                    className="mt-0.5 shrink-0"
                    style={{ color: 'var(--g-outline)' }}
                >
                    <span
                        className="material-symbols-outlined text-[18px] transition-transform"
                        style={{ transform: expanded ? 'rotate(180deg)' : undefined }}
                    >
                        expand_more
                    </span>
                </button>
            </div>

            {taskLinkedItems.length > 0 && (
                <div className="flex flex-wrap gap-1.5 px-4 pb-2">
                    {taskLinkedItems.map(item => {
                        const tone = itemStatusTone(item.status);
                        return (
                            <span
                                key={item._id}
                                className="rounded-full px-2.5 py-0.5 text-xs font-medium"
                                style={{ background: tone.bg, color: tone.color }}
                                title={item.title}
                            >
                                {ITEM_STATUS_LABELS[item.status] ?? item.status}
                            </span>
                        );
                    })}
                </div>
            )}

            {expanded && (
                <div className="px-4 py-4" style={{ borderTop: '1px solid var(--gb-1)' }}>
                    <div className="mb-4">
                        <h4
                            className="mb-1 text-[11px] font-semibold uppercase tracking-wider"
                            style={{
                                color: 'var(--g-outline)',
                                fontFamily: 'var(--font-jetbrains), monospace',
                            }}
                        >
                            Objective
                        </h4>
                        <p className="text-sm" style={{ color: 'var(--g-on-surface)' }}>
                            {task.objective}
                        </p>
                    </div>

                    {task.implementation.length > 0 && (
                        <div className="mb-4">
                            <h4
                                className="mb-1 text-[11px] font-semibold uppercase tracking-wider"
                                style={{
                                    color: 'var(--g-outline)',
                                    fontFamily: 'var(--font-jetbrains), monospace',
                                }}
                            >
                                Implementation
                            </h4>
                            <ol className="space-y-1 text-sm" style={{ color: 'var(--g-on-surface)' }}>
                                {task.implementation.map((step, i) => (
                                    <li key={i} className="flex gap-2">
                                        <span
                                            className="shrink-0 font-medium"
                                            style={{ color: 'var(--g-outline)' }}
                                        >
                                            {i + 1}.
                                        </span>
                                        <span>{step}</span>
                                    </li>
                                ))}
                            </ol>
                        </div>
                    )}

                    <div className="mb-4">
                        <h4
                            className="mb-1 text-[11px] font-semibold uppercase tracking-wider"
                            style={{
                                color: 'var(--g-outline)',
                                fontFamily: 'var(--font-jetbrains), monospace',
                            }}
                        >
                            Test Requirements
                        </h4>
                        <p className="text-sm" style={{ color: 'var(--g-on-surface)' }}>
                            {task.testRequirements}
                        </p>
                    </div>

                    <div className="mb-4">
                        <h4
                            className="mb-1 text-[11px] font-semibold uppercase tracking-wider"
                            style={{
                                color: 'var(--g-outline)',
                                fontFamily: 'var(--font-jetbrains), monospace',
                            }}
                        >
                            Demo
                        </h4>
                        <p className="text-sm" style={{ color: 'var(--g-on-surface)' }}>
                            {task.demoDescription}
                        </p>
                    </div>

                    {task.tags.length > 0 && (
                        <div className="mb-4 flex flex-wrap gap-1.5">
                            {task.tags.map(tag => (
                                <span
                                    key={tag}
                                    className="rounded-full px-2 py-0.5 text-xs"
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

                    <div className="flex flex-wrap gap-2">
                        {onConvert && (
                            <button
                                type="button"
                                onClick={() => onConvert(task)}
                                className="rounded-lg px-4 py-2 text-sm font-medium transition-opacity hover:opacity-90"
                                style={
                                    isConverted
                                        ? {
                                              border: '1px solid var(--gb-2)',
                                              color: 'var(--g-accent)',
                                              background: 'transparent',
                                          }
                                        : {
                                              background: 'var(--g-accent)',
                                              color: 'var(--g-on-primary)',
                                          }
                                }
                            >
                                {isConverted ? 'Add Another Work Item' : 'Convert to Task'}
                            </button>
                        )}
                        {onEdit && (
                            <button
                                type="button"
                                onClick={() => onEdit(task)}
                                className="rounded-lg px-4 py-2 text-sm font-medium"
                                style={{
                                    border: '1px solid var(--gb-1)',
                                    color: 'var(--g-on-surface)',
                                    background: 'var(--oil-high)',
                                }}
                            >
                                Edit
                            </button>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
