'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchWithCsrf } from '@/lib/utils/client-fetch';
import { useToast } from '@/components/providers/ToastProvider';
import type { DocAiProgressEvent, DocProposalView } from '@/lib/types/doc-ai.types';
import { INTAKE_ACCEPT, MAX_INTAKE_FILE_BYTES, MAX_INTAKE_FILES } from '@/lib/docs-ai/constants';
import { AssistantMarkdown } from './AssistantMarkdown';
import { DocProposalCard } from './DocProposalCard';
import { docAiApi, formatBytes, newProgressKey, useDocAiProgress } from './doc-ai-client';

type ChatMessage = {
    role: 'user' | 'assistant';
    content: string;
    at: string;
    attachments?: Array<{ name: string; size: number }>;
    proposal?: DocProposalView;
    /** Failed turn — shown inline with a retry, never sent back to the model. */
    error?: boolean;
};

type Starter = { icon: string; label: string; hint: string; prompt: string; docs?: true };

const WORK_STARTERS: Starter[] = [
    {
        icon: 'event_upcoming',
        label: 'What’s due this week?',
        hint: 'Tasks and bugs by priority',
        prompt: 'What tasks and bugs assigned to me are due this week? Summarize by priority and project.',
    },
    {
        icon: 'target',
        label: 'What should I focus on?',
        hint: 'A focus order for today',
        prompt: 'What are the highest priority items assigned to me right now? Suggest a focus order for today.',
    },
    {
        icon: 'bug_report',
        label: 'Open bugs',
        hint: 'What looks most urgent',
        prompt: 'Summarize open bugs across my projects and which ones look most urgent.',
    },
    {
        icon: 'groups',
        label: 'Upcoming meetings',
        hint: 'And what to prepare',
        prompt: 'List my upcoming meetings and call out anything I should prepare for based on the snapshot.',
    },
];

const DOC_STARTERS: Starter[] = [
    {
        icon: 'account_tree',
        label: 'Tidy up Docs',
        hint: 'Propose a cleaner structure',
        prompt: 'Review the Docs structure and propose a cleaner organisation: group related pages, move misplaced pages to the right section, and order sections sensibly.',
        docs: true,
    },
    {
        icon: 'content_copy',
        label: 'Find duplicates',
        hint: 'Spot pages that overlap',
        prompt: 'Scan Docs for duplicate or overlapping pages and suggest which ones to keep.',
        docs: true,
    },
];

/** Known Docs requests skip the chat model and go straight to the planner. */
const DIRECT_DOC_PROMPTS = new Set(DOC_STARTERS.map(s => s.prompt));

/** The server accepts at most 30 messages and only reads the last 24. */
const CHAT_HISTORY_SENT = 24;

type WorkMode = 'chat' | 'docs' | 'upload';

function instructionReply(p: DocProposalView): string {
    if (p.ops.length === 0 && p.duplicates.length === 0) {
        return p.warnings[0] ?? 'Docs already look tidy — I found nothing worth changing.';
    }
    return 'Here’s what I suggest. Nothing changes until you approve it.';
}

function intakeReply(p: DocProposalView): string {
    if (p.ops.length === 0 && p.duplicates.length === 0) {
        return p.warnings[0] ?? "I couldn't work out where these documents belong.";
    }
    const what = p.files.length === 1 ? `**${p.files[0].fileName}**` : `${p.files.length} documents`;
    let text = `I read ${what} and planned where ${p.files.length === 1 ? 'it goes' : 'they go'}.`;
    if (p.duplicates.length) {
        text += ` I also found ${p.duplicates.length} possible duplicate${p.duplicates.length === 1 ? '' : 's'} — choose what to do with ${p.duplicates.length === 1 ? 'it' : 'each'}.`;
    }
    return `${text} Nothing is saved until you approve.`;
}

function threadName(): string {
    return new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
}

function now(): string {
    return new Date().toISOString();
}

