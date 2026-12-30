'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import {
    Upload, X, RefreshCw, CheckCircle2, AlertCircle,
    Loader2, FilePlus,
} from 'lucide-react';
import { MarkdownContent } from './MarkdownContent';
import { RichTextEditor } from './RichTextEditor';

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface DocDraft {
    title: string;
    summary: string;
    content: string;
    parentId: string | null;
}

interface DocEditorProps {
    draft: DocDraft;
    parentOptions: Array<{ _id: string | null; label: string; depth: number }>;
    onChange: (draft: DocDraft) => void;
    hideParentSelector?: boolean;
}

type UploadState =
    | { status: 'idle' }
    | { status: 'parsing'; fileName: string }
    | { status: 'ready'; fileName: string; parsed: string }
    | { status: 'error'; fileName: string; message: string };

// ---------------------------------------------------------------------------
// File parsers — zero npm dependencies, browser-native only
// ---------------------------------------------------------------------------

async function parsePlainText(file: File): Promise<string> {
    return file.text();
}

/**
 * PDF — loads pdf.js UMD bundle from unpkg once, then cached by the browser.
 * No npm install, no webpack config.
 */
async function parsePdf(file: File): Promise<string> {
    const PDFJS = '4.4.168';
    const cdn = `https://unpkg.com/pdfjs-dist@${PDFJS}/build`;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if (!(window as any).pdfjsLib) {
        await new Promise<void>((res, rej) => {
            const s = document.createElement('script');
            s.src = `${cdn}/pdf.min.js`;
            s.onload = () => res();
            s.onerror = () => rej(new Error('Failed to load pdf.js'));
            document.head.appendChild(s);
        });
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const lib = (window as any).pdfjsLib;
    if (!lib) throw new Error('pdf.js unavailable');
    lib.GlobalWorkerOptions.workerSrc = `${cdn}/pdf.worker.min.js`;

    const pdf = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
    const pages: string[] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const tc = await page.getTextContent();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const text = tc.items.map((it: any) => it.str).join(' ').replace(/ {2,}/g, ' ').trim();
        if (text) pages.push(text);
    }
    return pages.join('\n\n');
}

/**
 * DOCX — pure browser, no jszip.
 * A DOCX file is a ZIP. We unpack it with the browser's native
 * DecompressionStream (available in all modern browsers) via a small
 * fetch-trick: construct a Response from the raw bytes, read it as a
 * data URL, then use the FileReader approach to extract word/document.xml.
 *
 * Fallback: if DecompressionStream is unavailable we strip all XML tags
 * from the raw binary and surface whatever readable text survives.
 */
