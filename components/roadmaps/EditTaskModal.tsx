'use client';

import { useState } from 'react';
import type { Roadmap, RoadmapPhase, RoadmapTask } from '@/lib/types/roadmap.types';
import { getCsrfToken } from '@/lib/utils/client-fetch';

interface EditTaskModalProps {
    roadmapId: string;
    task: RoadmapTask;
    onClose: () => void;
    onSaved: (updated: RoadmapTask) => void;
}

export function EditTaskModal({ roadmapId, task, onClose, onSaved }: EditTaskModalProps) {
    const [title, setTitle] = useState(task.title);
    const [objective, setObjective] = useState(task.objective);
    const [implementation, setImplementation] = useState(
        task.implementation.length > 0 ? task.implementation : ['']
    );
    const [testRequirements, setTestRequirements] = useState(task.testRequirements);
    const [demoDescription, setDemoDescription] = useState(task.demoDescription);
    const [estimatedHours, setEstimatedHours] = useState(task.estimatedHours);
    const [tags, setTags] = useState(task.tags.join(', '));
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    function updateStep(index: number, value: string) {
        setImplementation(prev => prev.map((s, i) => (i === index ? value : s)));
    }

    function addStep() {
        setImplementation(prev => [...prev, '']);
    }

    function removeStep(index: number) {
        setImplementation(prev =>
            prev.length > 1 ? prev.filter((_, i) => i !== index) : prev
        );
    }

    async function handleSave() {
        if (!title.trim()) {
            setError('Title is required');
            return;
        }
        const cleanImplementation = implementation.map(s => s.trim()).filter(Boolean);
        if (cleanImplementation.length === 0) {
            setError('At least one implementation step is required');
            return;
        }
        setError(null);
        setSaving(true);
        try {
            const csrfToken = await getCsrfToken();
            const res = await fetch(`/api/roadmaps/${roadmapId}/tasks/${task.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
                body: JSON.stringify({
                    title: title.trim(),
                    objective: objective.trim(),
                    implementation: cleanImplementation,
                    testRequirements: testRequirements.trim(),
                    demoDescription: demoDescription.trim(),
                    estimatedHours,
                    tags: tags
                        .split(',')
                        .map(t => t.trim())
                        .filter(Boolean),
                }),
            });

            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.error?.message ?? data.error ?? 'Update failed');
            }

            const { roadmap }: { roadmap: Roadmap } = await res.json();
            // Re-derive the saved task from the updated roadmap.
            const saved = roadmap.phases
                .flatMap((phase: RoadmapPhase) => phase.milestones.flatMap(m => m.tasks))
                .find(t => t.id === task.id);
            onSaved(saved ?? task);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Update failed');
        } finally {
            setSaving(false);
        }
    }

    const inputClass =
        'w-full rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100';
    const labelClass =
        'mb-1 block text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500';

    return (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-sm sm:items-center">
            <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl dark:bg-gray-900">
                {/* Header */}
                <div className="flex items-start justify-between border-b border-gray-100 px-6 py-4 dark:border-gray-800">
                    <div>
                        <h2 className="font-semibold text-gray-900 dark:text-gray-100">Edit Task</h2>
                        <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400 line-clamp-1">
                            {task.title}
                        </p>
                    </div>
                    <button
                        onClick={onClose}
                        className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
                        aria-label="Close"
                    >
                        <span className="material-symbols-outlined text-[20px]">close</span>
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto px-6 py-4">
                    {/* Title */}
                    <div className="mb-4">
                        <label className={labelClass}>Title</label>
                        <input
                            type="text"
                            value={title}
                            onChange={e => setTitle(e.target.value)}
                            className={inputClass}
                        />
                    </div>

                    {/* Objective */}
                    <div className="mb-4">
                        <label className={labelClass}>Objective</label>
                        <textarea
                            value={objective}
                            onChange={e => setObjective(e.target.value)}
                            rows={2}
                            className={inputClass}
                        />
                    </div>

                    {/* Implementation steps */}
                    <div className="mb-4">
                        <label className={labelClass}>Implementation steps</label>
                        <div className="space-y-2">
                            {implementation.map((step, i) => (
                                <div key={i} className="flex items-center gap-2">
                                    <span className="shrink-0 text-xs font-medium text-gray-400">
                                        {i + 1}.
                                    </span>
                                    <input
                                        type="text"
                                        value={step}
                                        onChange={e => updateStep(i, e.target.value)}
                                        className={inputClass}
                                    />
                                    <button
                                        onClick={() => removeStep(i)}
                                        className="shrink-0 rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-900/20"
                                        title="Remove step"
                                        aria-label="Remove step"
                                    >
                                        <span className="material-symbols-outlined text-[16px]">close</span>
                                    </button>
                                </div>
                            ))}
                        </div>
                        <button
                            onClick={addStep}
                            className="mt-2 rounded-lg border border-dashed border-gray-200 px-3 py-1.5 text-xs text-gray-500 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-400 dark:hover:bg-gray-800"
                        >
                            + Add step
                        </button>
                    </div>

                    {/* Test requirements */}
                    <div className="mb-4">
                        <label className={labelClass}>Test Requirements</label>
                        <textarea
                            value={testRequirements}
                            onChange={e => setTestRequirements(e.target.value)}
                            rows={2}
                            className={inputClass}
                        />
                    </div>

                    {/* Demo */}
                    <div className="mb-4">
                        <label className={labelClass}>Demo</label>
                        <textarea
                            value={demoDescription}
                            onChange={e => setDemoDescription(e.target.value)}
                            rows={2}
                            className={inputClass}
                        />
                    </div>

                    {/* Estimated hours + tags */}
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className={labelClass}>Estimated hours</label>
                            <input
                                type="number"
                                min={0}
                                step={0.5}
                                value={estimatedHours}
                                onChange={e => setEstimatedHours(Number(e.target.value))}
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Tags (comma separated)</label>
                            <input
                                type="text"
                                value={tags}
                                onChange={e => setTags(e.target.value)}
                                className={inputClass}
                            />
                        </div>
                    </div>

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
                        disabled={saving}
                        className="flex-1 rounded-xl border border-gray-200 py-2.5 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:text-gray-400"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleSave}
                        disabled={saving}
                        className="flex-1 rounded-xl bg-blue-600 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-blue-400"
                    >
                        {saving ? 'Saving…' : 'Save Changes'}
                    </button>
                </div>
            </div>
        </div>
    );
}