export function AssistantClient({ firstName, configured }: { firstName: string; configured: boolean }) {
    const toast = useToast();
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [input, setInput] = useState('');
    const [sending, setSending] = useState(false);
    const [mode, setMode] = useState<WorkMode>('chat');
    const [configError, setConfigError] = useState<string | null>(
        configured ? null : 'The assistant isn’t configured yet. Set GEMINI_API_KEY on the server.'
    );
    const [attachments, setAttachments] = useState<File[]>([]);
    const [dragActive, setDragActive] = useState(false);
    const [progressKey, setProgressKey] = useState<string | null>(null);
    const [uploadPct, setUploadPct] = useState<number | null>(null);
    const progress = useDocAiProgress(progressKey);
    const scrollRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const dragDepth = useRef(0);

    const addFiles = useCallback(
        (list: FileList | File[]) => {
            const incoming = Array.from(list);
            const tooBig = incoming.filter(f => f.size > MAX_INTAKE_FILE_BYTES);
            if (tooBig.length) toast(`${tooBig[0].name} is over ${MAX_INTAKE_FILE_BYTES / 1024 / 1024}MB`, 'error');
            setAttachments(prev => {
                const seen = new Set(prev.map(f => `${f.name}:${f.size}`));
                const next = [...prev];
                for (const f of incoming) {
                    if (f.size === 0 || f.size > MAX_INTAKE_FILE_BYTES || seen.has(`${f.name}:${f.size}`)) continue;
                    if (next.length >= MAX_INTAKE_FILES) {
                        toast(`Attach up to ${MAX_INTAKE_FILES} files at a time`, 'error');
                        break;
                    }
                    next.push(f);
                    seen.add(`${f.name}:${f.size}`);
                }
                return next;
            });
            textareaRef.current?.focus();
        },
        [toast]
    );

    const updateProposal = useCallback((index: number, proposal: DocProposalView) => {
        setMessages(ms => ms.map((m, i) => (i === index ? { ...m, proposal } : m)));
    }, []);

    useEffect(() => {
        const el = scrollRef.current;
        if (el && (messages.length > 0 || sending)) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }, [messages, sending]);

    // Text typed before hydration lives only in the DOM; adopt it so Send isn't stuck disabled.
    useEffect(() => {
        const typed = textareaRef.current?.value;
        if (typed) setInput(typed);
    }, []);

    useEffect(() => {
        const el = textareaRef.current;
        if (!el) return;
        el.style.height = 'auto';
        el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
    }, [input]);

    const begin = (workMode: WorkMode) => {
        setSending(true);
        setMode(workMode);
        setConfigError(null);
        const key = newProgressKey();
        setProgressKey(key);
        return key;
    };

    const finish = () => {
        setSending(false);
        setProgressKey(null);
        setUploadPct(null);
        textareaRef.current?.focus();
    };

    const sendFiles = async (note: string, files: File[]) => {
        const userMsg: ChatMessage = {
            role: 'user',
            content: note || `File ${files.length === 1 ? files[0].name : `these ${files.length} documents`} into Docs.`,
            at: now(),
            attachments: files.map(f => ({ name: f.name, size: f.size })),
        };
        const nextMessages = [...messages, userMsg];
        setInput('');
        setAttachments([]);
        setMessages(nextMessages);
        const key = begin('upload');
        setUploadPct(0);

        try {
            const proposal = await docAiApi.intake({ files, note, progressKey: key, onUploadProgress: setUploadPct });
            setMessages([...nextMessages, { role: 'assistant', content: intakeReply(proposal), at: now(), proposal }]);
        } catch (e) {
            const msg = e instanceof Error ? e.message : 'Upload failed';
            setMessages([...nextMessages, { role: 'assistant', content: `I couldn't file that: ${msg}`, at: now(), error: true }]);
        } finally {
            finish();
        }
    };

    const sendWithText = async (text: string, history: ChatMessage[] = messages) => {
        const trimmed = text.trim();
        if (sending) return;
        if (attachments.length > 0) {
            await sendFiles(trimmed, attachments);
            return;
        }
        if (!trimmed) return;

        const nextMessages = [...history, { role: 'user' as const, content: trimmed, at: now() }];
        setInput('');
        setMessages(nextMessages);
        const direct = DIRECT_DOC_PROMPTS.has(trimmed);
        const key = begin(direct ? 'docs' : 'chat');
        const fail = (content: string) =>
            setMessages([...nextMessages, { role: 'assistant', content, at: now(), error: true }]);

        try {
            if (direct) {
                const proposal = await docAiApi.plan(trimmed, key);
                const empty = proposal.ops.length === 0 && proposal.duplicates.length === 0;
                setMessages([
                    ...nextMessages,
                    { role: 'assistant', content: instructionReply(proposal), at: now(), proposal: empty ? undefined : proposal },
                ]);
                return;
            }

            const res = await fetchWithCsrf('/api/assistant/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    messages: nextMessages
                        .filter(m => !m.error)
                        .slice(-CHAT_HISTORY_SENT)
                        .map(({ role, content }) => ({ role, content })),
                    progressKey: key,
                }),
            });
            const data = (await res.json().catch(() => ({}))) as {
                reply?: unknown;
                proposal?: DocProposalView;
                error?: { message?: string };
            };

            if (!res.ok) {
                const msg = data.error?.message || (res.status === 503 ? 'The assistant isn’t configured on the server.' : 'I couldn’t get a reply.');
                if (res.status === 503) setConfigError(msg);
                fail(msg);
                return;
            }
            if (typeof data.reply !== 'string' || !data.reply) {
                fail('The assistant sent back an empty reply.');
                return;
            }
            const proposal = data.proposal && '_id' in data.proposal ? data.proposal : undefined;
            setMessages([...nextMessages, { role: 'assistant', content: data.reply, at: now(), proposal }]);
        } catch (e) {
            fail(e instanceof Error ? e.message : 'Request failed — check your connection.');
        } finally {
            finish();
        }
    };

    const retry = (errorIndex: number) => {
        const userMsg = messages[errorIndex - 1];
        if (!userMsg || userMsg.role !== 'user') return;
        void sendWithText(userMsg.content, messages.slice(0, errorIndex - 1));
    };

    function exportConversation() {
        if (messages.length === 0) return;
        const blob = new Blob([JSON.stringify({ exportedAt: now(), messages }, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `assistant-${threadName()}.json`;
        a.click();
        URL.revokeObjectURL(url);
    }

    const hasThread = messages.length > 0;

    return (
        <div
            className="assistant-shell relative flex min-w-0 flex-col overflow-hidden"
            style={{ background: 'var(--oil-lowest)' }}
            onDragEnter={e => {
                if (!e.dataTransfer.types.includes('Files')) return;
                e.preventDefault();
                dragDepth.current += 1;
                setDragActive(true);
            }}
            onDragOver={e => {
                if (e.dataTransfer.types.includes('Files')) e.preventDefault();
            }}
            onDragLeave={() => {
                dragDepth.current = Math.max(0, dragDepth.current - 1);
                if (dragDepth.current === 0) setDragActive(false);
            }}
            onDrop={e => {
                if (!e.dataTransfer.files?.length) return;
                e.preventDefault();
                dragDepth.current = 0;
                setDragActive(false);
                if (!sending) addFiles(e.dataTransfer.files);
            }}
        >
            {dragActive && <DropOverlay />}

            {/* Top bar */}
            <header
                className="flex h-12 shrink-0 items-center justify-between gap-3 px-3 sm:h-14 sm:px-6 lg:px-8"
                style={{ borderBottom: '1px solid var(--gb-1)', background: 'var(--oil-low)' }}
            >
                <div className="flex min-w-0 items-center gap-2.5">
                    <AssistantMark size="sm" />
                    <div className="flex min-w-0 items-baseline gap-2">
                        <h1 className="truncate text-[15px] font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                            Assistant
                        </h1>
                        <p className="hidden truncate text-[12.5px] md:block" style={{ color: 'var(--g-outline)' }}>
                            Knows your projects, tasks, meetings and Docs
                        </p>
                    </div>
                </div>
                {hasThread && (
                    <div className="flex shrink-0 items-center gap-1">
                        <IconButton icon="download" label="Export conversation" onClick={exportConversation} />
                        <button
                            type="button"
                            disabled={sending}
                            onClick={() => setMessages([])}
                            title="New chat"
                            className="inline-flex h-8 items-center gap-1.5 rounded-[7px] px-2 text-[12.5px] font-medium transition-colors hover:bg-[var(--oil-high)] disabled:opacity-40 sm:px-2.5"
                            style={{ border: '1px solid var(--gb-1)', color: 'var(--g-on-surface)' }}
                        >
                            <span className="material-symbols-outlined text-[16px]">edit_square</span>
                            <span className="hidden sm:inline">New chat</span>
                        </button>
                    </div>
                )}
            </header>

            {/* Thread */}
            <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                <div className="mx-auto flex min-h-full w-full max-w-5xl flex-col gap-6 px-3 py-5 sm:px-6 sm:py-6 lg:px-8">
                    {configError && (
                        <div
                            role="alert"
                            className="flex items-start gap-2 rounded-[10px] px-3 py-2.5 text-[13px]"
                            style={{ background: 'rgba(226,87,76,0.08)', border: '1px solid rgba(226,87,76,0.3)', color: 'var(--g-error)' }}
                        >
                            <span className="material-symbols-outlined text-[18px]">warning</span>
                            <span>{configError}</span>
                        </div>
                    )}

                    {!hasThread && !sending && (
                        <Welcome
                            firstName={firstName}
                            disabled={sending}
                            onPick={prompt => void sendWithText(prompt)}
                            onAttach={() => fileInputRef.current?.click()}
                        />
                    )}

                    {messages.map((m, i) =>
                        m.role === 'user' ? (
                            <UserMessage key={`${m.at}-${i}`} message={m} />
                        ) : (
                            <AssistantMessage
                                key={`${m.at}-${i}`}
                                message={m}
                                onProposalChange={p => updateProposal(i, p)}
                                onRetry={m.error && !messages[i - 1]?.attachments && !sending ? () => retry(i) : undefined}
                            />
                        )
                    )}

                    {sending && <WorkingIndicator mode={mode} progress={progress} uploadPct={uploadPct} />}
                </div>
            </div>

            {/* Composer */}
            <div className="shrink-0 px-3 pb-3 pt-2 sm:px-6 sm:pb-4 lg:px-8">
                <div className="mx-auto w-full max-w-5xl">
                    <div
                        className="rounded-[10px] transition-[border-color,box-shadow] focus-within:border-[var(--g-accent)] focus-within:shadow-[0_0_0_3px_rgba(62,140,130,0.15)]"
                        style={{ background: 'var(--oil-low)', border: '1px solid var(--gb-2)' }}
                    >
                        {attachments.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 px-3 pt-3">
                                {attachments.map((f, idx) => (
                                    <span
                                        key={`${f.name}-${f.size}`}
                                        className="inline-flex max-w-full items-center gap-1.5 rounded-[7px] py-1 pl-2 pr-1 text-[12px]"
                                        style={{ background: 'var(--oil-high)', border: '1px solid var(--gb-1)', color: 'var(--g-on-surface)' }}
                                    >
                                        <span className="material-symbols-outlined text-[15px]" style={{ color: 'var(--g-accent)' }}>description</span>
                                        <span className="max-w-[12rem] truncate">{f.name}</span>
                                        <span style={{ color: 'var(--g-outline)' }}>{formatBytes(f.size)}</span>
                                        <button
                                            type="button"
                                            disabled={sending}
                                            onClick={() => setAttachments(prev => prev.filter((_, j) => j !== idx))}
                                            className="flex h-5 w-5 items-center justify-center rounded-[7px] hover:bg-[var(--oil-low)]"
                                            aria-label={`Remove ${f.name}`}
                                        >
                                            <span className="material-symbols-outlined text-[14px]" style={{ color: 'var(--g-outline)' }}>close</span>
                                        </button>
                                    </span>
                                ))}
                            </div>
                        )}

                        <div className="flex items-end gap-1 p-1.5 sm:block sm:p-0">
                            <textarea
                                ref={textareaRef}
                                value={input}
                                onChange={e => setInput(e.target.value)}
                                onKeyDown={e => {
                                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                                        e.preventDefault();
                                        void sendWithText(input);
                                    }
                                }}
                                onPaste={e => {
                                    if (e.clipboardData.files?.length) {
                                        e.preventDefault();
                                        addFiles(e.clipboardData.files);
                                    }
                                }}
                                placeholder={attachments.length ? 'Add a note, e.g. “put these under Operations”' : 'Ask about your work or Docs…'}
                                rows={1}
                                disabled={sending}
                                aria-label="Message the assistant"
                                className="order-2 block max-h-[160px] min-w-0 flex-1 resize-none bg-transparent px-1.5 py-[7px] text-base leading-relaxed outline-none placeholder:text-[var(--g-outline)] disabled:opacity-60 sm:max-h-[200px] sm:w-full sm:px-3.5 sm:pb-1 sm:pt-3 sm:text-[14.5px]"
                                style={{ color: 'var(--g-on-surface)' }}
                            />

                            <div className="contents sm:flex sm:items-center sm:justify-between sm:gap-2 sm:px-2 sm:pb-2">
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    multiple
                                    accept={INTAKE_ACCEPT}
                                    className="hidden"
                                    onChange={e => {
                                        if (e.target.files?.length) addFiles(e.target.files);
                                        e.target.value = '';
                                    }}
                                />
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    disabled={sending}
                                    aria-label="Add documents"
                                    className="order-1 inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-[7px] px-2 text-[12.5px] font-medium transition-colors hover:bg-[var(--oil-high)] disabled:opacity-40 sm:order-none"
                                    style={{ color: attachments.length ? 'var(--g-accent)' : 'var(--g-on-surface-variant)' }}
                                    title="Attach documents and I’ll file them into Docs"
                                >
                                    <span className="material-symbols-outlined text-[18px]">attach_file</span>
                                    <span className="hidden sm:inline">Add documents</span>
                                </button>
                                <div className="order-3 flex shrink-0 items-center gap-2 sm:order-none">
                                    <span className="hidden text-[11.5px] md:inline" style={{ color: 'var(--g-outline)' }}>
                                        Enter to send · Shift + Enter for a new line
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => void sendWithText(input)}
                                        disabled={sending || (!input.trim() && attachments.length === 0)}
                                        className="flex h-9 w-9 items-center justify-center rounded-[7px] transition-[opacity,filter] hover:brightness-110 active:brightness-95 disabled:cursor-not-allowed disabled:opacity-35"
                                        style={{ background: 'var(--g-accent)', color: 'var(--g-on-primary)' }}
                                        aria-label="Send"
                                    >
                                        <span className={`material-symbols-outlined text-[20px] ${sending ? 'animate-spin' : ''}`}>
                                            {sending ? 'progress_activity' : 'arrow_upward'}
                                        </span>
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                    <p className="mt-2 hidden text-center text-[11px] sm:block" style={{ color: 'var(--g-outline)' }}>
                        The assistant can make mistakes. Docs only change after you approve a proposal.
                    </p>
                </div>
            </div>
        </div>
    );
}

