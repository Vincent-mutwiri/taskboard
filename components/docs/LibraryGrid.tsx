'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    Hash, FileText, Code2, Box, FilePlus2, Save, X, Search, Plus, Image, Video, File,
} from 'lucide-react';
import type { DocNodeType, DocNodeWithMeta } from '@/lib/types/doc.types';
import { fetchWithCsrf } from '@/lib/utils/client-fetch';
import { useToast } from '@/components/providers/ToastProvider';

// ---------------------------------------------------------------------------
// Node type config — icons + colours matching docs
// ---------------------------------------------------------------------------

export const NODE_TYPE_CONFIG: Record<DocNodeType, { icon: React.FC<{ className?: string }>, label: string, color: string, bg: string }> = {
    section:   { icon: Hash,     label: 'Section',   color: '#1A73E8', bg: '#e8f0fe' },
    page:      { icon: FileText, label: 'Page',       color: '#16a34a', bg: '#f0fdf4' },
    api:       { icon: Code2,    label: 'API',        color: '#0f172a', bg: '#f1f5f9' },
    component: { icon: Box,      label: 'Component',  color: '#7c3aed', bg: '#ede9fe' },
    image:     { icon: Image,    label: 'Image',      color: '#14b8a6', bg: '#f0fdfa' },
    video:     { icon: Video,    label: 'Video',      color: '#f59e0b', bg: '#fffbeb' },
    file:      { icon: File,     label: 'File',       color: '#6366f1', bg: '#eef2ff' },
};

export const STATUS_CONFIG = {
    stable:     { label: 'Stable',     color: '#16a34a', bg: '#f0fdf4', border: '#bbf7d0' },
    beta:       { label: 'Beta',       color: '#d97706', bg: '#fffbeb', border: '#fde68a' },
    deprecated: { label: 'Deprecated', color: '#dc2626', bg: '#fef2f2', border: '#fca5a5' },
};

