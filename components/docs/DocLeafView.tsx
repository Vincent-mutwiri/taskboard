'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { File, Folder, Save, X } from 'lucide-react';
import type { DocNodeWithMeta } from '@/lib/types/doc.types';
import type { Project } from '@/lib/types/project.types';
import { fetchWithCsrf } from '@/lib/utils/client-fetch';
import { useToast } from '@/components/providers/ToastProvider';
import { DocBreadcrumb } from './DocBreadcrumb';
import { DocTree } from './DocTree';
import { MarkdownContent } from './MarkdownContent';
import { DocEditor, DocDraft } from './DocEditor';
import { DocActions } from './DocActions';
import { NODE_TYPE_CONFIG, STATUS_CONFIG } from './LibraryGrid';
import { DocGuidanceBanner } from './DocGuidanceBanner';
import { MediaView } from './MediaView';

interface DocLeafViewProps {
    node: DocNodeWithMeta;
    ancestors: DocNodeWithMeta[];
    allSiblingTree: DocNodeWithMeta[];
    spaceNode: DocNodeWithMeta;
    parentOptions: Array<{ _id: string | null; label: string; depth: number }>;
    projects?: Project[];
    slugPath: string[];
}

function formatDate(date: Date): string {
    return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function timeAgo(date: Date): string {
    const seconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
    if (seconds < 60) return 'just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days}d ago`;
    return formatDate(date);
}

// Client-side only time display to avoid hydration mismatches
function TimeAgoDisplay({ date }: { date: Date }) {
    const [mounted, setMounted] = useState(false);
    
    useEffect(() => {
        setMounted(true);
    }, []);
    
    // Show static date on server, relative time on client after hydration
    if (!mounted) {
        return <>{formatDate(date)}</>;
    }
    
    return <>{timeAgo(date)}</>;
}

export function DocLeafView({
    node, ancestors, allSiblingTree, spaceNode, parentOptions, projects = [], slugPath,
}: DocLeafViewProps) {
    const [mode, setMode] = useState<'view' | 'edit'>('view');
    const [draft, setDraft] = useState<DocDraft>({
        title: node.title,
        summary: node.summary ?? '',
        content: node.content ?? '',
        parentId: node.parentId,
    });
    const [isSaving, setIsSaving] = useState(false);
    const [mobileTreeOpen, setMobileTreeOpen] = useState(false);
    const toast = useToast();
    const router = useRouter();

    const expandedIds = new Set<string>(ancestors.map(a => a._id));
    expandedIds.add(node._id);

    const ancestorSlugs = ancestors.map(a => a.slug);
    // Path before the space root. DocTree appends each node's slug, so do not
    // include spaceNode.slug here (that caused /docs/{space}/{space}/... 404s).
    const spaceAncestorIndex = ancestors.findIndex(a => a._id === spaceNode._id);
    const treeBasePath = [
        'docs',
        ...ancestors
            .slice(0, spaceAncestorIndex >= 0 ? spaceAncestorIndex : 0)
            .map(a => a.slug),
    ];
    const save = async () => {
        if (!draft.title.trim()) { toast('Title is required', 'error'); return; }
        setIsSaving(true);
        try {
            const res = await fetchWithCsrf(`/api/docs/${node._id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    title: draft.title.trim(),
                    parentId: draft.parentId,
                    summary: draft.summary.trim() || undefined,
                    content: draft.content.trim() || undefined,
                }),
            });
            if (!res.ok) {
                const data = await res.json().catch(() => ({})) as { error?: { message?: string } };
                throw new Error(data.error?.message ?? 'Failed to save');
            }
            toast('Saved', 'success');
            setMode('view');
            router.refresh();
        } catch (err) {
            toast(err instanceof Error ? err.message : 'Failed to save', 'error');
        } finally {
            setIsSaving(false);
        }
    };

    // Type + status metadata
    const typeCfg = NODE_TYPE_CONFIG[node.nodeType ?? 'page'];
    const TypeIcon = typeCfg.icon;
    const statusCfg = node.status ? STATUS_CONFIG[node.status] : null;

    return (
        <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
            {/* Desktop sidebar */}
            <aside 
                className="hidden rounded-2xl border p-3 lg:block"
                style={{
                    background: 'var(--oil-lowest)',
                    borderColor: 'var(--gb-1)',
                    boxShadow: 'var(--g-shadow-1)'
                }}
            >
                <p 
                    className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--g-on-surface-variant)' }}
                >
                    {spaceNode.title}
                </p>
                <DocTree
                    nodes={[spaceNode, ...allSiblingTree]}
                    activeId={node._id}
                    basePath={treeBasePath}
                    depth={0}
                    parentId={spaceNode.parentId}
                    expandedIds={expandedIds}
                />
            </aside>

            {mobileTreeOpen && (
                <div className="fixed inset-0 z-40 lg:hidden">
                    <button
                        type="button"
                        className="absolute inset-0"
                        style={{ background: 'rgba(0,0,0,0.45)' }}
                        aria-label="Close tree"
                        onClick={() => setMobileTreeOpen(false)}
                    />
                    <aside
                        className="absolute inset-y-0 left-0 flex w-[min(18rem,88vw)] flex-col overflow-y-auto p-3"
                        style={{
                            background: 'var(--oil-base)',
                            borderRight: '1px solid var(--gb-1)',
                            boxShadow: 'var(--g-shadow-1)',
                        }}
                    >
                        <div className="mb-3 flex items-center justify-between gap-2 px-1">
                            <p
                                className="truncate text-[11px] font-semibold uppercase tracking-wide"
                                style={{ color: 'var(--g-on-surface-variant)' }}
                            >
                                {spaceNode.title}
                            </p>
                            <button
                                type="button"
                                onClick={() => setMobileTreeOpen(false)}
                                className="rounded-lg p-1"
                                style={{ color: 'var(--g-outline)' }}
                                aria-label="Close"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                        <div onClick={() => setMobileTreeOpen(false)}>
                            <DocTree
                                nodes={[spaceNode, ...allSiblingTree]}
                                activeId={node._id}
                                basePath={treeBasePath}
                                depth={0}
                                parentId={spaceNode.parentId}
                                expandedIds={expandedIds}
                            />
                        </div>
                    </aside>
                </div>
            )}

            {/* Main */}
            <div className="min-w-0">
                <div className="mb-3 flex items-center gap-2 lg:hidden">
                    <button
                        type="button"
                        onClick={() => setMobileTreeOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium"
                        style={{
                            background: 'var(--oil-low)',
                            border: '1px solid var(--gb-1)',
                            color: 'var(--g-on-surface)',
                        }}
                    >
                        <Folder className="h-3.5 w-3.5" />
                        Tree
                    </button>
                </div>
                <DocBreadcrumb ancestors={ancestors} current={node} />

                {/* Writing guidance banner — visible when editing */}
                <DocGuidanceBanner sectionSlug={slugPath[0] ?? 'general'} isEditing={mode === 'edit'} />

                {/* Header */}
                <div className="mb-4 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                        {/* Type + status chips */}
                        <div className="mb-2 flex flex-wrap items-center gap-2">
                            <span
                                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                                style={{ background: typeCfg.bg, color: typeCfg.color }}
                            >
                                <TypeIcon className="h-3 w-3" />
                                {typeCfg.label}
                            </span>
                            {statusCfg && (
                                <span
                                    className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                                    style={{ background: statusCfg.bg, color: statusCfg.color, border: `1px solid ${statusCfg.border}` }}
                                >
                                    {statusCfg.label}
                                </span>
                            )}
                            {node.draft && (
                                <span 
                                    className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                                    style={{ background: 'var(--oil-low)', color: 'var(--g-on-surface-variant)' }}
                                >
                                    Draft
                                </span>
                            )}
                            {node.productArea && (
                                <span 
                                    className="rounded-full px-2 py-0.5 text-[10px] font-medium"
                                    style={{ background: 'var(--oil-low)', color: 'var(--g-accent)' }}
                                >
                                    {node.productArea}
                                </span>
                            )}
                        </div>

                        <div className="mb-1 flex items-center gap-2">
                            <span className="material-symbols-outlined h-4 w-4 flex-shrink-0 text-[16px]" style={{ color: 'var(--g-on-surface-variant)' }}>description</span>
                            <h1 className="truncate text-2xl font-bold" style={{ color: 'var(--g-on-surface)' }}>{node.title}</h1>
                        </div>
                        <p className="text-xs" style={{ color: 'var(--g-on-surface-variant)' }}>
                            Updated <TimeAgoDisplay date={node.updatedAt} />{node.updatedByName ? ` · ${node.updatedByName}` : ''}
                        </p>
                    </div>

                    <div className="flex-shrink-0">
                        <DocActions
                            node={node}
                            ancestorSlugs={ancestorSlugs}
                            parentOptions={parentOptions}
                            projects={projects}
                            variant="compact"
                            onEdit={() => setMode('edit')}
                        />
                    </div>
                </div>

                {/* Actions row */}
                {mode === 'view' && (
                    <div className="mb-5 border-b pb-4" style={{ borderColor: 'var(--gb-1)' }}>
                        <DocActions
                            node={node}
                            ancestorSlugs={ancestorSlugs}
                            parentOptions={parentOptions}
                            projects={projects}
                            variant="full"
                            onEdit={() => setMode('edit')}
                        />
                    </div>
                )}

                {/* Edit form */}
                {mode === 'edit' && (
                    <div 
                        className="mb-6 rounded-lg border p-5"
                        style={{
                            background: 'var(--oil-lowest)',
                            borderColor: 'var(--gb-1)',
                            boxShadow: 'var(--g-shadow-1)'
                        }}
                    >
                        <div className="mb-4 flex items-center justify-between">
                            <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--g-on-surface-variant)' }}>Edit page</p>
                            <div className="flex gap-2">
                                <button 
                                    type="button" 
                                    onClick={() => setMode('view')} 
                                    className="rounded-md border px-3 py-1.5 text-sm font-medium"
                                    style={{
                                        background: 'var(--oil-low)',
                                        borderColor: 'var(--gb-1)',
                                        color: 'var(--g-on-surface)'
                                    }}
                                >
                                    <span className="material-symbols-outlined text-[16px]">close</span>
                                </button>
                                <button 
                                    type="button" 
                                    onClick={save} 
                                    disabled={isSaving} 
                                    className="inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
                                    style={{ background: 'var(--g-accent)' }}
                                >
                                    <span className="material-symbols-outlined text-[16px]">save</span>
                                    {isSaving ? 'Saving…' : 'Save'}
                                </button>
                            </div>
                        </div>
                        <DocEditor
                            draft={draft}
                            parentOptions={parentOptions}
                            onChange={setDraft}
                            hideParentSelector
                        />
                    </div>
                )}

                {/* Tags */}
                {mode === 'view' && node.tags && node.tags.length > 0 && (
                    <div className="mb-4 flex flex-wrap gap-1.5">
                        {node.tags.map(tag => (
                            <span 
                                key={tag} 
                                className="rounded-full px-2 py-0.5 text-[11px]"
                                style={{ background: 'var(--oil-low)', color: 'var(--g-on-surface-variant)' }}
                            >
                                #{tag}
                            </span>
                        ))}
                    </div>
                )}

                {/* Content */}
                {mode === 'view' && (
                    <>
                        {/* Media content (images, videos, files) */}
                        {(node.nodeType === 'image' || node.nodeType === 'video' || node.nodeType === 'file') && node.mediaUrl ? (
                            <MediaView node={node} />
                        ) : (
                            /* Document content */
                            <div 
                                className="rounded-lg border p-5"
                                style={{
                                    background: 'var(--oil-lowest)',
                                    borderColor: 'var(--gb-1)',
                                    boxShadow: 'var(--g-shadow-1)'
                                }}
                            >
                                {node.summary && (
                                    <p 
                                        className="mb-6 rounded-md border p-4 text-sm leading-6"
                                        style={{
                                            background: 'var(--oil-low)',
                                            borderColor: 'var(--gb-1)',
                                            color: 'var(--g-on-surface)'
                                        }}
                                    >
                                        {node.summary}
                                    </p>
                                )}
                                {node.content ? (
                                    <MarkdownContent content={node.content} />
                                ) : (
                                    <div 
                                        className="rounded-md border border-dashed p-8 text-center"
                                        style={{ borderColor: 'var(--gb-1)' }}
                                    >
                                        <p className="text-sm" style={{ color: 'var(--g-on-surface-variant)' }}>No content yet.</p>
                                        <button 
                                            type="button" 
                                            onClick={() => setMode('edit')} 
                                            className="mt-2 text-sm font-medium"
                                            style={{ color: 'var(--g-accent)' }}
                                        >
                                            Add content →
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