// ---------------------------------------------------------------------------

function AssistantMark({ size = 'md', pulsing = false }: { size?: 'sm' | 'md'; pulsing?: boolean }) {
    const box = size === 'sm' ? 'h-7 w-7 rounded-[7px]' : 'h-9 w-9 rounded-[10px]';
    return (
        <span
            className={`flex shrink-0 items-center justify-center ${box}`}
            style={{ background: 'var(--g-accent-dim)', color: 'var(--g-accent)', border: '1px solid rgba(62,140,130,0.3)' }}
            aria-hidden
        >
            <span className={`material-symbols-outlined ${size === 'sm' ? 'text-[17px]' : 'text-[20px]'} ${pulsing ? 'animate-pulse' : ''}`}>
                auto_awesome
            </span>
        </span>
    );
}

function IconButton({ icon, label, onClick }: { icon: string; label: string; onClick: () => void }) {
    return (
        <button
            type="button"
            onClick={onClick}
            title={label}
            aria-label={label}
            className="flex h-8 w-8 items-center justify-center rounded-[7px] transition-colors hover:bg-[var(--oil-high)]"
            style={{ color: 'var(--g-on-surface-variant)' }}
        >
            <span className="material-symbols-outlined text-[18px]">{icon}</span>
        </button>
    );
}

