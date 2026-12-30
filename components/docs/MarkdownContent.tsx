'use client';

import { useState, useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Eye, EyeOff } from 'lucide-react';

interface MarkdownContentProps {
    content: string;
    className?: string;
}

const SECRET_PATTERN = /\b(SECRET|TOKEN|PASSWORD|PWD|KEY|URI|CREDENTIAL)\b/i;

function isSecretLine(line: string): boolean {
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) return false;
    const key = line.slice(0, eqIdx).trim();
    return SECRET_PATTERN.test(key);
}

function SecretLine({ line }: { line: string }) {
    const [revealed, setRevealed] = useState(false);
    const eqIdx = line.indexOf('=');
    const key = line.slice(0, eqIdx + 1);
    const value = line.slice(eqIdx + 1);

    return (
        <span className="flex items-center gap-1.5 font-mono">
            <span>{key}</span>
            <span
                className={`transition-all duration-200 ${revealed ? '' : 'select-none blur-sm'}`}
                style={{ color: 'var(--g-accent)' }}
                aria-label={revealed ? value : 'masked value'}
            >
                {value || '(empty)'}
            </span>
            <button
                type="button"
                onClick={() => setRevealed(r => !r)}
                className="ml-0.5 flex-shrink-0 rounded p-0.5"
                style={{ color: 'var(--g-outline)' }}
                aria-label={revealed ? 'Hide value' : 'Reveal value'}
                title={revealed ? 'Hide' : 'Reveal'}
            >
                {revealed ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
            </button>
        </span>
    );
}

function hasSecrets(content: string): boolean {
    return content.split('\n').some(isSecretLine);
}

function MaskedCodeBlock({ content, revealAll }: { content: string; revealAll: boolean }) {
    const lines = content.split('\n');
    return (
        <>
            {lines.map((line, i) => (
                <span key={i} className="block">
                    {isSecretLine(line) && !revealAll ? <SecretLine line={line} /> : line}
                </span>
            ))}
        </>
    );
}

const onSurface = { color: 'var(--g-on-surface)' } as const;
const onVariant = { color: 'var(--g-on-surface-variant)' } as const;
const codeBg = {
    background: 'var(--oil-low)',
    border: '1px solid var(--gb-1)',
    color: 'var(--g-on-surface)',
} as const;

export function MarkdownContent({ content, className = '' }: MarkdownContentProps) {
    const contentHasSecrets = useMemo(() => hasSecrets(content), [content]);
    const [revealAll, setRevealAll] = useState(false);

    return (
        <div className={`prose-docs ${className}`}>
            {contentHasSecrets && (
                <div className="mb-4 flex items-center gap-2">
                    <span className="text-xs" style={onVariant}>
                        This page contains masked values.
                    </span>
                    <button
                        type="button"
                        onClick={() => setRevealAll(r => !r)}
                        className="inline-flex items-center gap-1 rounded-xl px-2 py-1 text-xs font-medium"
                        style={{
                            background: 'var(--oil-low)',
                            border: '1px solid var(--gb-1)',
                            color: 'var(--g-on-surface-variant)',
                        }}
                    >
                        {revealAll ? (
                            <>
                                <EyeOff className="h-3 w-3" /> Hide all
                            </>
                        ) : (
                            <>
                                <Eye className="h-3 w-3" /> Reveal all
                            </>
                        )}
                    </button>
                </div>
            )}

            <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                    h1: ({ children }) => (
                        <h1 className="mb-3 mt-1 text-2xl font-semibold tracking-tight" style={onSurface}>
                            {children}
                        </h1>
                    ),
                    h2: ({ children }) => (
                        <h2 className="mb-2 mt-6 text-lg font-semibold" style={onSurface}>
                            {children}
                        </h2>
                    ),
                    h3: ({ children }) => (
                        <h3 className="mb-2 mt-5 text-base font-semibold" style={onSurface}>
                            {children}
                        </h3>
                    ),
                    p: ({ children }) => (
                        <p className="mb-3 text-sm leading-6" style={onVariant}>
                            {children}
                        </p>
                    ),
                    ul: ({ children }) => (
                        <ul className="mb-3 ml-5 list-disc space-y-1 text-sm" style={onVariant}>
                            {children}
                        </ul>
                    ),
                    ol: ({ children }) => (
                        <ol className="mb-3 ml-5 list-decimal space-y-1 text-sm" style={onVariant}>
                            {children}
                        </ol>
                    ),
                    li: ({ children }) => <li className="leading-6">{children}</li>,
                    a: ({ href, children }) => (
                        <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline underline-offset-2"
                            style={{ color: 'var(--g-accent)' }}
                        >
                            {children}
                        </a>
                    ),
                    code: ({ className: cls, children, ...props }) => {
                        const isBlock = cls?.includes('language-');
                        const raw = String(children ?? '').replace(/\n$/, '');

                        if (isBlock) {
                            return (
                                <code
                                    className={`block ${cls ?? ''} rounded px-1 font-mono text-sm`}
                                    style={{ background: 'var(--oil-low)' }}
                                    {...props}
                                >
                                    <MaskedCodeBlock content={raw} revealAll={revealAll} />
                                </code>
                            );
                        }
                        if (isSecretLine(raw) && !revealAll) {
                            return (
                                <code
                                    className="rounded px-1 font-mono text-xs"
                                    style={codeBg}
                                    {...props}
                                >
                                    <SecretLine line={raw} />
                                </code>
                            );
                        }
                        return (
                            <code className="rounded px-1 font-mono text-xs" style={codeBg} {...props}>
                                {children}
                            </code>
                        );
                    },
                    pre: ({ children }) => (
                        <pre
                            className="mb-4 overflow-x-auto rounded-xl p-4 font-mono text-sm leading-6"
                            style={codeBg}
                        >
                            {children}
                        </pre>
                    ),
                    blockquote: ({ children }) => (
                        <blockquote
                            className="mb-3 border-l-4 pl-4 text-sm italic"
                            style={{ borderColor: 'var(--gb-1)', color: 'var(--g-outline)' }}
                        >
                            {children}
                        </blockquote>
                    ),
                    table: ({ children }) => (
                        <div className="mb-4 overflow-x-auto">
                            <table className="w-full border-collapse text-sm">{children}</table>
                        </div>
                    ),
                    thead: ({ children }) => (
                        <thead style={{ background: 'var(--oil-low)' }}>{children}</thead>
                    ),
                    th: ({ children }) => (
                        <th
                            className="border px-3 py-2 text-left font-semibold"
                            style={{ borderColor: 'var(--gb-1)', color: 'var(--g-on-surface)' }}
                        >
                            {children}
                        </th>
                    ),
                    td: ({ children }) => (
                        <td
                            className="border px-3 py-2"
                            style={{ borderColor: 'var(--gb-1)', color: 'var(--g-on-surface-variant)' }}
                        >
                            {children}
                        </td>
                    ),
                    hr: () => <hr className="my-5" style={{ borderColor: 'var(--gb-1)' }} />,
                    strong: ({ children }) => (
                        <strong className="font-semibold" style={onSurface}>
                            {children}
                        </strong>
                    ),
                    em: ({ children }) => (
                        <em className="italic" style={onVariant}>
                            {children}
                        </em>
                    ),
                }}
            >
                {content}
            </ReactMarkdown>
        </div>
    );
}
