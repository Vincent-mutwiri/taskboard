'use client';

import { useEffect, useRef, useState } from 'react';
import { fetchWithCsrf } from '@/lib/utils/client-fetch';
import { useToast } from '@/components/providers/ToastProvider';
import { AssistantMarkdown } from '@/components/assistant/AssistantMarkdown';
import type { PlainLanguageVersion } from '@/lib/docs-ai/plain-language';

type Step = 'choose' | 'working' | 'review';
type Choice = 'original' | 'plain';

interface DocDownloadDialogProps {
    docId: string;
    docTitle: string;
    onClose: () => void;
}

const AMBER = '#e0a83c';

async function errorMessage(res: Response, fallback: string): Promise<string> {
    const data = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    return data.error?.message || fallback;
}

function saveBlob(blob: Blob, fileName: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function fileNameFrom(res: Response, fallback: string): string {
    const match = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '');
    return match?.[1] ?? fallback;
}

export function DocDownloadDialog({ docId, docTitle, onClose }: DocDownloadDialogProps) {
    const toast = useToast();
    const [step, setStep] = useState<Step>('choose');
    const [choice, setChoice] = useState<Choice>('original');
    const [version, setVersion] = useState<PlainLanguageVersion | null>(null);
    const [editing, setEditing] = useState(false);
    const [downloading, setDownloading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const abortRef = useRef<AbortController | null>(null);

    const busy = step === 'working' || downloading;

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !busy) onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [busy, onClose]);

    useEffect(() => () => abortRef.current?.abort(), []);

    const downloadOriginal = () => {
        const a = document.createElement('a');
        a.href = `/api/docs/${docId}/pdf`;
        a.download = '';
        document.body.appendChild(a);
        a.click();
        a.remove();
        toast('Your PDF download has started', 'success');
        onClose();
    };

    const generate = async () => {
        setError(null);
        setEditing(false);
        setStep('working');
        const controller = new AbortController();
        abortRef.current = controller;
        try {
            const res = await fetchWithCsrf(`/api/docs/${docId}/plain-language`, { method: 'POST', signal: controller.signal });
            if (!res.ok) throw new Error(await errorMessage(res, 'Could not create the plain-language version'));
            const data = (await res.json()) as { version: PlainLanguageVersion };
            setVersion(data.version);
            setStep('review');
        } catch (e) {
            if (controller.signal.aborted) {
                setStep(version ? 'review' : 'choose');
                return;
            }
            setError(e instanceof Error ? e.message : 'Something went wrong');
            setStep(version ? 'review' : 'choose');
        } finally {
            abortRef.current = null;
        }
    };

    const downloadPlain = async () => {
        if (!version) return;
        setDownloading(true);
        setError(null);
        try {
            const res = await fetchWithCsrf(`/api/docs/${docId}/pdf`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    title: version.title,
                    summary: version.summary,
                    content: version.content,
                    glossary: version.glossary,
                }),
            });
            if (!res.ok) throw new Error(await errorMessage(res, 'Could not create the PDF'));
            saveBlob(await res.blob(), fileNameFrom(res, 'plain-language.pdf'));
            toast('Downloaded. This version isn’t saved on the platform.', 'success');
            onClose();
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Download failed');
        } finally {
            setDownloading(false);
        }
    };

    const wide = step === 'review';

    return (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-3 sm:p-8">
            <button
                type="button"
                className="fixed inset-0 cursor-default"
                style={{ background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(2px)' }}
                aria-label="Close"
                onClick={busy ? undefined : onClose}
            />
            <div
                role="dialog"
                aria-modal="true"
                aria-label="Download PDF"
                className={`relative flex w-full flex-col overflow-hidden rounded-2xl ${wide ? 'max-w-4xl' : 'max-w-xl'}`}
                style={{ background: 'var(--oil-base)', border: '1px solid var(--gb-1)', boxShadow: 'var(--g-shadow-1)', maxHeight: 'calc(100dvh - 2rem)' }}
            >
                {/* Header */}
                <div className="flex shrink-0 items-start justify-between gap-3 px-5 pb-3 pt-5">
                    <div className="min-w-0">
                        <h2 className="text-[17px] font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                            {step === 'review' ? 'Review the plain-language version' : 'Download PDF'}
                        </h2>
                        <p className="mt-0.5 truncate text-[13px]" style={{ color: 'var(--g-on-surface-variant)' }}>
                            {docTitle}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={busy}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-[var(--oil-high)] disabled:opacity-40"
                        style={{ color: 'var(--g-outline)' }}
                        aria-label="Close"
                    >
                        <span className="material-symbols-outlined text-[20px]">close</span>
                    </button>
                </div>

                {step === 'choose' && (
                    <div className="space-y-3 px-5 pb-5">
                        <OptionCard
                            selected={choice === 'original'}
                            onSelect={() => setChoice('original')}
                            icon="description"
                            title="Original"
                            text="Exactly as written in Docs, ready to download now."
                        />
                        <OptionCard
                            selected={choice === 'plain'}
                            onSelect={() => setChoice('plain')}
                            icon="auto_awesome"
                            title="Plain language"
                            badge="AI"
                            text="The AI rewrites it in everyday words for non-technical readers, using only facts from the original. You review it before downloading, and it isn’t saved on the platform."
                        />

                        {error && <ErrorNote message={error} />}

                        <div className="flex justify-end gap-2 pt-1">
                            <button
                                type="button"
                                onClick={onClose}
                                className="rounded-xl px-3.5 py-2 text-[13px] font-medium transition-colors hover:bg-[var(--oil-high)]"
                                style={{ border: '1px solid var(--gb-1)', color: 'var(--g-on-surface-variant)' }}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={choice === 'original' ? downloadOriginal : () => void generate()}
                                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-[13px] font-semibold"
                                style={{ background: 'var(--g-accent)', color: 'var(--g-on-primary)' }}
                            >
                                <span className="material-symbols-outlined text-[17px]">{choice === 'original' ? 'download' : 'auto_awesome'}</span>
                                {choice === 'original' ? 'Download PDF' : 'Create plain version'}
                            </button>
                        </div>
                    </div>
                )}

                {step === 'working' && <Working onCancel={() => abortRef.current?.abort()} />}

                {step === 'review' && version && (
                    <>
                        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 pb-4">
                            <div
                                className="flex items-start gap-2 rounded-xl px-3 py-2.5 text-[12.5px] leading-snug"
                                style={{ background: 'var(--oil-low)', border: '1px solid var(--gb-1)', color: 'var(--g-on-surface-variant)' }}
                            >
                                <span className="material-symbols-outlined mt-px text-[17px]" style={{ color: 'var(--g-accent)' }}>info</span>
                                <span>
                                    Read it through before you share it — AI can make mistakes. You can edit the text below. This version is only
                                    downloaded; nothing is saved to Docs.
                                </span>
                            </div>

                            {version.checks.length > 0 && (
                                <div className="rounded-xl px-3 py-2.5" style={{ background: 'rgba(224,168,60,0.08)', border: '1px solid rgba(224,168,60,0.3)' }}>
                                    <p className="flex items-center gap-1.5 text-[12.5px] font-semibold" style={{ color: AMBER }}>
                                        <span className="material-symbols-outlined text-[17px]">fact_check</span>
                                        Double-check {version.checks.length === 1 ? 'this detail' : `these ${version.checks.length} details`} — not found word-for-word in the original
                                    </p>
                                    <ul className="mt-1.5 space-y-1">
                                        {version.checks.map(c => (
                                            <li key={c.value} className="text-[12px] leading-snug" style={{ color: 'var(--g-on-surface-variant)' }}>
                                                <span className="font-semibold" style={{ color: 'var(--g-on-surface)' }}>{c.value}</span>
                                                {c.context && <span> — “{c.context}”</span>}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            {version.omitted.length > 0 && (
                                <div className="rounded-xl px-3 py-2.5" style={{ background: 'var(--oil-low)', border: '1px solid var(--gb-1)' }}>
                                    <p className="flex items-center gap-1.5 text-[12.5px] font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                                        <span className="material-symbols-outlined text-[17px]" style={{ color: 'var(--g-outline)' }}>visibility_off</span>
                                        Left out of this version
                                    </p>
                                    <ul className="mt-1 list-disc space-y-0.5 pl-6 text-[12px]" style={{ color: 'var(--g-on-surface-variant)' }}>
                                        {version.omitted.map(o => <li key={o}>{o}</li>)}
                                    </ul>
                                </div>
                            )}

                            {/* The document */}
                            <article className="rounded-xl p-4 sm:p-6" style={{ background: 'var(--oil-lowest)', border: '1px solid var(--gb-1)' }}>
                                {editing ? (
                                    <div className="space-y-3">
                                        <Field label="Title">
                                            <input
                                                value={version.title}
                                                onChange={e => setVersion({ ...version, title: e.target.value })}
                                                maxLength={200}
                                                className="w-full rounded-lg px-3 py-2 text-[15px] font-semibold outline-none"
                                                style={{ background: 'var(--oil-low)', border: '1px solid var(--gb-1)', color: 'var(--g-on-surface)' }}
                                            />
                                        </Field>
                                        <Field label="Summary">
                                            <textarea
                                                value={version.summary}
                                                onChange={e => setVersion({ ...version, summary: e.target.value })}
                                                rows={2}
                                                maxLength={1000}
                                                className="w-full resize-y rounded-lg px-3 py-2 text-[13.5px] outline-none"
                                                style={{ background: 'var(--oil-low)', border: '1px solid var(--gb-1)', color: 'var(--g-on-surface)' }}
                                            />
                                        </Field>
                                        <Field label="Text (Markdown: ## for headings, - for bullets)">
                                            <textarea
                                                value={version.content}
                                                onChange={e => setVersion({ ...version, content: e.target.value })}
                                                rows={18}
                                                className="w-full resize-y rounded-lg px-3 py-2 font-mono text-[12.5px] leading-relaxed outline-none"
                                                style={{ background: 'var(--oil-low)', border: '1px solid var(--gb-1)', color: 'var(--g-on-surface)' }}
                                            />
                                        </Field>
                                    </div>
                                ) : (
                                    <>
                                        <h1 className="text-[20px] font-semibold leading-tight tracking-tight" style={{ color: 'var(--g-on-surface)' }}>
                                            {version.title}
                                        </h1>
                                        {version.summary && (
                                            <p
                                                className="mt-3 rounded-lg px-3 py-2 text-[13.5px] leading-relaxed"
                                                style={{ background: 'var(--oil-low)', borderLeft: '3px solid var(--g-accent)', color: 'var(--g-on-surface-variant)' }}
                                            >
                                                {version.summary}
                                            </p>
                                        )}
                                        <div className="mt-4">
                                            <AssistantMarkdown content={version.content} />
                                        </div>
                                    </>
                                )}

                                {version.glossary.length > 0 && (
                                    <section className="mt-6 pt-4" style={{ borderTop: '1px solid var(--gb-1)' }}>
                                        <h2 className="mb-2 text-[13px] font-semibold uppercase tracking-wide" style={{ color: 'var(--g-outline)' }}>
                                            Key terms
                                        </h2>
                                        <dl className="space-y-1.5">
                                            {version.glossary.map(g => (
                                                <div key={g.term} className="text-[13.5px] leading-snug">
                                                    <dt className="inline font-semibold" style={{ color: 'var(--g-on-surface)' }}>{g.term}: </dt>
                                                    <dd className="inline" style={{ color: 'var(--g-on-surface-variant)' }}>{g.meaning}</dd>
                                                </div>
                                            ))}
                                        </dl>
                                    </section>
                                )}
                            </article>

                            {error && <ErrorNote message={error} />}
                        </div>

                        <div
                            className="flex shrink-0 flex-wrap items-center gap-2 px-5 py-3"
                            style={{ borderTop: '1px solid var(--gb-1)', background: 'var(--oil-low)' }}
                        >
                            <button
                                type="button"
                                disabled={downloading}
                                onClick={() => void generate()}
                                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-medium transition-colors hover:bg-[var(--oil-high)] disabled:opacity-50"
                                style={{ color: 'var(--g-on-surface-variant)' }}
                                title="Ask the AI for a fresh version"
                            >
                                <span className="material-symbols-outlined text-[17px]">refresh</span>
                                <span className="hidden sm:inline">Rewrite again</span>
                            </button>
                            <button
                                type="button"
                                disabled={downloading}
                                onClick={() => setEditing(v => !v)}
                                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-medium transition-colors hover:bg-[var(--oil-high)] disabled:opacity-50"
                                style={{ color: 'var(--g-on-surface-variant)' }}
                            >
                                <span className="material-symbols-outlined text-[17px]">{editing ? 'visibility' : 'edit'}</span>
                                {editing ? 'Preview' : 'Edit'}
                            </button>
                            <div className="ml-auto flex gap-2">
                                <button
                                    type="button"
                                    disabled={downloading}
                                    onClick={onClose}
                                    className="rounded-xl px-3.5 py-2 text-[13px] font-medium disabled:opacity-50"
                                    style={{ border: '1px solid var(--gb-1)', color: 'var(--g-on-surface-variant)' }}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    disabled={downloading || !version.content.trim() || !version.title.trim()}
                                    onClick={() => void downloadPlain()}
                                    className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-[13px] font-semibold disabled:opacity-50"
                                    style={{ background: 'var(--g-accent)', color: 'var(--g-on-primary)' }}
                                >
                                    <span className={`material-symbols-outlined text-[17px] ${downloading ? 'animate-spin' : ''}`}>
                                        {downloading ? 'progress_activity' : 'download'}
                                    </span>
                                    {downloading ? 'Preparing PDF…' : 'Download PDF'}
                                </button>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}

function OptionCard({
    selected,
    onSelect,
    icon,
    title,
    text,
    badge,
}: {
    selected: boolean;
    onSelect: () => void;
    icon: string;
    title: string;
    text: string;
    badge?: string;
}) {
    return (
        <button
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={onSelect}
            className="flex w-full items-start gap-3 rounded-xl p-3.5 text-left transition-colors"
            style={{
                background: selected ? 'var(--g-accent-dim)' : 'var(--oil-low)',
                border: `1.5px solid ${selected ? 'var(--g-accent)' : 'var(--gb-1)'}`,
            }}
        >
            <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                style={{ background: 'var(--oil-high)', color: 'var(--g-accent)' }}
            >
                <span className="material-symbols-outlined text-[19px]">{icon}</span>
            </span>
            <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                    <span className="text-[14px] font-semibold" style={{ color: 'var(--g-on-surface)' }}>{title}</span>
                    {badge && (
                        <span className="rounded-full px-1.5 py-0.5 text-[10px] font-bold" style={{ background: 'var(--g-accent)', color: 'var(--g-on-primary)' }}>
                            {badge}
                        </span>
                    )}
                </span>
                <span className="mt-0.5 block text-[12.5px] leading-snug" style={{ color: 'var(--g-on-surface-variant)' }}>{text}</span>
            </span>
            <span className="material-symbols-outlined mt-1 text-[20px]" style={{ color: selected ? 'var(--g-accent)' : 'var(--g-outline)' }}>
                {selected ? 'radio_button_checked' : 'radio_button_unchecked'}
            </span>
        </button>
    );
}

function Working({ onCancel }: { onCancel: () => void }) {
    const [seconds, setSeconds] = useState(0);
    useEffect(() => {
        const started = Date.now();
        const id = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
        return () => window.clearInterval(id);
    }, []);

    const rules = [
        'Uses only facts from the original — nothing added',
        'Keeps every number, date, name and link exactly',
        'Explains technical terms in everyday words',
        'Leaves out code, credentials and emojis',
    ];

    return (
        <div className="px-5 pb-5" aria-live="polite">
            <div className="flex flex-col items-center gap-3 rounded-xl px-4 py-8 text-center" style={{ background: 'var(--oil-low)', border: '1px solid var(--gb-1)' }}>
                <span
                    className="flex h-11 w-11 items-center justify-center rounded-xl"
                    style={{ background: 'var(--g-accent-dim)', color: 'var(--g-accent)', border: '1px solid rgba(62,140,130,0.3)' }}
                >
                    <span className="material-symbols-outlined animate-pulse text-[22px]">auto_awesome</span>
                </span>
                <p className="text-[14px] font-medium">
                    <span className="assistant-shimmer">Rewriting in plain language</span>
                </p>
                <p className="text-[12px] tabular-nums" style={{ color: 'var(--g-outline)' }}>
                    {seconds}s · usually 15–60 seconds, then the facts are checked against the original
                </p>
                <ul className="mt-2 space-y-1.5 text-left">
                    {rules.map(r => (
                        <li key={r} className="flex items-center gap-2 text-[12.5px]" style={{ color: 'var(--g-on-surface-variant)' }}>
                            <span className="material-symbols-outlined text-[16px]" style={{ color: 'var(--g-accent)' }}>check</span>
                            {r}
                        </li>
                    ))}
                </ul>
            </div>
            <div className="mt-4 flex justify-end">
                <button
                    type="button"
                    onClick={onCancel}
                    className="rounded-xl px-3.5 py-2 text-[13px] font-medium transition-colors hover:bg-[var(--oil-high)]"
                    style={{ border: '1px solid var(--gb-1)', color: 'var(--g-on-surface-variant)' }}
                >
                    Cancel
                </button>
            </div>
        </div>
    );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <label className="block">
            <span className="mb-1 block text-[11.5px] font-semibold uppercase tracking-wide" style={{ color: 'var(--g-outline)' }}>{label}</span>
            {children}
        </label>
    );
}

function ErrorNote({ message }: { message: string }) {
    return (
        <p
            role="alert"
            className="flex items-start gap-2 rounded-xl px-3 py-2.5 text-[12.5px]"
            style={{ background: 'rgba(226,87,76,0.08)', border: '1px solid rgba(226,87,76,0.3)', color: 'var(--g-error)' }}
        >
            <span className="material-symbols-outlined text-[17px]">error</span>
            {message}
        </p>
    );
}