function DropOverlay() {
    return (
        <div
            className="pointer-events-none absolute inset-2 z-20 flex flex-col items-center justify-center gap-2 rounded-[10px]"
            style={{ background: 'rgba(11,15,18,0.85)', border: '2px dashed var(--g-accent)', backdropFilter: 'blur(6px)' }}
        >
            <span className="material-symbols-outlined text-[36px]" style={{ color: 'var(--g-accent)' }}>upload_file</span>
            <p className="text-sm font-semibold" style={{ color: 'var(--g-on-surface)' }}>Drop to file into Docs</p>
            <p className="text-xs" style={{ color: 'var(--g-outline)' }}>
                PDF, Word, Markdown, HTML, text or images — up to {MAX_INTAKE_FILES} files
            </p>
        </div>
    );
}

function Welcome({
    firstName,
    disabled,
    onPick,
    onAttach,
}: {
    firstName: string;
    disabled: boolean;
    onPick: (prompt: string) => void;
    onAttach: () => void;
}) {
    const card = (s: { icon: string; label: string; hint: string }, onClick: () => void) => (
        <button
            key={s.label}
            type="button"
            disabled={disabled}
            onClick={onClick}
            className="group flex min-w-0 flex-col items-start gap-2 rounded-[10px] p-3 text-left transition-colors hover:border-[var(--gb-2)] hover:bg-[var(--oil-high)] disabled:opacity-50 sm:flex-row sm:items-center sm:gap-3"
            style={{ background: 'var(--oil-low)', border: '1px solid var(--gb-1)' }}
        >
            <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] sm:h-9 sm:w-9"
                style={{ background: 'var(--oil-high)', color: 'var(--g-accent)' }}
            >
                <span className="material-symbols-outlined text-[18px] sm:text-[19px]">{s.icon}</span>
            </span>
            <span className="min-w-0 w-full">
                <span className="line-clamp-2 text-[13px] font-medium leading-snug sm:line-clamp-1 sm:text-[13.5px]" style={{ color: 'var(--g-on-surface)' }}>
                    {s.label}
                </span>
                <span className="hidden truncate text-[12px] sm:block" style={{ color: 'var(--g-outline)' }}>{s.hint}</span>
            </span>
        </button>
    );

    return (
        <div className="my-auto flex w-full flex-col gap-6 py-1 sm:gap-8 sm:py-6">
            <div className="flex flex-col items-center gap-2.5 text-center sm:gap-3">
                <AssistantMark />
                <h2 className="text-[20px] font-semibold sm:text-[28px]" style={{ color: 'var(--g-on-surface)', letterSpacing: '-0.02em' }}>
                    Hi {firstName}, what can I help with?
                </h2>
                <p className="max-w-lg text-[13px] leading-relaxed sm:text-[14px]" style={{ color: 'var(--g-on-surface-variant)' }}>
                    Ask about your projects, deadlines and meetings — or let me file documents and keep Docs organised.
                </p>
            </div>

            <section className="space-y-2">
                <h3 className="px-0.5 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--g-outline)' }}>Your work</h3>
                <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
                    {WORK_STARTERS.map(s => card(s, () => onPick(s.prompt)))}
                </div>
            </section>

            <section className="space-y-2">
                <h3 className="px-0.5 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--g-outline)' }}>Docs</h3>
                <div className="grid grid-cols-3 gap-2">
                    {card({ icon: 'upload_file', label: 'File documents', hint: 'I’ll pick the right place' }, onAttach)}
                    {DOC_STARTERS.map(s => card(s, () => onPick(s.prompt)))}
                </div>
            </section>
        </div>
    );
}

