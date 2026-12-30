'use client';

import { useState, useRef, useCallback } from 'react';
import { MarkdownContent } from './MarkdownContent';

interface RichTextEditorProps {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    minHeight?: string;
}

export function RichTextEditor({ 
    value, 
    onChange, 
    placeholder = 'Write your content here...', 
    minHeight = '28rem' 
}: RichTextEditorProps) {
    const [tab, setTab] = useState<'write' | 'preview'>('write');
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    // Insert markdown formatting at cursor position
    const insertMarkdown = useCallback((before: string, after: string = '') => {
        const textarea = textareaRef.current;
        if (!textarea) return;

        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const selectedText = value.substring(start, end);
        const newText = value.substring(0, start) + before + selectedText + after + value.substring(end);
        
        onChange(newText);
        
        // Restore focus and set cursor position
        setTimeout(() => {
            textarea.focus();
            const newCursorPos = start + before.length + selectedText.length;
            textarea.setSelectionRange(newCursorPos, newCursorPos);
        }, 0);
    }, [value, onChange]);

    // Insert text at cursor
    const insertText = useCallback((text: string) => {
        const textarea = textareaRef.current;
        if (!textarea) return;

        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const newText = value.substring(0, start) + text + value.substring(end);
        
        onChange(newText);
        
        setTimeout(() => {
            textarea.focus();
            const newCursorPos = start + text.length;
            textarea.setSelectionRange(newCursorPos, newCursorPos);
        }, 0);
    }, [value, onChange]);

    // Toolbar buttons
    const ToolbarButton = ({ icon, title, onClick }: { icon: string; title: string; onClick: () => void }) => (
        <button
            type="button"
            onClick={onClick}
            title={title}
            className="flex h-8 w-8 items-center justify-center rounded hover:opacity-70 transition-opacity"
            style={{ color: 'var(--g-on-surface)' }}
        >
            <span className="material-symbols-outlined text-[18px]">{icon}</span>
        </button>
    );

    const ToolbarSeparator = () => (
        <div className="h-6 w-px" style={{ background: 'var(--gb-1)' }} />
    );

    return (
        <div>
            {/* Toolbar */}
            <div 
                className="mb-2 flex flex-wrap items-center gap-1 rounded-lg border p-2"
                style={{
                    background: 'var(--oil-lowest)',
                    borderColor: 'var(--gb-1)',
                    boxShadow: 'var(--g-shadow-1)'
                }}
            >
                {/* View Mode Tabs */}
                <div className="flex gap-1 rounded border p-0.5 mr-2" style={{ borderColor: 'var(--gb-1)', background: 'var(--oil-low)' }}>
                    <button
                        type="button"
                        onClick={() => setTab('write')}
                        className={`flex items-center gap-1.5 rounded px-3 py-1 text-xs font-semibold transition-all ${
                            tab === 'write' ? 'text-white' : ''
                        }`}
                        style={tab === 'write' ? { background: 'var(--g-accent)' } : { color: 'var(--g-on-surface-variant)' }}
                    >
                        <span className="material-symbols-outlined text-[14px]">edit</span>
                        Write
                    </button>
                    <button
                        type="button"
                        onClick={() => setTab('preview')}
                        className={`flex items-center gap-1.5 rounded px-3 py-1 text-xs font-semibold transition-all ${
                            tab === 'preview' ? 'text-white' : ''
                        }`}
                        style={tab === 'preview' ? { background: 'var(--g-accent)' } : { color: 'var(--g-on-surface-variant)' }}
                    >
                        <span className="material-symbols-outlined text-[14px]">visibility</span>
                        Preview
                    </button>
                </div>

                <ToolbarSeparator />

                {/* Text Formatting */}
                <ToolbarButton icon="format_bold" title="Bold (Ctrl+B)" onClick={() => insertMarkdown('**', '**')} />
                <ToolbarButton icon="format_italic" title="Italic (Ctrl+I)" onClick={() => insertMarkdown('_', '_')} />
                <ToolbarButton icon="format_strikethrough" title="Strikethrough" onClick={() => insertMarkdown('~~', '~~')} />
                <ToolbarButton icon="code" title="Inline Code" onClick={() => insertMarkdown('`', '`')} />

                <ToolbarSeparator />

                {/* Headings */}
                <ToolbarButton icon="title" title="Heading 1" onClick={() => insertText('# ')} />
                <ToolbarButton icon="format_size" title="Heading 2" onClick={() => insertText('## ')} />
                <ToolbarButton icon="notes" title="Heading 3" onClick={() => insertText('### ')} />

                <ToolbarSeparator />

                {/* Lists */}
                <ToolbarButton icon="format_list_bulleted" title="Bullet List" onClick={() => insertText('- ')} />
                <ToolbarButton icon="format_list_numbered" title="Numbered List" onClick={() => insertText('1. ')} />
                <ToolbarButton icon="checklist" title="Task List" onClick={() => insertText('- [ ] ')} />

                <ToolbarSeparator />

                {/* Links & Media */}
                <ToolbarButton icon="link" title="Link" onClick={() => insertMarkdown('[', '](url)')} />
                <ToolbarButton icon="image" title="Image" onClick={() => insertText('![alt text](image-url)')} />
                <ToolbarButton icon="table_chart" title="Table" onClick={() => insertText('\n| Column 1 | Column 2 |\n|----------|----------|\n| Cell 1   | Cell 2   |\n')} />

                <ToolbarSeparator />

                {/* Code & Quotes */}
                <ToolbarButton icon="data_object" title="Code Block" onClick={() => insertText('\n```\ncode here\n```\n')} />
                <ToolbarButton icon="format_quote" title="Quote" onClick={() => insertText('> ')} />
                <ToolbarButton icon="horizontal_rule" title="Horizontal Rule" onClick={() => insertText('\n---\n')} />
            </div>

            {/* Editor/Preview Area */}
            {tab === 'write' ? (
                <textarea
                    ref={textareaRef}
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    placeholder={placeholder}
                    className="w-full rounded-lg border px-4 py-3 font-mono text-sm leading-6 focus:outline-none focus:ring-2 resize-none"
                    style={{
                        minHeight,
                        background: 'var(--oil-base)',
                        borderColor: 'var(--gb-1)',
                        color: 'var(--g-on-surface)',
                        boxShadow: 'var(--g-shadow-1)'
                    }}
                    onKeyDown={(e) => {
                        // Keyboard shortcuts
                        if (e.ctrlKey || e.metaKey) {
                            if (e.key === 'b') {
                                e.preventDefault();
                                insertMarkdown('**', '**');
                            } else if (e.key === 'i') {
                                e.preventDefault();
                                insertMarkdown('_', '_');
                            } else if (e.key === 'k') {
                                e.preventDefault();
                                insertMarkdown('[', '](url)');
                            }
                        }
                    }}
                />
            ) : (
                <div 
                    className="w-full rounded-lg border px-4 py-3 overflow-auto"
                    style={{
                        minHeight,
                        background: 'var(--oil-base)',
                        borderColor: 'var(--gb-1)',
                        boxShadow: 'var(--g-shadow-1)'
                    }}
                >
                    {value.trim() ? (
                        <MarkdownContent content={value} />
                    ) : (
                        <p className="text-sm italic" style={{ color: 'var(--g-on-surface-variant)' }}>
                            Nothing to preview yet. Start writing in the Write tab.
                        </p>
                    )}
                </div>
            )}

            {/* Helper Text */}
            <div className="mt-2 flex items-center justify-between text-xs" style={{ color: 'var(--g-on-surface-variant)' }}>
                <div className="flex items-center gap-4">
                    <span>{value.length.toLocaleString()} characters</span>
                    <span>{value.trim().split(/\s+/).filter(Boolean).length.toLocaleString()} words</span>
                </div>
                <span>Markdown supported</span>
            </div>
        </div>
    );
}
