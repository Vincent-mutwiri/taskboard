'use client';

import { useState } from 'react';
import { getCsrfToken } from '@/lib/utils/client-fetch';

interface RegenerateRoadmapModalProps {
    roadmapId: string;
    roadmapTitle: string;
    hasLinkedTasks: boolean;
    onClose: () => void;
    onRegenerated: (orphanedTaskIds: string[]) => void;
}

export function RegenerateRoadmapModal({
    roadmapId,
    roadmapTitle,
    hasLinkedTasks,
    onClose,
    onRegenerated,
}: RegenerateRoadmapModalProps) {
    const [feedback, setFeedback] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function handleRegenerate() {
        if (feedback.trim().length < 5) {
            setError('Please provide at least 5 characters of feedback');
            return;
        }
        setError(null);
        setLoading(true);
        try {
            const csrfToken = await getCsrfToken();
            const res = await fetch(`/api/roadmaps/${roadmapId}/regenerate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
                body: JSON.stringify({ feedback }),
            });

            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.error ?? `Regeneration failed (${res.status})`);
            }

            const { orphanedTaskIds } = await res.json();
            onRegenerated(orphanedTaskIds ?? []);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Regeneration failed');
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center">
            <div
                className="w-full max-w-lg overflow-hidden rounded-2xl shadow-xl"
                style={{
                    background: 'var(--oil-lowest)',
                    border: '1px solid var(--gb-2)',
                }}
            >
                <div
                    className="flex items-center justify-between px-6 py-4"
                    style={{ borderBottom: '1px solid var(--gb-1)' }}
                >
                    <h2 className="font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                        Regenerate Roadmap
                    </h2>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg p-1 transition-colors hover:bg-[var(--oil-high)]"
                        style={{ color: 'var(--g-outline)' }}
                    >
                        <span className="material-symbols-outlined text-[20px]">close</span>
                    </button>
                </div>

                <div className="px-6 py-5">
                    <p className="mb-4 text-sm" style={{ color: 'var(--g-on-surface-variant)' }}>
                        Regenerating{' '}
                        <strong style={{ color: 'var(--g-on-surface)' }}>{roadmapTitle}</strong>
                    </p>

                    {hasLinkedTasks && (
                        <div
                            className="mb-4 flex gap-3 rounded-xl px-4 py-3"
                            style={{
                                background: 'rgba(226,87,76,0.08)',
                                border: '1px solid rgba(226,87,76,0.3)',
                            }}
                        >
                            <span
                                className="material-symbols-outlined text-[20px]"
                                style={{ color: 'var(--g-error)' }}
                            >
                                warning
                            </span>
                            <div className="text-sm" style={{ color: 'var(--g-error)' }}>
                                <p className="font-medium">Some tasks have linked work items.</p>
                                <p className="mt-0.5 text-xs opacity-80">
                                    Existing links will be preserved where task IDs match. Tasks with
                                    IDs that change or are removed will be flagged as orphaned.
                                </p>
                            </div>
                        </div>
                    )}

                    <div className="mb-4">
                        <label
                            className="mb-1.5 block text-sm font-medium"
                            style={{ color: 'var(--g-on-surface)' }}
                        >
                            What should be improved?
                        </label>
                        <textarea
                            value={feedback}
                            onChange={e => setFeedback(e.target.value)}
                            rows={5}
                            maxLength={5000}
                            placeholder="e.g. 'Add more testing tasks in each phase', 'Split Phase 2 into two phases', 'Reduce scope for Phase 1 to 1 week'..."
                            className="w-full rounded-xl px-4 py-3 text-sm outline-none"
                            style={{
                                background: 'var(--oil-low)',
                                border: '1px solid var(--gb-1)',
                                color: 'var(--g-on-surface)',
                            }}
                        />
                        <p className="mt-1 text-xs" style={{ color: 'var(--g-outline)' }}>
                            {feedback.length}/5000
                        </p>
                    </div>

                    {error && (
                        <div
                            className="mb-4 rounded-xl px-4 py-3 text-sm"
                            style={{
                                background: 'rgba(226,87,76,0.1)',
                                border: '1px solid rgba(226,87,76,0.3)',
                                color: 'var(--g-error)',
                            }}
                        >
                            {error}
                        </div>
                    )}
                </div>

                <div
                    className="flex gap-3 px-6 py-4"
                    style={{ borderTop: '1px solid var(--gb-1)' }}
                >
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={loading}
                        className="flex-1 rounded-xl py-2.5 text-sm font-medium disabled:opacity-50"
                        style={{
                            border: '1px solid var(--gb-1)',
                            color: 'var(--g-on-surface-variant)',
                            background: 'var(--oil-high)',
                        }}
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={handleRegenerate}
                        disabled={loading || feedback.trim().length < 5}
                        className="flex-1 rounded-xl py-2.5 text-sm font-semibold disabled:opacity-50"
                        style={{ background: 'var(--g-accent)', color: 'var(--g-on-primary)' }}
                    >
                        {loading ? (
                            <span className="inline-flex items-center justify-center gap-2">
                                <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
                                    <circle
                                        className="opacity-25"
                                        cx="12"
                                        cy="12"
                                        r="10"
                                        stroke="currentColor"
                                        strokeWidth="4"
                                    />
                                    <path
                                        className="opacity-75"
                                        fill="currentColor"
                                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                                    />
                                </svg>
                                Regenerating…
                            </span>
                        ) : (
                            <span className="inline-flex items-center justify-center gap-2">
                                <span className="material-symbols-outlined text-[18px]">
                                    auto_awesome
                                </span>
                                Regenerate
                            </span>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}