function UserMessage({ message }: { message: ChatMessage }) {
    return (
        <div className="flex flex-col items-end gap-1.5 pl-8 sm:pl-[20%]">
            {message.attachments && message.attachments.length > 0 && (
                <div className="flex flex-wrap justify-end gap-1.5">
                    {message.attachments.map(a => (
                        <span
                            key={`${a.name}-${a.size}`}
                            className="inline-flex max-w-full items-center gap-1.5 rounded-[7px] px-2 py-1 text-[12px]"
                            style={{ background: 'var(--oil-low)', border: '1px solid var(--gb-1)', color: 'var(--g-on-surface)' }}
                        >
                            <span className="material-symbols-outlined text-[15px]" style={{ color: 'var(--g-accent)' }}>description</span>
                            <span className="max-w-[14rem] truncate">{a.name}</span>
                            <span style={{ color: 'var(--g-outline)' }}>{formatBytes(a.size)}</span>
                        </span>
                    ))}
                </div>
            )}
            <div
                className="max-w-full rounded-[10px] rounded-br-[3px] px-3.5 py-2.5 text-[14.5px] leading-relaxed"
                style={{ background: 'var(--oil-high)', border: '1px solid var(--gb-2)', color: 'var(--g-on-surface)' }}
            >
                <p className="whitespace-pre-wrap break-words">{message.content}</p>
            </div>
        </div>
    );
}

