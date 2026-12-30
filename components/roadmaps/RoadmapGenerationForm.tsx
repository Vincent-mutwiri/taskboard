'use client';

import { useState, type CSSProperties } from 'react';
import { useRouter } from 'next/navigation';
import { getCsrfToken } from '@/lib/utils/client-fetch';

type Step = 1 | 2 | 3;

const inputStyle: CSSProperties = {
    background: 'var(--oil-low)',
    border: '1px solid var(--gb-1)',
    color: 'var(--g-on-surface)',
};

export function RoadmapGenerationForm() {
    const router = useRouter();
    const [step, setStep] = useState<Step>(1);
    const [featureDescription, setFeatureDescription] = useState('');
    const [title, setTitle] = useState('');
    const [additionalContext, setAdditionalContext] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const EXAMPLE_PROMPTS = [
        'Implement real-time chat with WebSockets and message persistence',
        'Add OAuth2 authentication with Google and GitHub providers',
        'Build a notifications system with email and in-app alerts',
        'Create an analytics dashboard with charts and CSV export',
    ];

    async function handleGenerate() {
        setError(null);
        setLoading(true);
        try {
            const csrfToken = await getCsrfToken();
            const res = await fetch('/api/roadmaps/generate', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-Token': csrfToken,
                },
                body: JSON.stringify({
                    featureDescription,
                    title: title.trim() || undefined,
                    additionalContext: additionalContext.trim() || undefined,
                }),
            });

            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.error ?? `Generation failed (${res.status})`);
            }

            const { roadmap } = await res.json();
            router.push(`/roadmaps/${roadmap._id}`);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Generation failed');
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="mx-auto max-w-2xl">
            <div className="mb-8 flex flex-wrap items-center gap-2">
                {([1, 2, 3] as Step[]).map(s => (
                    <div key={s} className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => !loading && step > s && setStep(s)}
                            className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold transition-colors"
                            style={
                                step === s
                                    ? {
                                          background: 'var(--g-accent)',
                                          color: 'var(--g-on-primary)',
                                      }
                                    : step > s
                                      ? {
                                            background: 'var(--g-done)',
                                            color: 'var(--oil-base)',
                                            cursor: 'pointer',
                                        }
                                      : {
                                            background: 'var(--oil-high)',
                                            color: 'var(--g-outline)',
                                        }
                            }
                        >
                            {step > s ? (
                                <span className="material-symbols-outlined text-[14px]">check</span>
                            ) : (
                                s
                            )}
                        </button>
                        {s < 3 && (
                            <div
                                className="h-px w-8"
                                style={{
                                    background: step > s ? 'var(--g-done)' : 'var(--gb-2)',
                                }}
                            />
                        )}
                    </div>
                ))}
                <span className="ml-1 text-sm" style={{ color: 'var(--g-on-surface-variant)' }}>
                    {step === 1 && 'Describe your feature'}
                    {step === 2 && 'Name your roadmap'}
                    {step === 3 && 'Add context (optional)'}
                </span>
            </div>

            {step === 1 && (
                <div className="space-y-4">
                    <div>
                        <label
                            className="mb-1.5 block text-sm font-medium"
                            style={{ color: 'var(--g-on-surface)' }}
                        >
                            What feature do you want to implement?
                        </label>
                        <textarea
                            value={featureDescription}
                            onChange={e => setFeatureDescription(e.target.value)}
                            rows={6}
                            maxLength={10000}
                            placeholder="Describe the feature in detail. Include what it should do, why it's needed, and any technical requirements..."
                            className="input-oil w-full rounded-xl px-4 py-3 text-sm outline-none focus:ring-1"
                            style={{ ...inputStyle, ['--tw-ring-color' as string]: 'var(--g-accent)' }}
                        />
                        <p className="mt-1 text-xs" style={{ color: 'var(--g-outline)' }}>
                            {featureDescription.length}/10000 characters
                        </p>
                    </div>

                    <div>
                        <p
                            className="mb-2 text-[11px] font-semibold uppercase tracking-wider"
                            style={{
                                color: 'var(--g-outline)',
                                fontFamily: 'var(--font-jetbrains), monospace',
                            }}
                        >
                            Examples
                        </p>
                        <div className="space-y-1.5">
                            {EXAMPLE_PROMPTS.map(prompt => (
                                <button
                                    key={prompt}
                                    type="button"
                                    onClick={() => setFeatureDescription(prompt)}
                                    className="block w-full rounded-lg px-3 py-2 text-left text-xs transition-colors hover:bg-[var(--oil-high)]"
                                    style={{
                                        border: '1px dashed var(--gb-2)',
                                        color: 'var(--g-on-surface-variant)',
                                    }}
                                >
                                    {prompt}
                                </button>
                            ))}
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={() => setStep(2)}
                        disabled={featureDescription.trim().length < 10}
                        className="w-full rounded-xl py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40"
                        style={{ background: 'var(--g-accent)', color: 'var(--g-on-primary)' }}
                    >
                        Continue
                    </button>
                </div>
            )}

            {step === 2 && (
                <div className="space-y-4">
                    <div>
                        <label
                            className="mb-1.5 block text-sm font-medium"
                            style={{ color: 'var(--g-on-surface)' }}
                        >
                            Roadmap title{' '}
                            <span style={{ color: 'var(--g-outline)' }}>(optional)</span>
                        </label>
                        <input
                            value={title}
                            onChange={e => setTitle(e.target.value)}
                            maxLength={300}
                            placeholder="e.g. Real-time Chat Implementation — auto-generated if blank"
                            className="w-full rounded-xl px-4 py-3 text-sm outline-none"
                            style={inputStyle}
                        />
                    </div>
                    <div className="flex gap-3">
                        <button
                            type="button"
                            onClick={() => setStep(1)}
                            className="flex-1 rounded-xl py-2.5 text-sm font-medium"
                            style={{
                                border: '1px solid var(--gb-1)',
                                color: 'var(--g-on-surface-variant)',
                                background: 'var(--oil-high)',
                            }}
                        >
                            Back
                        </button>
                        <button
                            type="button"
                            onClick={() => setStep(3)}
                            className="flex-1 rounded-xl py-2.5 text-sm font-semibold"
                            style={{ background: 'var(--g-accent)', color: 'var(--g-on-primary)' }}
                        >
                            Continue
                        </button>
                    </div>
                </div>
            )}

            {step === 3 && (
                <div className="space-y-4">
                    <div>
                        <label
                            className="mb-1.5 block text-sm font-medium"
                            style={{ color: 'var(--g-on-surface)' }}
                        >
                            Additional constraints or preferences{' '}
                            <span style={{ color: 'var(--g-outline)' }}>(optional)</span>
                        </label>
                        <textarea
                            value={additionalContext}
                            onChange={e => setAdditionalContext(e.target.value)}
                            rows={4}
                            maxLength={5000}
                            placeholder="Timeline constraints, technology preferences, team size, must-avoid approaches..."
                            className="w-full rounded-xl px-4 py-3 text-sm outline-none"
                            style={inputStyle}
                        />
                    </div>

                    {error && (
                        <div
                            className="rounded-xl px-4 py-3 text-sm"
                            style={{
                                background: 'rgba(226,87,76,0.1)',
                                border: '1px solid rgba(226,87,76,0.3)',
                                color: 'var(--g-error)',
                            }}
                        >
                            {error}
                        </div>
                    )}

                    <div className="flex gap-3">
                        <button
                            type="button"
                            onClick={() => setStep(2)}
                            disabled={loading}
                            className="flex-1 rounded-xl py-2.5 text-sm font-medium disabled:opacity-50"
                            style={{
                                border: '1px solid var(--gb-1)',
                                color: 'var(--g-on-surface-variant)',
                                background: 'var(--oil-high)',
                            }}
                        >
                            Back
                        </button>
                        <button
                            type="button"
                            onClick={handleGenerate}
                            disabled={loading}
                            className="flex-1 rounded-xl py-2.5 text-sm font-semibold disabled:opacity-60"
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
                                    Generating roadmap…
                                </span>
                            ) : (
                                <span className="inline-flex items-center justify-center gap-2">
                                    <span className="material-symbols-outlined text-[18px]">
                                        auto_awesome
                                    </span>
                                    Generate Roadmap
                                </span>
                            )}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
