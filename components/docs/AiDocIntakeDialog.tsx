'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { X } from 'lucide-react';
import type { DocProposalView } from '@/lib/types/doc-ai.types';
import { INTAKE_ACCEPT, MAX_INTAKE_FILES, MAX_INTAKE_FILE_BYTES } from '@/lib/docs-ai/constants';
import { DocProposalCard } from '@/components/assistant/DocProposalCard';
import { docAiApi, formatBytes, newProgressKey, useDocAiProgress } from '@/components/assistant/doc-ai-client';

interface AiDocIntakeDialogProps {
    sectionTitle: string;
    onClose: () => void;
}

export function AiDocIntakeDialog({ sectionTitle, onClose }: AiDocIntakeDialogProps) {
    const router = useRouter();
    const inputRef = useRef<HTMLInputElement>(null);
    const [files, setFiles] = useState<File[]>([]);
    const [note, setNote] = useState(`Prefer filing under "${sectionTitle}" if it fits.`);
    const [busy, setBusy] = useState(false);
    const [uploadPct, setUploadPct] = useState<number | null>(null);
    const [progressKey, setProgressKey] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [proposal, setProposal] = useState<DocProposalView | null>(null);
    const [dragActive, setDragActive] = useState(false);
    const progress = useDocAiProgress(progressKey);

    const addFiles = (incoming: FileList | File[]) => {
        setError(null);
        const next = [...files];
        for (const f of Array.from(incoming)) {
            if (f.size > MAX_INTAKE_FILE_BYTES) {
                setError(`${f.name} is larger than ${formatBytes(MAX_INTAKE_FILE_BYTES)}.`);
                continue;
            }
            if (next.some(x => x.name === f.name && x.size === f.size)) continue;
            next.push(f);
        }
        if (next.length > MAX_INTAKE_FILES) setError(`You can upload up to ${MAX_INTAKE_FILES} files at a time.`);
        setFiles(next.slice(0, MAX_INTAKE_FILES));
    };

    const submit = async () => {
        if (files.length === 0 || busy) return;
        const key = newProgressKey();
        setProgressKey(key);
        setBusy(true);
        setError(null);
        setUploadPct(0);
        try {
            const p = await docAiApi.intake({ files, note, progressKey: key, onUploadProgress: setUploadPct });
            setProposal(p);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Upload failed');
        } finally {
            setBusy(false);
            setUploadPct(null);
            setProgressKey(null);
        }
    };

    const handleChange = (p: DocProposalView) => {
        setProposal(p);
        if (p.status === 'applied' || p.status === 'undone') router.refresh();
    };

    const statusText = busy
        ? progress?.message ?? (uploadPct !== null && uploadPct < 100 ? `Uploading… ${uploadPct}%` : 'Reading your documents…')
        : null;

    return (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 sm:p-8">
            <button
                type="button"
                className="fixed inset-0"
                style={{ background: 'rgba(0,0,0,0.5)' }}
                aria-label="Close"
                onClick={busy ? undefined : onClose}
            />
            <div
                role="dialog"
                aria-modal="true"
                aria-label="Upload with AI"
                className="relative w-full max-w-3xl rounded-2xl p-5"
                style={{ background: 'var(--oil-base)', border: '1px solid var(--gb-1)', boxShadow: 'var(--g-shadow-1)' }}
            >
                <div className="mb-4 flex items-start justify-between gap-3">
                    <div>
                        <h2 className="text-lg font-semibold" style={{ color: 'var(--g-on-surface)' }}>Upload with AI</h2>
                        <p className="mt-0.5 text-[13px]" style={{ color: 'var(--g-on-surface-variant)' }}>
                            The assistant reads your files, picks the right section (creating one if needed), checks for duplicates and
                            shows you the plan before anything is saved.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={busy}
                        className="rounded-lg p-1 disabled:opacity-40"
                        style={{ color: 'var(--g-outline)' }}
                        aria-label="Close"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {!proposal && (
                    <>
                        <div
                            onDragOver={e => { e.preventDefault(); setDragActive(true); }}
                            onDragLeave={() => setDragActive(false)}
                            onDrop={e => {
                                e.preventDefault();
                                setDragActive(false);
                                if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
                            }}
                            onClick={() => inputRef.current?.click()}
                            className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl px-4 py-8 text-center"
                            style={{
                                background: dragActive ? 'var(--oil-high)' : 'var(--oil-low)',
                                border: `1.5px dashed ${dragActive ? 'var(--g-accent)' : 'var(--gb-2)'}`,
                            }}
                        >
                            <span className="material-symbols-outlined text-[28px]" style={{ color: 'var(--g-accent)' }}>upload_file</span>
                            <p className="text-sm font-medium" style={{ color: 'var(--g-on-surface)' }}>Drop files here or click to choose</p>
                            <p className="text-xs" style={{ color: 'var(--g-on-surface-variant)' }}>
                                PDF, Word, Markdown, text, HTML, images or code · up to {MAX_INTAKE_FILES} files, {formatBytes(MAX_INTAKE_FILE_BYTES)} each
                            </p>
                            <input
                                ref={inputRef}
                                type="file"
                                multiple
                                accept={INTAKE_ACCEPT}
                                className="hidden"
                                onChange={e => {
                                    if (e.target.files) addFiles(e.target.files);
                                    e.target.value = '';
                                }}
                            />
                        </div>

                        {files.length > 0 && (
                            <ul className="mt-3 flex flex-wrap gap-1.5">
                                {files.map((f, i) => (
                                    <li
                                        key={`${f.name}-${f.size}`}
                                        className="inline-flex max-w-full items-center gap-1.5 rounded-full py-1 pl-2.5 pr-1 text-xs"
                                        style={{ background: 'var(--oil-low)', border: '1px solid var(--gb-1)', color: 'var(--g-on-surface)' }}
                                    >
                                        <span className="truncate">{f.name}</span>
                                        <span style={{ color: 'var(--g-on-surface-variant)' }}>{formatBytes(f.size)}</span>
                                        <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => setFiles(files.filter((_, j) => j !== i))}
                                            className="rounded-full p-0.5"
                                            aria-label={`Remove ${f.name}`}
                                        >
                                            <X className="h-3 w-3" />
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}

                        <label className="mt-4 block text-xs font-medium" style={{ color: 'var(--g-on-surface-variant)' }}>
                            Note for the assistant (optional)
                        </label>
                        <textarea
                            value={note}
                            onChange={e => setNote(e.target.value)}
                            rows={2}
                            maxLength={2000}
                            className="mt-1 w-full resize-none rounded-lg px-3 py-2 text-sm outline-none"
                            style={{ background: 'var(--oil-low)', border: '1px solid var(--gb-1)', color: 'var(--g-on-surface)' }}
                        />

                        {error && <p className="mt-2 text-xs" style={{ color: 'var(--g-error, #dc2626)' }}>{error}</p>}

                        <div className="mt-4 flex items-center justify-between gap-3">
                            <span className="text-xs" style={{ color: 'var(--g-on-surface-variant)' }}>{statusText}</span>
                            <button
                                type="button"
                                onClick={submit}
                                disabled={busy || files.length === 0}
                                className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
                                style={{ background: 'var(--g-accent)' }}
                            >
                                <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
                                {busy ? 'Working…' : 'Plan filing'}
                            </button>
                        </div>
                    </>
                )}

                {proposal && (
                    <>
                        <DocProposalCard proposal={proposal} onChange={handleChange} />
                        <div className="mt-4 flex justify-end gap-2">
                            {proposal.status !== 'pending' && (
                                <button
                                    type="button"
                                    onClick={() => { setProposal(null); setFiles([]); }}
                                    className="rounded-md border px-3 py-1.5 text-sm font-medium"
                                    style={{ background: 'var(--oil-low)', borderColor: 'var(--gb-1)', color: 'var(--g-on-surface)' }}
                                >
                                    Upload more
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={onClose}
                                className="rounded-md border px-3 py-1.5 text-sm font-medium"
                                style={{ background: 'var(--oil-low)', borderColor: 'var(--gb-1)', color: 'var(--g-on-surface)' }}
                            >
                                Close
                            </button>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
