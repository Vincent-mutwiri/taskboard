'use client';

import { useState, useEffect } from 'react';
import type { RoadmapTask } from '@/lib/types/roadmap.types';
import type { TaskSuggestion } from '@/lib/services/roadmap-task-suggestion.service';
import type { ItemPriority } from '@/lib/types/item.types';
import { getCsrfToken } from '@/lib/utils/client-fetch';

interface Project {
    _id: string;
    name: string;
}

interface ConvertTaskModalProps {
    roadmapId: string;
    phaseId: string;
    milestoneId: string;
    task: RoadmapTask;
    projects: Project[];
    onClose: () => void;
    onConverted: (linkedTaskId: string) => void;
}

const PRIORITY_OPTIONS: { value: ItemPriority; label: string }[] = [
    { value: 'low', label: '🟢 Low' },
    { value: 'medium', label: '🟡 Medium' },
    { value: 'high', label: '🔴 High' },
    { value: 'critical', label: '🚨 Critical' },
];

export function ConvertTaskModal({
    roadmapId,
    phaseId,
    milestoneId,
    task,
    projects,
    onClose,
    onConverted,
}: ConvertTaskModalProps) {
    const [selectedProjectId, setSelectedProjectId] = useState(projects[0]?._id ?? '');
    const [suggestion, setSuggestion] = useState<TaskSuggestion | null>(null);
    const [loadingSuggestion, setLoadingSuggestion] = useState(false);
    const [members, setMembers] = useState<{ _id: string; name: string }[]>([]);
    const [overrideAssigneeId, setOverrideAssigneeId] = useState('');
    const [overridePriority, setOverridePriority] = useState<ItemPriority | ''>('');
    const [overrideDueDate, setOverrideDueDate] = useState('');
    const [converting, setConverting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Fetch team members so the user can override the suggested assignee
    useEffect(() => {
        fetch('/api/users')
            .then(r => r.ok ? r.json() : null)
            .then(data => {
                if (data?.users) setMembers(data.users);
            })
            .catch(() => null);
    }, []);

    // Preview of the description that will be created
    const descriptionPreview = [
        `**Objective:** ${task.objective}`,
        '',
        `**Implementation:**`,
        task.implementation.slice(0, 3).map((step, i) => `${i + 1}. ${step}`).join('\n'),
        task.implementation.length > 3 ? `…and ${task.implementation.length - 3} more steps` : '',
        '',
        `**Test Requirements:** ${task.testRequirements}`,
    ].filter(Boolean).join('\n');

    // Fetch AI suggestions when project changes
    useEffect(() => {
        if (!selectedProjectId) return;
        setLoadingSuggestion(true);
        const params = new URLSearchParams({
            suggest: 'true',
            projectId: selectedProjectId,
            phaseId,
            milestoneId,
            roadmapTaskId: task.id,
        });
        fetch(`/api/roadmaps/${roadmapId}/convert-task?${params.toString()}`)
            .then(r => r.ok ? r.json() : null)
            .then(data => {
                if (data?.suggestion) setSuggestion(data.suggestion);
            })
            .catch(() => null)
            .finally(() => setLoadingSuggestion(false));
    }, [roadmapId, selectedProjectId, phaseId, milestoneId, task.id]);

    async function handleConvert() {
        if (!selectedProjectId) {
            setError('Please select a project');
            return;
        }
        setError(null);
        setConverting(true);
        try {
            const csrfToken = await getCsrfToken();
            const body: Record<string, unknown> = {
                roadmapTaskId: task.id,
                phaseId,
                milestoneId,
                projectId: selectedProjectId,
            };

            const overrides: Record<string, unknown> = {};
            if (overrideAssigneeId) overrides.assigneeId = overrideAssigneeId;
            if (overridePriority) overrides.priority = overridePriority;
            if (overrideDueDate) overrides.dueDate = new Date(overrideDueDate).toISOString();
            if (Object.keys(overrides).length > 0) body.overrides = overrides;

            const res = await fetch(`/api/roadmaps/${roadmapId}/convert-task`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
                body: JSON.stringify(body),
            });

            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.error ?? 'Conversion failed');
            }

            const { item } = await res.json();
            onConverted(item._id);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Conversion failed');
        } finally {
            setConverting(false);
        }
    }

    return (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-sm sm:items-center">
            <div className="w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-xl dark:bg-gray-900">
                {/* Header */}
                <div className="flex items-start justify-between border-b border-gray-100 px-6 py-4 dark:border-gray-800">
                    <div>
                        <h2 className="font-semibold text-gray-900 dark:text-gray-100">Convert to Work Item</h2>
                        <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400 line-clamp-1">{task.title}</p>
                    </div>
                    <button
                        onClick={onClose}
                        className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
                        aria-label="Close"
                    >
                        <span className="material-symbols-outlined text-[20px]">close</span>
                    </button>
                </div>

                <div className="max-h-[70vh] overflow-y-auto px-6 py-4">
                    {/* Description preview */}
                    <div className="mb-5 rounded-xl bg-gray-50 px-4 py-3 dark:bg-gray-800">
                        <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-gray-400">
                            Generated description preview
                        </p>
                        <pre className="whitespace-pre-wrap text-xs text-gray-600 dark:text-gray-400 font-mono">
                            {descriptionPreview}
                        </pre>
                    </div>

                    {/* Project selector */}
                    <div className="mb-4">
                        <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                            Project *
                        </label>
                        <select
                            value={selectedProjectId}
                            onChange={e => setSelectedProjectId(e.target.value)}
                            className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                        >
                            {projects.map(p => (
                                <option key={p._id} value={p._id}>{p.name}</option>
                            ))}
                        </select>
                    </div>

                    {/* AI suggestion panel */}
                    {(loadingSuggestion || suggestion) && (
                        <div className="mb-4 rounded-xl border border-blue-100 bg-blue-50/50 px-4 py-3 dark:border-blue-800/30 dark:bg-blue-900/10">
                            <p className="mb-2 text-xs font-semibold text-blue-600 dark:text-blue-400">
                                AI Suggestions
                            </p>
                            {loadingSuggestion ? (
                                <p className="text-xs text-gray-400">Loading suggestions…</p>
                            ) : suggestion ? (
                                <div className="space-y-1 text-xs text-gray-600 dark:text-gray-400">
                                    {suggestion.assigneeName && (
                                        <p>Assignee: <strong>{suggestion.assigneeName}</strong></p>
                                    )}
                                    <p>Priority: <strong>{suggestion.priority}</strong></p>
                                    {suggestion.estimatedDueDate && (
                                        <p>Due: <strong>{new Date(suggestion.estimatedDueDate).toLocaleDateString()}</strong></p>
                                    )}
                                    {suggestion.reasoning && (
                                        <p className="mt-1 italic text-gray-400">{suggestion.reasoning}</p>
                                    )}
                                </div>
                            ) : null}
                        </div>
                    )}

                    {/* Override fields */}
                    <div className="space-y-3">
                        <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                            Override suggestions (optional)
                        </p>

                        <div>
                            <label className="mb-1 block text-xs text-gray-600 dark:text-gray-400">Assignee</label>
                            <select
                                value={overrideAssigneeId}
                                onChange={e => setOverrideAssigneeId(e.target.value)}
                                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                            >
                                <option value="">
                                    {suggestion?.assigneeName
                                        ? `Use suggestion (${suggestion.assigneeName})`
                                        : 'Unassigned'}
                                </option>
                                {members.map(m => (
                                    <option key={m._id} value={m._id}>{m.name}</option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="mb-1 block text-xs text-gray-600 dark:text-gray-400">Priority</label>
                            <select
                                value={overridePriority}
                                onChange={e => setOverridePriority(e.target.value as ItemPriority | '')}
                                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                            >
                                <option value="">Use suggestion ({suggestion?.priority ?? '…'})</option>
                                {PRIORITY_OPTIONS.map(o => (
                                    <option key={o.value} value={o.value}>{o.label}</option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="mb-1 block text-xs text-gray-600 dark:text-gray-400">Due date</label>
                            <input
                                type="date"
                                value={overrideDueDate}
                                onChange={e => setOverrideDueDate(e.target.value)}
                                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                            />
                        </div>
                    </div>

                    {/* Tags preview */}
                    {task.tags.length > 0 && (
                        <div className="mt-4">
                            <p className="mb-1.5 text-xs text-gray-500 dark:text-gray-400">Tags to be added:</p>
                            <div className="flex flex-wrap gap-1.5">
                                {task.tags.map(tag => (
                                    <span key={tag} className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600 dark:bg-gray-800 dark:text-gray-400">
                                        {tag}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}

                    {error && (
                        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800/40 dark:bg-red-900/20 dark:text-red-400">
                            {error}
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="flex gap-3 border-t border-gray-100 px-6 py-4 dark:border-gray-800">
                    <button
                        onClick={onClose}
                        disabled={converting}
                        className="flex-1 rounded-xl border border-gray-200 py-2.5 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:text-gray-400"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleConvert}
                        disabled={converting || !selectedProjectId}
                        className="flex-1 rounded-xl bg-blue-600 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-blue-400"
                    >
                        {converting ? 'Converting…' : 'Create Work Item →'}
                    </button>
                </div>
            </div>
        </div>
    );
}