function AssistantMessage({
    message,
    onProposalChange,
    onRetry,
}: {
    message: ChatMessage;
    onProposalChange: (p: DocProposalView) => void;
    onRetry?: () => void;
}) {
    return (
        <div className="group flex gap-3">
            <AssistantMark size="sm" />
            <div className="min-w-0 flex-1 pt-0.5">
                {message.error ? (
                    <div
                        className="rounded-[10px] px-3.5 py-2.5"
                        style={{ background: 'rgba(226,87,76,0.07)', border: '1px solid rgba(226,87,76,0.28)' }}
                    >
                        <p className="flex items-start gap-2 text-[13.5px] leading-relaxed" style={{ color: 'var(--g-on-surface)' }}>
                            <span className="material-symbols-outlined mt-0.5 text-[17px]" style={{ color: 'var(--g-error)' }}>error</span>
                            <span>{message.content}</span>
                        </p>
                        {onRetry && (
                            <button
                                type="button"
                                onClick={onRetry}
                                className="mt-2 inline-flex items-center gap-1.5 rounded-[7px] px-2.5 py-1 text-[12.5px] font-semibold transition-colors hover:bg-[var(--oil-high)]"
                                style={{ border: '1px solid var(--gb-2)', color: 'var(--g-on-surface)' }}
                            >
                                <span className="material-symbols-outlined text-[16px]">refresh</span>
                                Try again
                            </button>
                        )}
                    </div>
                ) : (
                    <AssistantMarkdown content={message.content} />
                )}

                {message.proposal && (
                    <div className="mt-3">
                        <DocProposalCard proposal={message.proposal} onChange={onProposalChange} />
                    </div>
                )}

                {!message.error && (
                    <div className="mt-1.5 flex items-center gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                        <CopyButton text={message.content} />
                        <span className="text-[11px]" style={{ color: 'var(--g-outline)' }}>
                            {new Date(message.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                        </span>
                    </div>
                )}
            </div>
        </div>
    );
}

function CopyButton({ text }: { text: string }) {
    const [copied, setCopied] = useState(false);
    return (
        <button
            type="button"
            title="Copy reply"
            aria-label="Copy reply"
            onClick={async () => {
                try {
                    await navigator.clipboard.writeText(text);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                } catch {
                    /* clipboard blocked */
                }
            }}
            className="flex h-7 w-7 items-center justify-center rounded-[7px] transition-colors hover:bg-[var(--oil-high)]"
            style={{ color: 'var(--g-outline)' }}
        >
            <span className="material-symbols-outlined text-[16px]">{copied ? 'check' : 'content_copy'}</span>
        </button>
    );
}

// ---------------------------------------------------------------------------

type Step = { id: string; label: string };

const STEPS: Record<Exclude<WorkMode, 'chat'>, Step[]> = {
    upload: [
        { id: 'uploading', label: 'Uploading' },
        { id: 'reading', label: 'Reading your documents' },
        { id: 'checking_duplicates', label: 'Checking for duplicates' },
        { id: 'planning', label: 'Choosing where everything goes' },
        { id: 'validating', label: 'Final checks' },
    ],
    docs: [
        { id: 'checking_duplicates', label: 'Reading your Docs' },
        { id: 'planning', label: 'Planning the changes' },
        { id: 'validating', label: 'Final checks' },
    ],
};

function WorkingIndicator({
    mode,
    progress,
    uploadPct,
}: {
    mode: WorkMode;
    progress: DocAiProgressEvent | null;
    uploadPct: number | null;
}) {
    const [seconds, setSeconds] = useState(0);
    useEffect(() => {
        const started = Date.now();
        const id = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
        return () => window.clearInterval(id);
    }, []);

    // A chat turn that turns into a Docs plan starts reporting progress mid-way.
    const effectiveMode: WorkMode = mode === 'chat' && progress ? 'docs' : mode;
    const steps = effectiveMode === 'chat' ? null : STEPS[effectiveMode];
    let active = 0;
    if (steps) {
        const fromProgress = progress ? steps.findIndex(s => s.id === progress.step) : -1;
        if (fromProgress >= 0) active = fromProgress;
        else if (effectiveMode === 'upload' && uploadPct !== null && uploadPct >= 100) active = 1;
    }

    const elapsed = seconds >= 3 ? `${seconds}s` : null;

    return (
        <div className="flex gap-3" aria-live="polite">
            <AssistantMark size="sm" pulsing />
            <div className="min-w-0 flex-1 pt-1">
                {!steps ? (
                    <p className="flex items-center gap-2 text-[13.5px]">
                        <span className="assistant-shimmer font-medium">Thinking</span>
                        {elapsed && <span className="tabular-nums text-[12px]" style={{ color: 'var(--g-outline)' }}>{elapsed}</span>}
                    </p>
                ) : (
                    <div
                        className="max-w-sm rounded-[10px] px-3.5 py-3"
                        style={{ background: 'var(--oil-low)', border: '1px solid var(--gb-1)' }}
                    >
                        <ol className="space-y-2">
                            {steps.map((s, i) => {
                                const state = i < active ? 'done' : i === active ? 'active' : 'todo';
                                const label =
                                    s.id === 'uploading' && state === 'active' && uploadPct !== null ? `Uploading ${uploadPct}%` : s.label;
                                return (
                                    <li key={s.id} className="flex items-center gap-2.5 text-[13px]">
                                        <span
                                            className={`material-symbols-outlined text-[17px] ${state === 'active' ? 'animate-spin' : ''}`}
                                            style={{ color: state === 'todo' ? 'var(--g-outline)' : 'var(--g-accent)', opacity: state === 'todo' ? 0.5 : 1 }}
                                        >
                                            {state === 'done' ? 'check_circle' : state === 'active' ? 'progress_activity' : 'radio_button_unchecked'}
                                        </span>
                                        <span
                                            className={state === 'active' ? 'assistant-shimmer font-medium' : ''}
                                            style={state === 'active' ? undefined : { color: state === 'done' ? 'var(--g-on-surface-variant)' : 'var(--g-outline)' }}
                                        >
                                            {label}
                                        </span>
                                    </li>
                                );
                            })}
                        </ol>
                        {elapsed && (
                            <p className="mt-2.5 text-[11.5px]" style={{ color: 'var(--g-outline)' }}>
                                <span className="tabular-nums">{elapsed}</span>
                                {seconds >= 15 && ' · bigger Docs requests can take up to a minute'}
                            </p>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