async function parseDocx(file: File): Promise<string> {
    // Primary path: use the browser's native ZIP reading via fetch + Response
    // DOCX = ZIP; we read each entry by scanning the local-file-header signatures.
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    const decoder = new TextDecoder('utf-8', { fatal: false });

    // Walk ZIP local file headers (PK\x03\x04)
    const PK_LOCAL = 0x04034b50;
    const xmlChunks: string[] = [];

    let i = 0;
    while (i < bytes.length - 30) {
        const sig = (bytes[i] | (bytes[i+1] << 8) | (bytes[i+2] << 16) | (bytes[i+3] << 24)) >>> 0;
        if (sig === PK_LOCAL) {
            // compression method at offset 8 (2 bytes, little-endian)
            const compression = bytes[i+8] | (bytes[i+9] << 8);
            // compressed size at offset 18 (4 bytes)
            const compSize = bytes[i+18] | (bytes[i+19] << 8) | (bytes[i+20] << 16) | (bytes[i+21] << 24);
            // file name length at offset 26 (2 bytes)
            const fnLen = bytes[i+26] | (bytes[i+27] << 8);
            // extra field length at offset 28 (2 bytes)
            const exLen = bytes[i+28] | (bytes[i+29] << 8);
            const dataStart = i + 30 + fnLen + exLen;
            const fileName = decoder.decode(bytes.slice(i + 30, i + 30 + fnLen));

            if (fileName === 'word/document.xml') {
                const compressed = bytes.slice(dataStart, dataStart + compSize);

                let xmlText: string;
                if (compression === 0) {
                    // stored (no compression)
                    xmlText = decoder.decode(compressed);
                } else if (compression === 8 && typeof DecompressionStream !== 'undefined') {
                    // deflate
                    const ds = new DecompressionStream('deflate-raw');
                    const writer = ds.writable.getWriter();
                    writer.write(compressed);
                    writer.close();
                    const chunks: Uint8Array[] = [];
                    const reader = ds.readable.getReader();
                    for (;;) {
                        const { done, value } = await reader.read();
                        if (done) break;
                        chunks.push(value);
                    }
                    const total = chunks.reduce((s, c) => s + c.length, 0);
                    const out = new Uint8Array(total);
                    let off = 0;
                    for (const c of chunks) { out.set(c, off); off += c.length; }
                    xmlText = decoder.decode(out);
                } else {
                    // fallback: strip XML tags from raw bytes
                    xmlText = decoder.decode(compressed);
                }

                const dom = new DOMParser().parseFromString(xmlText, 'application/xml');
                const paras = Array.from(dom.querySelectorAll('p'));
                const text = paras
                    .map(p => p.textContent?.trim() ?? '')
                    .filter(Boolean)
                    .join('\n\n');
                xmlChunks.push(text);
                break;
            }

            i = dataStart + compSize;
        } else {
            i++;
        }
    }

    if (xmlChunks.length === 0) {
        // Last resort: strip all XML/binary and surface printable ASCII
        const raw = decoder.decode(bytes);
        const stripped = raw.replace(/<[^>]+>/g, ' ').replace(/[^\x20-\x7E\n]/g, '').replace(/ {3,}/g, ' ').trim();
        if (!stripped) throw new Error('Could not extract text from this DOCX. Try saving as .md or .txt first.');
        return stripped;
    }

    return xmlChunks.join('\n\n');
}

const PARSERS: Record<string, (f: File) => Promise<string>> = {
    md:       parsePlainText,
    markdown: parsePlainText,
    txt:      parsePlainText,
    pdf:      parsePdf,
    docx:     parseDocx,
};

const ACCEPT_ATTR = '.md,.markdown,.txt,.pdf,.docx';

function getExt(name: string) {
    return name.split('.').pop()?.toLowerCase() ?? '';
}

