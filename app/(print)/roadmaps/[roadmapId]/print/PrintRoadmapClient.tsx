'use client';

import { useEffect } from 'react';
import type { Roadmap, RoadmapProgressStats } from '@/lib/types/roadmap.types';
import type { Item } from '@/lib/types/item.types';

interface PrintRoadmapClientProps {
    roadmap: Roadmap;
    progressStats: RoadmapProgressStats;
    linkedItems: Item[];
}

const STATUS_LABELS: Record<string, string> = {
    draft: 'Draft',
    active: 'Active',
    completed: 'Completed',
    archived: 'Archived',
};

function formatDate(date: Date | string): string {
    return new Date(date).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
    });
}

export default function PrintRoadmapClient({
    roadmap,
    progressStats,
    linkedItems,
}: PrintRoadmapClientProps) {
    // Auto-trigger the print dialog on mount
    useEffect(() => {
        const timeout = setTimeout(() => window.print(), 500);
        return () => clearTimeout(timeout);
    }, []);

    const linkedById = new Map(linkedItems.map(i => [i._id, i]));

    return (
        <div className="roadmap-print-root mx-auto max-w-4xl px-8 py-10 text-gray-900">
            {/* Title block */}
            <header className="mb-8 border-b border-gray-300 pb-6">
                <div className="mb-2 flex items-center gap-3">
                    <span className="rounded-full bg-blue-100 px-3 py-0.5 text-xs font-semibold uppercase tracking-wider text-blue-700">
                        {STATUS_LABELS[roadmap.status] ?? roadmap.status}
                    </span>
                    <span className="text-xs text-gray-500">
                        Generated {formatDate(new Date())}
                    </span>
                </div>
                <h1 className="text-3xl font-bold text-gray-900">{roadmap.title}</h1>
                {roadmap.description && (
                    <p className="mt-2 text-sm text-gray-600">{roadmap.description}</p>
                )}
                <div className="mt-3 flex flex-wrap gap-4 text-xs text-gray-500">
                    <span>Created: {formatDate(roadmap.createdAt)}</span>
                    <span>Overall progress: {progressStats.overall}%</span>
                    <span>{progressStats.taskStats.total} tasks</span>
                    <span>{progressStats.taskStats.completed} completed</span>
                    <span>{progressStats.taskStats.linked} linked</span>
                </div>
            </header>

            {/* Phases */}
            {roadmap.phases.map((phase, phaseIndex) => {
                const phaseProgress =
                    progressStats.phases.find(p => p.phaseId === phase.id)?.progress ?? 0;

                return (
                    <section key={phase.id} className="mb-8 break-inside-avoid">
                        <div className="mb-3 flex items-center gap-3">
                            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">
                                {phaseIndex + 1}
                            </span>
                            <h2 className="text-xl font-bold text-gray-900">{phase.title}</h2>
                            <span className="text-xs text-gray-500">{phaseProgress}%</span>
                        </div>

                        {phase.description && (
                            <p className="mb-4 text-sm text-gray-600">{phase.description}</p>
                        )}

                        {phase.milestones.map((milestone, mIndex) => (
                            <div key={milestone.id} className="mb-5 break-inside-avoid">
                                <h3 className="mb-2 border-b border-gray-200 pb-1 text-sm font-semibold text-gray-700">
                                    {phaseIndex + 1}.{mIndex + 1} {milestone.title}
                                    {milestone.estimatedDuration && (
                                        <span className="ml-2 text-xs font-normal text-gray-400">
                                            ({milestone.estimatedDuration})
                                        </span>
                                    )}
                                </h3>

                                {milestone.description && (
                                    <p className="mb-3 text-xs italic text-gray-500">
                                        {milestone.description}
                                    </p>
                                )}

                                <div className="space-y-3">
                                    {milestone.tasks.map((task, tIndex) => {
                                        const taskLinkedItems = task.linkedTaskIds
                                            .map(id => linkedById.get(id))
                                            .filter((i): i is Item => i !== undefined);
                                        const isComplete =
                                            task.completed === true ||
                                            (taskLinkedItems.length > 0 &&
                                                taskLinkedItems.every(i => i.status === 'done'));

                                        return (
                                            <div
                                                key={task.id}
                                                className="break-inside-avoid rounded-lg border border-gray-200 px-4 py-3"
                                            >
                                                <div className="flex items-start gap-2">
                                                    <span className="mt-0.5 text-sm font-semibold text-gray-400">
                                                        {tIndex + 1}.
                                                    </span>
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <span className="font-medium text-gray-900">
                                                                {task.title}
                                                            </span>
                                                            {task.estimatedHours > 0 && (
                                                                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-500">
                                                                    ~{task.estimatedHours}h
                                                                </span>
                                                            )}
                                                            {isComplete && (
                                                                <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                                                                    Completed
                                                                </span>
                                                            )}
                                                        </div>

                                                        <p className="mt-1 text-xs text-gray-600">
                                                            <strong>Objective:</strong>{' '}
                                                            {task.objective}
                                                        </p>

                                                        {task.implementation.length > 0 && (
                                                            <div className="mt-2">
                                                                <p className="text-xs font-semibold text-gray-500">
                                                                    Implementation
                                                                </p>
                                                                <ol className="ml-4 list-decimal space-y-0.5 text-xs text-gray-600">
                                                                    {task.implementation.map((step, i) => (
                                                                        <li key={i}>{step}</li>
                                                                    ))}
                                                                </ol>
                                                            </div>
                                                        )}

                                                        <p className="mt-1.5 text-xs text-gray-600">
                                                            <strong>Test:</strong>{' '}
                                                            {task.testRequirements}
                                                        </p>
                                                        <p className="mt-1 text-xs text-gray-600">
                                                            <strong>Demo:</strong>{' '}
                                                            {task.demoDescription}
                                                        </p>

                                                        {task.tags.length > 0 && (
                                                            <div className="mt-2 flex flex-wrap gap-1">
                                                                {task.tags.map(tag => (
                                                                    <span
                                                                        key={tag}
                                                                        className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-500"
                                                                    >
                                                                        {tag}
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        )}

                                                        {taskLinkedItems.length > 0 && (
                                                            <div className="mt-2 flex flex-wrap gap-1.5">
                                                                {taskLinkedItems.map(item => (
                                                                    <span
                                                                        key={item._id}
                                                                        className="rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-600"
                                                                    >
                                                                        {item.title} ({item.status})
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </section>
                );
            })}

            <footer className="mt-8 border-t border-gray-300 pt-4 text-center text-xs text-gray-400">
                Exported from roadmap created on {formatDate(roadmap.createdAt)}
            </footer>
        </div>
    );
}