function timeAgo(date: Date): string {
    const s = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
    if (s < 60) return 'just now';
    const m = Math.floor(s / 60);
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    const d = Math.floor(h / 24);
    if (d < 30) return `${d}d ago`;
    return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface LibraryGridProps {
    spaces: DocNodeWithMeta[];
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function LibraryGrid({ spaces }: LibraryGridProps) {
    const [isCreating, setIsCreating] = useState(false);
    const [title, setTitle] = useState('');
    const [nodeType, setNodeType] = useState<DocNodeType>('section');
    const [summary, setSummary] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const toast = useToast();
    const router = useRouter();

    const filtered = spaces.filter(s => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
            s.title.toLowerCase().includes(q) ||
            s.summary?.toLowerCase().includes(q) ||
            s.productArea?.toLowerCase().includes(q) ||
            s.tags?.some(t => t.toLowerCase().includes(q))
        );
    });

    const saveNew = async () => {
        if (!title.trim()) { toast('Title is required', 'error'); return; }
        setIsSaving(true);
        try {
            const res = await fetchWithCsrf('/api/docs', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    title: title.trim(),
                    parentId: null,
                    nodeType,
                    status: 'stable',
                    draft: false,
                    summary: summary.trim() || undefined,
                }),
            });
            if (!res.ok) {
                const data = await res.json().catch(() => ({})) as { error?: { message?: string } };
                throw new Error(data.error?.message ?? 'Failed to create');
            }
            toast('Section created', 'success');
            setIsCreating(false);
            setTitle('');
            setSummary('');
            setNodeType('section');
            router.refresh();
        } catch (err) {
            toast(err instanceof Error ? err.message : 'Failed to create', 'error');
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="space-y-6">
            {/* Top bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                {/* Search Bar */}
                <div 
                    className="flex-1 relative flex items-center rounded-lg px-4 py-2.5 max-w-xl"
                    style={{
                        background: 'var(--oil-lowest)',
                        border: '1px solid var(--gb-1)',
                        boxShadow: 'var(--g-shadow-1)'
                    }}
                >
                    <Search className="h-5 w-5 mr-2" style={{ color: 'var(--g-outline)' }} />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        placeholder="Search documentation sections, guides, or APIs..."
                        className="w-full bg-transparent text-sm placeholder:text-sm focus:outline-none"
                        style={{ color: 'var(--g-on-surface)' }}
                    />
                    {searchQuery && (
                        <button 
                            type="button" 
                            onClick={() => setSearchQuery('')} 
                            className="transition-colors"
                            style={{ color: 'var(--g-outline)' }}
                        >
                            <X className="h-4 w-4" />
                        </button>
                    )}
                </div>

                {!isCreating && (
                    <button
                        type="button"
                        onClick={() => setIsCreating(true)}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-all shadow-md"
                        style={{
                            background: 'var(--g-accent)',
                            color: 'white'
                        }}
                    >
                        <Plus className="h-4 w-4" />
                        <span>New Section</span>
                    </button>
                )}
            </div>

            {/* Create form */}
            {isCreating && (
                <div 
                    className="rounded-lg p-6 shadow-xl"
                    style={{
                        background: 'var(--oil-lowest)',
                        border: '1px solid var(--gb-1)'
                    }}
                >
                    <div className="mb-4 flex items-center justify-between">
                        <h3 className="text-lg font-semibold" style={{ color: 'var(--g-on-surface)' }}>New top-level section</h3>
                        <button 
                            type="button" 
                            onClick={() => { setIsCreating(false); setTitle(''); setSummary(''); }} 
                            className="transition-colors"
                            style={{ color: 'var(--g-outline)' }}
                        >
                            <X className="h-5 w-5" />
                        </button>
                    </div>

                    {/* Type selector */}
                    <div className="mb-4">
                        <p className="mb-2 text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--g-outline)' }}>Type</p>
                        <div className="flex flex-wrap gap-2">
                            {(Object.entries(NODE_TYPE_CONFIG) as [DocNodeType, typeof NODE_TYPE_CONFIG[DocNodeType]][]).map(([t, cfg]) => {
                                const Icon = cfg.icon;
                                return (
                                    <button
                                        key={t}
                                        type="button"
                                        onClick={() => setNodeType(t)}
                                        className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-all`}
                                        style={nodeType === t ? { 
                                            background: cfg.bg, 
                                            color: cfg.color,
                                            boxShadow: '0 0 16px rgba(255,255,255,0.08)'
                                        } : {
                                            background: 'var(--oil-low)',
                                            color: 'var(--g-outline)',
                                            border: '1px solid var(--gb-1)'
                                        }}
                                    >
                                        <Icon className="h-3.5 w-3.5" />
                                        {cfg.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="mb-3">
                        <label className="mb-1 block text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--g-outline)' }}>
                            Title <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="text"
                            value={title}
                            onChange={e => setTitle(e.target.value)}
                            onKeyDown={e => { if (e.key === 'Enter' && !isSaving) saveNew(); if (e.key === 'Escape') setIsCreating(false); }}
                            autoFocus
                            placeholder="e.g. Authentication, API Reference…"
                            className="w-full rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2"
                            style={{
                                background: 'var(--oil-low)',
                                border: '1px solid var(--gb-1)',
                                color: 'var(--g-on-surface)'
                            }}
                        />
                    </div>
                    <div className="mb-4">
                        <label className="mb-1 block text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--g-outline)' }}>
                            Summary <span className="font-normal">optional</span>
                        </label>
                        <input
                            type="text"
                            value={summary}
                            onChange={e => setSummary(e.target.value)}
                            placeholder="Short description shown on the library page"
                            maxLength={240}
                            className="w-full rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2"
                            style={{
                                background: 'var(--oil-low)',
                                border: '1px solid var(--gb-1)',
                                color: 'var(--g-on-surface)'
                            }}
                        />
                    </div>

                    <div className="flex justify-end gap-2">
                        <button 
                            type="button" 
                            onClick={() => { setIsCreating(false); setTitle(''); setSummary(''); }} 
                            className="px-4 py-2 rounded-lg text-sm font-medium transition-colors"
                            style={{
                                background: 'var(--oil-low)',
                                border: '1px solid var(--gb-1)',
                                color: 'var(--g-on-surface)'
                            }}
                        >
                            Cancel
                        </button>
                        <button 
                            type="button" 
                            onClick={saveNew} 
                            disabled={isSaving || !title.trim()} 
                            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-50 transition-colors"
                            style={{
                                background: 'var(--g-accent)',
                                color: 'white'
                            }}
                        >
                            <Save className="h-4 w-4" />
                            {isSaving ? 'Creating…' : 'Create'}
                        </button>
                    </div>
                </div>
            )}

            {/* Results */}
            {filtered.length === 0 && !isCreating ? (
                <EmptyState onNew={() => setIsCreating(true)} hasSearch={!!searchQuery} />
            ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {filtered.map(space => (
                        <SpaceCard key={space._id} space={space} />
                    ))}
                </div>
            )}
        </div>
    );
}

// ---------------------------------------------------------------------------
// Space card
// ---------------------------------------------------------------------------

function SpaceCard({ space }: { space: DocNodeWithMeta }) {
    const type = space.nodeType ?? 'section';
    const cfg = NODE_TYPE_CONFIG[type] ?? NODE_TYPE_CONFIG.section;
    const Icon = cfg.icon;
    const status = space.status ? STATUS_CONFIG[space.status] : null;

    return (
        <Link
            href={`/docs/${space.slug}`}
            className="group flex flex-col gap-3 rounded-lg p-4 transition-all hover:shadow-lg"
            style={{
                background: 'var(--oil-lowest)',
                border: '1px solid var(--gb-1)',
                boxShadow: 'var(--g-shadow-1)'
            }}
        >
            {/* Header row */}
            <div className="flex items-start justify-between gap-2">
                {/* Type badge */}
                <span
                    className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                    style={{ background: cfg.bg, color: cfg.color }}
                >
                    <Icon className="h-3 w-3" />
                    {cfg.label}
                </span>

                <div className="flex items-center gap-1.5">
                    {/* Status badge */}
                    {status && (
                        <span
                            className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                            style={{ background: status.bg, color: status.color, border: `1px solid ${status.border}` }}
                        >
                            {status.label}
                        </span>
                    )}
                    {/* Draft badge */}
                    {space.draft && (
                        <span 
                            className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                            style={{
                                background: 'var(--oil-low)',
                                color: 'var(--g-outline)',
                                border: '1px solid var(--gb-1)'
                            }}
                        >
                            Draft
                        </span>
                    )}
                    {/* Child count */}
                    {space.childCount > 0 && (
                        <span 
                            className="rounded px-1.5 py-0.5 font-mono text-[10px]"
                            style={{
                                background: 'var(--oil-low)',
                                color: 'var(--g-outline)'
                            }}
                        >
                            {space.childCount}
                        </span>
                    )}
                </div>
            </div>

            {/* Title */}
            <div>
                <h3 
                    className="text-sm font-semibold group-hover:opacity-80 transition-opacity"
                    style={{ color: 'var(--g-on-surface)' }}
                >
                    {space.title}
                </h3>
                {space.summary && (
                    <p 
                        className="mt-1 line-clamp-2 text-xs leading-5"
                        style={{ color: 'var(--g-outline)' }}
                    >
                        {space.summary}
                    </p>
                )}
            </div>

            {/* Tags */}
            {space.tags && space.tags.length > 0 && (
                <div className="flex flex-wrap gap-1">
                    {space.tags.slice(0, 4).map(tag => (
                        <span 
                            key={tag} 
                            className="rounded-full px-2 py-0.5 text-[10px]"
                            style={{
                                background: 'var(--oil-low)',
                                color: 'var(--g-outline)',
                                border: '1px solid var(--gb-1)'
                            }}
                        >
                            #{tag}
                        </span>
                    ))}
                </div>
            )}

            {/* Footer */}
            <div 
                className="mt-auto pt-1 text-[11px]"
                style={{ color: 'var(--g-outline)' }}
            >
                Updated {timeAgo(space.updatedAt)}{space.updatedByName ? ` · ${space.updatedByName}` : ''}
            </div>
        </Link>
    );
}

// ---------------------------------------------------------------------------
// Empty state
// ---------------------------------------------------------------------------

function EmptyState({ onNew, hasSearch }: { onNew: () => void; hasSearch: boolean }) {
    return (
        <div 
            className="rounded-lg p-12 text-center"
            style={{
                background: 'var(--oil-lowest)',
                border: '1px dashed var(--gb-1)'
            }}
        >
            <FilePlus2 className="mx-auto mb-3 h-8 w-8" style={{ color: 'var(--g-outline)' }} />
            {hasSearch ? (
                <p className="text-sm" style={{ color: 'var(--g-outline)' }}>No docs match your search.</p>
            ) : (
                <>
                    <p className="text-sm" style={{ color: 'var(--g-outline)' }}>No documentation yet.</p>
                    <button 
                        type="button" 
                        onClick={onNew} 
                        className="mt-3 text-sm font-medium transition-colors"
                        style={{ color: 'var(--g-accent)' }}
                    >
                        Create the first section →
                    </button>
                </>
            )}
        </div>
    );
}
