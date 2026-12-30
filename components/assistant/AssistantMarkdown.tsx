'use client';

import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useState } from 'react';

interface AssistantMarkdownProps {
    content: string;
}

export function AssistantMarkdown({ content }: AssistantMarkdownProps) {
    return (
        <div className="assistant-md break-words text-[14.5px] leading-[1.7]" style={{ color: 'var(--g-on-surface)' }}>
            <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                    p: ({ children }) => <p className="mb-3 last:mb-0">{children}</p>,
                    ul: ({ children }) => (
                        <ul className="mb-3 list-disc space-y-1 pl-5 last:mb-0">{children}</ul>
                    ),
                    ol: ({ children }) => (
                        <ol className="mb-3 list-decimal space-y-1 pl-5 last:mb-0">{children}</ol>
                    ),
                    li: ({ children }) => <li className="leading-relaxed">{children}</li>,
                    strong: ({ children }) => (
                        <strong className="font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                            {children}
                        </strong>
                    ),
                    a: ({ href, children }) =>
                        href?.startsWith('/') ? (
                            <Link href={href} className="font-medium underline decoration-1 underline-offset-2" style={{ color: 'var(--g-accent)' }}>
                                {children}
                            </Link>
                        ) : (
                            <a
                                href={href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="underline decoration-1 underline-offset-2"
                                style={{ color: 'var(--g-accent)' }}
                            >
                                {children}
                            </a>
                        ),
                    code: ({ className, children, ...props }) => {
                        const isBlock = Boolean(className?.includes('language-'));
                        if (!isBlock) {
                            return (
                                <code
                                    className="rounded px-1.5 py-0.5 text-[12px]"
                                    style={{
                                        background: 'var(--oil-highest)',
                                        color: 'var(--g-accent)',
                                        fontFamily: 'var(--font-jetbrains), monospace',
                                    }}
                                    {...props}
                                >
                                    {children}
                                </code>
                            );
                        }
                        return <code className={className} {...props}>{children}</code>;
                    },
                    pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
                    h1: ({ children }) => (
                        <h3 className="mb-2 mt-3 text-base font-semibold first:mt-0">{children}</h3>
                    ),
                    h2: ({ children }) => (
                        <h3 className="mb-2 mt-3 text-base font-semibold first:mt-0">{children}</h3>
                    ),
                    h3: ({ children }) => (
                        <h4 className="mb-2 mt-3 text-sm font-semibold first:mt-0">{children}</h4>
                    ),
                    blockquote: ({ children }) => (
                        <blockquote
                            className="mb-3 border-l-2 pl-3 last:mb-0"
                            style={{
                                borderColor: 'var(--g-accent)',
                                color: 'var(--g-on-surface-variant)',
                            }}
                        >
                            {children}
                        </blockquote>
                    ),
                    hr: () => (
                        <hr className="my-4" style={{ borderColor: 'var(--gb-1)' }} />
                    ),
                    table: ({ children }) => (
                        <div className="mb-3 overflow-x-auto rounded-[10px] last:mb-0" style={{ border: '1px solid var(--gb-1)' }}>
                            <table className="w-full text-left text-[13px]">{children}</table>
                        </div>
                    ),
                    th: ({ children }) => (
                        <th
                            className="border-b px-3 py-2 text-[12px] font-semibold"
                            style={{ borderColor: 'var(--gb-1)', background: 'var(--oil-low)' }}
                        >
                            {children}
                        </th>
                    ),
                    td: ({ children }) => (
                        <td
                            className="border-b px-3 py-2"
                            style={{ borderColor: 'var(--gb-1)', color: 'var(--g-on-surface-variant)' }}
                        >
                            {children}
                        </td>
                    ),
                }}
            >
                {content}
            </ReactMarkdown>
        </div>
    );
}

function CodeBlock({ children }: { children: React.ReactNode }) {
    const [copied, setCopied] = useState(false);

    const text = extractText(children);

    async function copy() {
        try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        } catch {
            /* ignore */
        }
    }

    return (
        <div
            className="mb-3 overflow-hidden rounded-[10px] last:mb-0"
            style={{
                background: 'var(--oil-low)',
                border: '1px solid var(--gb-1)',
            }}
        >
            <div
                className="flex items-center justify-between px-3 py-1.5"
                style={{ background: 'var(--oil-high)' }}
            >
                <span
                    className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider"
                    style={{
                        color: 'var(--g-outline)',
                        fontFamily: 'var(--font-jetbrains), monospace',
                    }}
                >
                    <span className="material-symbols-outlined text-[14px]">terminal</span>
                    Code
                </span>
                <button
                    type="button"
                    onClick={() => void copy()}
                    className="inline-flex items-center gap-1 rounded-[6px] px-2 py-0.5 text-[11px] transition-colors hover:bg-[var(--oil-bright)]"
                    style={{ color: 'var(--g-on-surface-variant)' }}
                >
                    <span className="material-symbols-outlined text-[14px]">
                        {copied ? 'check' : 'content_copy'}
                    </span>
                    {copied ? 'Copied' : 'Copy'}
                </button>
            </div>
            <pre
                className="overflow-x-auto p-3 text-[12px] leading-relaxed"
                style={{
                    color: 'var(--g-on-surface)',
                    fontFamily: 'var(--font-jetbrains), monospace',
                }}
            >
                {children}
            </pre>
        </div>
    );
}

function extractText(node: React.ReactNode): string {
    if (typeof node === 'string' || typeof node === 'number') return String(node);
    if (Array.isArray(node)) return node.map(extractText).join('');
    if (node && typeof node === 'object' && 'props' in node) {
        const el = node as { props?: { children?: React.ReactNode } };
        return extractText(el.props?.children);
    }
    return '';
}