function formatBytes(n: number) {
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function FileTypeChip({ ext }: { ext: string }) {
    const map: Record<string, { label: string; color: string; bg: string }> = {
        md:       { label: 'MD',   color: '#1A73E8', bg: '#e8f0fe' },
        markdown: { label: 'MD',   color: '#1A73E8', bg: '#e8f0fe' },
        txt:      { label: 'TXT',  color: '#6b7280', bg: '#f3f4f6' },
        pdf:      { label: 'PDF',  color: '#dc2626', bg: '#fef2f2' },
        docx:     { label: 'DOCX', color: '#7c3aed', bg: '#ede9fe' },
    };
    const cfg = map[ext] ?? { label: ext.toUpperCase(), color: '#6b7280', bg: '#f3f4f6' };
    return (
        <span
            className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide"
            style={{ color: cfg.color, background: cfg.bg }}
        >
            {cfg.label}
        </span>
    );
}

function FileIconBox({ ext }: { ext: string }) {
    const iconName = (ext === 'md' || ext === 'markdown' || ext === 'txt') ? 'code' : 'description';
    return (
        <div 
            className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg border"
            style={{
                background: 'var(--oil-low)',
                borderColor: 'var(--gb-1)'
            }}
        >
            <span className="material-symbols-outlined text-[18px]" style={{ color: 'var(--g-on-surface-variant)' }}>
                {iconName}
            </span>
        </div>
    );
}

// ---------------------------------------------------------------------------
// Upload panel — shown in the sidebar-style card when in upload flow
// ---------------------------------------------------------------------------

interface UploadPanelProps {
    uploadState: UploadState;
    onFile: (file: File) => void;
    onApply: () => void;
    onReplace: () => void;
    onDismiss: () => void;
    fileSize?: number;
}

function UploadPanel({ uploadState, onFile, onApply, onReplace, onDismiss, fileSize }: UploadPanelProps) {
    const inputRef = useRef<HTMLInputElement>(null);
    const [dragging, setDragging] = useState(false);

    const handleDrop = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        setDragging(false);
        const f = e.dataTransfer.files[0];
        if (f) onFile(f);
    }, [onFile]);

    // ── idle ─────────────────────────────────────────────────────────────────
    if (uploadState.status === 'idle') {
        return (
            <div
                onDrop={handleDrop}
                onDragOver={e => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onClick={() => inputRef.current?.click()}
                className={`
                    flex cursor-pointer flex-col items-center gap-2.5 rounded-xl border-2 border-dashed
                    px-5 py-6 text-center transition-all
                `}
                style={{
                    background: dragging ? 'var(--oil-low)' : 'var(--oil-lowest)',
                    borderColor: dragging ? 'var(--g-accent)' : 'var(--gb-1)'
                }}
            >
                <div 
                    className="flex h-10 w-10 items-center justify-center rounded-xl"
                    style={{
                        background: 'var(--oil-low)',
                        boxShadow: 'var(--g-shadow-1)'
                    }}
                >
                    <span className="material-symbols-outlined text-[20px]" style={{ color: 'var(--g-accent)' }}>upload_file</span>
                </div>
                <div>
                    <p className="text-sm font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                        Drop file or <span style={{ color: 'var(--g-accent)' }}>browse</span>
                    </p>
                    <p className="mt-0.5 text-xs" style={{ color: 'var(--g-on-surface-variant)' }}>
                        .md · .txt · .pdf · .docx
                    </p>
                </div>
                <input
                    ref={inputRef}
                    type="file"
                    accept={ACCEPT_ATTR}
                    className="sr-only"
                    onChange={e => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }}
                />
            </div>
        );
    }

    // ── parsing ───────────────────────────────────────────────────────────────
    if (uploadState.status === 'parsing') {
        return (
            <div className="flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3.5 dark:border-blue-800/50 dark:bg-blue-950/20">
                <Loader2 className="h-4 w-4 animate-spin flex-shrink-0 text-blue-500" />
                <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-blue-800 dark:text-blue-200">
                        Parsing {uploadState.fileName}…
                    </p>
                    <p className="text-xs text-blue-500">Extracting content</p>
                </div>
            </div>
        );
    }

    // ── error ─────────────────────────────────────────────────────────────────
    if (uploadState.status === 'error') {
        return (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-800/50 dark:bg-red-950/20">
                <div className="mb-2 flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-red-500" />
                    <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-red-800 dark:text-red-300">Parse failed</p>
                        <p className="mt-0.5 text-xs text-red-600 dark:text-red-400">{uploadState.message}</p>
                    </div>
                    <button type="button" onClick={onDismiss} className="text-red-400 hover:text-red-600">
                        <X className="h-4 w-4" />
                    </button>
                </div>
                <button
                    type="button"
                    onClick={onDismiss}
                    className="mt-1 w-full rounded-lg border border-red-200 bg-white py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-transparent dark:text-red-400"
                >
                    Try again
                </button>
            </div>
        );
    }

    // ── ready ─────────────────────────────────────────────────────────────────
    const ext = getExt(uploadState.fileName);
    const charCount = uploadState.parsed.length;
    const wordCount = uploadState.parsed.trim().split(/\s+/).filter(Boolean).length;

    return (
        <div className="overflow-hidden rounded-xl border border-green-200 bg-white dark:border-green-800/50 dark:bg-gray-900">
            {/* File info row */}
            <div className="flex items-center gap-3 px-4 py-3.5">
                <FileIconBox ext={ext} />
                <div className="min-w-0 flex-1">
                    <div className="mb-0.5 flex items-center gap-1.5">
                        <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">
                            {uploadState.fileName}
                        </p>
                        <FileTypeChip ext={ext} />
                    </div>
                    <p className="text-xs text-gray-400 dark:text-gray-500">
                        {wordCount.toLocaleString()} words · {charCount.toLocaleString()} chars
                        {fileSize ? ` · ${formatBytes(fileSize)}` : ''}
                    </p>
                </div>
                <CheckCircle2 className="h-5 w-5 flex-shrink-0 text-green-500" />
            </div>

            {/* Extracted preview */}
            <div className="border-t border-gray-100 bg-gray-50 px-4 py-3 dark:border-gray-700/60 dark:bg-gray-800/40">
                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500">
                    Preview (first 300 chars)
                </p>
                <p className="line-clamp-3 font-mono text-xs leading-5 text-gray-600 dark:text-gray-300">
                    {uploadState.parsed.slice(0, 300)}
                    {uploadState.parsed.length > 300 ? '…' : ''}
                </p>
            </div>

            {/* Actions */}
            <div className="flex flex-col gap-2 border-t border-gray-100 p-3 dark:border-gray-700/60">
                <button
                    type="button"
                    onClick={onApply}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-green-600 py-2 text-xs font-bold text-white hover:bg-green-700 active:bg-green-800"
                >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Use this content
                </button>
                <button
                    type="button"
                    onClick={onReplace}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
                >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Upload different file
                </button>
                <button
                    type="button"
                    onClick={onDismiss}
                    className="flex w-full items-center justify-center gap-1 py-1.5 text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                >
                    <X className="h-3 w-3" />
                    Discard
                </button>
            </div>
        </div>
    );
}

// ---------------------------------------------------------------------------
// Char counter
// ---------------------------------------------------------------------------

function CharCount({ value, max }: { value: string; max: number }) {
    const rem = max - value.length;
    return (
        <span 
            className="text-xs tabular-nums"
            style={{ color: rem <= 20 ? '#f59e0b' : 'var(--g-on-surface-variant)' }}
        >
            {rem} left
        </span>
    );
}

// ---------------------------------------------------------------------------
// DocEditor — two-column layout inspired by docs CMS
// Main column: Title + Summary + Content textarea
// Side column: Upload panel card
// ---------------------------------------------------------------------------

export function DocEditor({ draft, parentOptions, onChange, hideParentSelector = false }: DocEditorProps) {
    const [tab, setTab] = useState<'write' | 'preview'>('write');
    const [uploadState, setUploadState] = useState<UploadState>({ status: 'idle' });
    const [importedFrom, setImportedFrom] = useState<string | null>(null);
    const [fileSize, setFileSize] = useState<number | undefined>();
    const [showUpload, setShowUpload] = useState(false);

    // Reset upload state when draft is externally cleared
    const prevContent = useRef(draft.content);
    useEffect(() => {
        if (draft.content !== prevContent.current && draft.content === '') {
            setImportedFrom(null);
            setUploadState({ status: 'idle' });
            setShowUpload(false);
        }
        prevContent.current = draft.content;
    }, [draft.content]);

    const handleFile = useCallback(async (file: File) => {
        const ext = getExt(file.name);
        const parser = PARSERS[ext];
        if (!parser) {
            setUploadState({
                status: 'error',
                fileName: file.name,
                message: `".${ext}" is not supported. Use .md, .txt, .pdf, or .docx.`,
            });
            setFileSize(file.size);
            return;
        }
        setFileSize(file.size);
        setUploadState({ status: 'parsing', fileName: file.name });
        try {
            const parsed = await parser(file);
            setUploadState({ status: 'ready', fileName: file.name, parsed });
        } catch (err) {
            setUploadState({
                status: 'error',
                fileName: file.name,
                message: err instanceof Error ? err.message : 'Parsing failed.',
            });
        }
    }, []);

    const handleApply = useCallback(() => {
        if (uploadState.status !== 'ready') return;
        onChange({ ...draft, content: uploadState.parsed });
        setImportedFrom(uploadState.fileName);
        setUploadState({ status: 'idle' });
        setShowUpload(false);
        setTab('write');
    }, [draft, onChange, uploadState]);

    const handleReplace = useCallback(() => {
        setUploadState({ status: 'idle' });
    }, []);

    const handleDismiss = useCallback(() => {
        setUploadState({ status: 'idle' });
        setShowUpload(false);
    }, []);

    const handleClearImport = useCallback(() => {
        onChange({ ...draft, content: '' });
        setImportedFrom(null);
        setUploadState({ status: 'idle' });
        setShowUpload(false);
    }, [draft, onChange]);

    // Whether the upload panel column is visible
    const uploadOpen = showUpload || uploadState.status !== 'idle';

    return (
        <div className="grid gap-5">
            {/* ── Parent selector ────────────────────────────────────────── */}
            {!hideParentSelector && (
                <div>
                    <label htmlFor="doc-parent" className="mb-1.5 block text-sm font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                        Parent
                    </label>
                    <select
                        id="doc-parent"
                        value={draft.parentId ?? '__root__'}
                        onChange={e => onChange({ ...draft, parentId: e.target.value === '__root__' ? null : e.target.value })}
                        className="w-full rounded-lg border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2"
                        style={{
                            background: 'var(--oil-base)',
                            borderColor: 'var(--gb-1)',
                            color: 'var(--g-on-surface)'
                        }}
                    >
                        <option value="__root__">— Top level (space)</option>
                        {parentOptions.map(opt => (
                            <option key={opt._id ?? '__root__'} value={opt._id ?? '__root__'}>
                                {'  '.repeat(opt.depth)}{opt.label}
                            </option>
                        ))}
                    </select>
                    <p className="mt-1 text-xs" style={{ color: 'var(--g-on-surface-variant)' }}>
                        Top-level nodes are spaces (shown as cards on the library page).
                    </p>
                </div>
            )}

            {/* ── Two-column area: main editor + upload panel ─────────────── */}
            <div className={`grid gap-5 ${uploadOpen ? 'lg:grid-cols-[1fr_260px]' : ''}`}>

                {/* ── Left / main column ─────────────────────────────────── */}
                <div className="grid gap-5">
                    {/* Title */}
                    <div>
                        <label htmlFor="doc-title" className="mb-1.5 block text-sm font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                            Title <span style={{ color: '#ef4444' }}>*</span>
                        </label>
                        <input
                            id="doc-title"
                            value={draft.title}
                            onChange={e => onChange({ ...draft, title: e.target.value })}
                            className="w-full rounded-lg border px-3.5 py-2.5 text-sm shadow-sm focus:outline-none focus:ring-2"
                            style={{
                                background: 'var(--oil-base)',
                                borderColor: 'var(--gb-1)',
                                color: 'var(--g-on-surface)'
                            }}
                            placeholder="e.g. Authentication Overview"
                            autoFocus
                        />
                    </div>

                    {/* Summary */}
                    <div>
                        <div className="mb-1.5 flex items-center justify-between">
                            <label htmlFor="doc-summary" className="text-sm font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                                Summary
                                <span className="ml-1.5 text-xs font-normal" style={{ color: 'var(--g-on-surface-variant)' }}>shown on cards</span>
                            </label>
                            <CharCount value={draft.summary} max={240} />
                        </div>
                        <textarea
                            id="doc-summary"
                            value={draft.summary}
                            maxLength={240}
                            rows={2}
                            onChange={e => onChange({ ...draft, summary: e.target.value })}
                            className="w-full resize-none rounded-lg border px-3.5 py-2.5 text-sm shadow-sm focus:outline-none focus:ring-2"
                            style={{
                                background: 'var(--oil-base)',
                                borderColor: 'var(--gb-1)',
                                color: 'var(--g-on-surface)'
                            }}
                            placeholder="Short description visible in cards and search results…"
                        />
                    </div>

                    {/* Content */}
                    <div>
                        {/* Toolbar */}
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <span className="text-sm font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                                    Content
                                    <span className="ml-1.5 text-xs font-normal" style={{ color: 'var(--g-on-surface-variant)' }}>markdown</span>
                                </span>

                                {/* Imported-from badge */}
                                {importedFrom && (
                                    <span 
                                        className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                                        style={{
                                            background: 'var(--oil-low)',
                                            borderColor: 'var(--g-accent)',
                                            color: 'var(--g-accent)'
                                        }}
                                    >
                                        <CheckCircle2 className="h-2.5 w-2.5" />
                                        {importedFrom}
                                        <button
                                            type="button"
                                            onClick={handleClearImport}
                                            className="ml-0.5 hover:opacity-70"
                                            title="Clear imported content"
                                            style={{ color: 'var(--g-accent)' }}
                                        >
                                            <X className="h-2.5 w-2.5" />
                                        </button>
                                    </span>
                                )}
                            </div>

                            <div className="flex items-center gap-2">
                                {/* Upload toggle button */}
                                {!uploadOpen && (
                                    <button
                                        type="button"
                                        onClick={() => setShowUpload(true)}
                                        className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold shadow-sm hover:opacity-70"
                                        style={{
                                            background: 'var(--oil-lowest)',
                                            borderColor: 'var(--gb-1)',
                                            color: 'var(--g-on-surface)'
                                        }}
                                        title="Import content from a file"
                                    >
                                        <span className="material-symbols-outlined text-[14px]">upload_file</span>
                                        Import file
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Rich Text Editor */}
                        <RichTextEditor
                            value={draft.content}
                            onChange={(content) => onChange({ ...draft, content })}
                            placeholder={'# Title\n\nWrite your documentation here.\nSupports **bold**, `code`, tables, lists, and fenced code blocks.\n\n```ts\nconst example = true;\n```'}
                        />
                    </div>
                </div>

                {/* ── Right / upload panel column ─────────────────────────── */}
                {uploadOpen && (
                    <div className="lg:pt-[calc(1rem+1.375rem+2.5rem+1rem+2.5rem+1rem)]">
                        {/* Sticky card */}
                        <div 
                            className="rounded-xl border shadow-sm"
                            style={{
                                background: 'var(--oil-lowest)',
                                borderColor: 'var(--gb-1)',
                                boxShadow: 'var(--g-shadow-2)'
                            }}
                        >
                            {/* Card header */}
                            <div 
                                className="flex items-center justify-between border-b px-4 py-3"
                                style={{ borderColor: 'var(--gb-1)' }}
                            >
                                <div className="flex items-center gap-2">
                                    <span className="material-symbols-outlined text-[14px]" style={{ color: 'var(--g-on-surface-variant)' }}>upload_file</span>
                                    <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--g-on-surface-variant)' }}>
                                        Import from file
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={handleDismiss}
                                    className="hover:opacity-70"
                                    style={{ color: 'var(--g-on-surface-variant)' }}
                                    title="Close upload panel"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>

                            {/* Upload panel body */}
                            <div className="p-3">
                                <UploadPanel
                                    uploadState={uploadState}
                                    onFile={handleFile}
                                    onApply={handleApply}
                                    onReplace={handleReplace}
                                    onDismiss={handleDismiss}
                                    fileSize={fileSize}
                                />
                            </div>

                            {/* Supported formats footer */}
                            {uploadState.status === 'idle' && (
                                <div 
                                    className="border-t px-4 pb-3 pt-2"
                                    style={{ borderColor: 'var(--gb-1)' }}
                                >
                                    <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide" style={{ color: 'var(--g-on-surface-variant)' }}>
                                        Supported formats
                                    </p>
                                    <div className="flex flex-wrap gap-1.5">
                                        {['md', 'txt', 'pdf', 'docx'].map(ext => (
                                            <FileTypeChip key={ext} ext={ext} />
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
