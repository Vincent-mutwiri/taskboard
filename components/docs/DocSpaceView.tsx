'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { File, Folder, Save, X, Hash, Code2, Box, FileText, Image as ImageIcon, Video as VideoIcon } from 'lucide-react';
import type { DocNodeType, DocNodeWithMeta } from '@/lib/types/doc.types';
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
import { ContentTypeSelector, type ContentType } from './ContentTypeSelector';
import { MediaUploader } from './MediaUploader';
import { AiDocIntakeDialog } from './AiDocIntakeDialog';

interface DocSpaceViewProps {
    node: DocNodeWithMeta;
    ancestors: DocNodeWithMeta[];
    allDescendants: DocNodeWithMeta[];
    children: DocNodeWithMeta[];
    parentOptions: Array<{ _id: string | null; label: string; depth: number }>;
    projects?: Project[];
    slugPath: string[];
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
    return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatDate(date: Date): string {
    return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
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

const emptyDraft = (node: DocNodeWithMeta): DocDraft => ({
    title: node.title,
    summary: node.summary ?? '',
    content: node.content ?? '',
    parentId: node.parentId,
});

const newChildDraft = (parentId: string): DocDraft => ({
    title: '',
    summary: '',
    content: '',
    parentId,
});

export function DocSpaceView({
    node, ancestors, allDescendants, children, parentOptions, projects = [], slugPath,
}: DocSpaceViewProps) {
    const [mode, setMode] = useState<'view' | 'editSelf' | 'newChild'>('view');
    const [draft, setDraft] = useState<DocDraft>(emptyDraft(node));
    const [isSaving, setIsSaving] = useState(false);
    const [selectedContentType, setSelectedContentType] = useState<ContentType | null>(null);
    const [showContentSelector, setShowContentSelector] = useState(false);
    const [uploadedFile, setUploadedFile] = useState<File | null>(null);
    const [mobileTreeOpen, setMobileTreeOpen] = useState(false);
    const [aiIntakeOpen, setAiIntakeOpen] = useState(false);
    const toast = useToast();
    const router = useRouter();

    useEffect(() => {
        const refresh = () => router.refresh();
        window.addEventListener('docs:changed', refresh);
        return () => window.removeEventListener('docs:changed', refresh);
    }, [router]);

    const expandedIds = new Set<string>(ancestors.map(a => a._id));
    expandedIds.add(node._id);
    const ancestorSlugs = ancestors.map(a => a.slug);
    const childBaseUrl = `/docs/${slugPath.join('/')}`.replace(/\/$/, '');
    // Path to the parent of the tree roots (current node + its descendants).
    // Must NOT include the current node slug — DocTree appends each node's own slug.
    const treeBasePath = ['docs', ...ancestorSlugs];
    // Calculate depth: 0 = root, 1 = folder, 2+ = subfolder
    const depth = ancestors.length;

    const handleNewChild = () => {
        setShowContentSelector(true);
    };

    const handleContentTypeSelected = (type: ContentType) => {
        setSelectedContentType(type);
        setDraft(newChildDraft(node._id));
        
        // For media types, show uploader; for folders and documents, show editor
        if (type === 'image' || type === 'video' || type === 'file') {
            setMode('view'); // Stay in view mode, MediaUploader will be shown
        } else {
            setMode('newChild');
        }
    };

    const handleMediaUpload = async (
        file: File,
        mediaUrl: string,
        extras?: { textContent?: string }
    ) => {
        setUploadedFile(file);

        if (!mediaUrl || mediaUrl.startsWith('blob:')) {
            toast('Upload did not return a permanent URL. Try again.', 'error');
            return;
        }

        setDraft({
            ...draft,
            content: '',
        });

        try {
            const res = await fetchWithCsrf('/api/docs', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    title: draft.title.trim() || file.name,
                    parentId: node._id,
                    nodeType: selectedContentType,
                    status: 'stable',
                    draft: false,
                    summary: draft.summary.trim() || `${selectedContentType} file`,
                    mediaUrl,
                    mediaType: file.type || undefined,
                    fileName: file.name,
                    fileSize: file.size,
                    // Persist text inline so previews work without CORS fetches
                    ...(extras?.textContent !== undefined ? { content: extras.textContent } : {}),
                }),
            });

            if (!res.ok) {
                const data = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
                throw new Error(data.error?.message ?? 'Failed to save media');
            }

            toast(`${selectedContentType} uploaded successfully!`, 'success');
            setSelectedContentType(null);
            setUploadedFile(null);
            router.refresh();
        } catch (err) {
            toast(err instanceof Error ? err.message : 'Upload failed', 'error');
        }
    };

    const save = async () => {
        if (!draft.title.trim()) { toast('Title is required', 'error'); return; }
        setIsSaving(true);
        try {
            const url = mode === 'newChild' ? '/api/docs' : `/api/docs/${node._id}`;
            const method = mode === 'newChild' ? 'POST' : 'PATCH';

            const payload: Record<string, unknown> = {
                title: draft.title.trim(),
                parentId: mode === 'newChild' ? node._id : draft.parentId,
            };

            if (mode === 'newChild') {
                // Determine nodeType based on selectedContentType
                let nodeType: string = 'page';
                if (selectedContentType === 'folder') nodeType = 'section';
                else if (selectedContentType === 'subfolder') nodeType = 'section';
                
                payload.nodeType = nodeType;
                payload.status = 'stable';
                payload.draft = false;
                
                if (selectedContentType === 'folder' || selectedContentType === 'subfolder') {
                    payload.summary = draft.summary.trim() || `${draft.title.trim()} documentation`;
                } else {
                    payload.summary = draft.summary.trim() || undefined;
                    payload.content = draft.content.trim() || '';
                }
            } else {
                payload.summary = draft.summary.trim() || undefined;
                payload.content = draft.content.trim() || undefined;
            }

            const res = await fetchWithCsrf(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            if (!res.ok) {
                const data = await res.json().catch(() => ({})) as { error?: { message?: string } };
                throw new Error(data.error?.message ?? 'Failed to save');
            }
            const responseData = await res.json() as { node?: DocNodeWithMeta };
            const itemLabel = selectedContentType === 'folder' ? 'Folder' : selectedContentType === 'subfolder' ? 'Sub-folder' : 'Document';
            toast(mode === 'newChild' ? `${itemLabel} created` : 'Saved', 'success');
            setMode('view');
            setSelectedContentType(null);

            if (mode === 'newChild' && responseData.node) {
                router.push(`${childBaseUrl}/${responseData.node.slug}`);
            } else {
                router.refresh();
            }
        } catch (err) {
            toast(err instanceof Error ? err.message : 'Failed to save', 'error');
        } finally {
            setIsSaving(false);
        }
    };

    // Node type + status metadata
    const typeCfg = NODE_TYPE_CONFIG[node.nodeType ?? 'section'];
    const TypeIcon = typeCfg.icon;
    const statusCfg = node.status ? STATUS_CONFIG[node.status] : null;

    return (
        <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
            {/* Desktop sidebar */}
            <aside 
                className="hidden lg:block rounded-2xl border p-3"
                style={{
                    background: 'var(--oil-lowest)',
                    borderColor: 'var(--gb-1)',
                    boxShadow: 'var(--g-shadow-1)'
                }}
                data-doc-tree
            >
                <p 
                    className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--g-on-surface-variant)' }}
                >
                    {node.title}
                </p>
                <DocTree
                    nodes={[node, ...allDescendants]}
                    activeId={node._id}
                    basePath={treeBasePath}
                    depth={0}
                    parentId={node.parentId}
                    expandedIds={expandedIds}
                />
            </aside>

            {/* Mobile tree sheet */}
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
                                {node.title}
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
                                nodes={[node, ...allDescendants]}
                                activeId={node._id}
                                basePath={treeBasePath}
                                depth={0}
                                parentId={node.parentId}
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

                {/* Writing guidance banner — visible when adding or editing */}
                <DocGuidanceBanner
                    sectionSlug={slugPath[0] ?? 'general'}
                    isEditing={mode === 'editSelf' || mode === 'newChild'}
                />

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
                                    style={{ background: 'var(--oil-high)', color: 'var(--g-on-surface-variant)' }}
                                >
                                    Draft
                                </span>
                            )}
                            {node.productArea && (
                                <span
                                    className="rounded-full px-2 py-0.5 text-[10px] font-medium"
                                    style={{ background: 'var(--g-accent-dim)', color: 'var(--g-accent)' }}
                                >
                                    {node.productArea}
                                </span>
                            )}
                        </div>

                        <h1 className="truncate text-2xl font-bold" style={{ color: 'var(--g-on-surface)' }}>{node.title}</h1>
                        <p className="mt-1 text-xs" style={{ color: 'var(--g-on-surface-variant)' }}>
                            Updated <TimeAgoDisplay date={node.updatedAt} />{node.updatedByName ? ` · ${node.updatedByName}` : ''}
                            {' · '}{node.childCount} item{node.childCount !== 1 ? 's' : ''}
                        </p>
                    </div>

                    <div className="flex flex-shrink-0 items-center gap-2">
                        {mode === 'view' && (
                            <button
                                type="button"
                                onClick={() => setAiIntakeOpen(true)}
                                className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium"
                                style={{ background: 'var(--oil-low)', borderColor: 'var(--gb-1)', color: 'var(--g-on-surface)' }}
                                title="Let the assistant read and file documents for you"
                            >
                                <span className="material-symbols-outlined text-[14px]" style={{ color: 'var(--g-accent)' }}>auto_awesome</span>
                                <span className="hidden sm:inline">Upload with AI</span>
                            </button>
                        )}
                        {mode === 'view' && (
                            <button
                                type="button"
                                onClick={handleNewChild}
                                className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-white"
                                style={{ background: 'var(--g-accent)' }}
                            >
                                <span className="material-symbols-outlined text-[14px]">add</span>
                                Add
                            </button>
                        )}
                        {(mode === 'editSelf' || mode === 'newChild') && (
                            <>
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
                            </>
                        )}
                        <DocActions
                            node={node}
                            ancestorSlugs={ancestorSlugs}
                            parentOptions={parentOptions}
                            projects={projects}
                            variant="compact"
                            onEdit={() => { setDraft(emptyDraft(node)); setMode('editSelf'); }}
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
                            onEdit={() => { setDraft(emptyDraft(node)); setMode('editSelf'); }}
                        />
                    </div>
                )}

                {/* Edit / New form */}
                {(mode === 'editSelf' || mode === 'newChild') && (
                    <div 
                        className="mb-6 rounded-lg border p-5"
                        style={{
                            background: 'var(--oil-lowest)',
                            borderColor: 'var(--gb-1)',
                            boxShadow: 'var(--g-shadow-1)'
                        }}
                    >
                        <div className="mb-4 flex items-center justify-between">
                            <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--g-on-surface-variant)' }}>
                                {mode === 'newChild' ? `Add ${selectedContentType || 'item'}` : 'Edit'}
                            </p>
                            {selectedContentType && (
                                <span 
                                    className="rounded-full px-2 py-1 text-xs font-semibold"
                                    style={{
                                        background: 'var(--oil-mid)',
                                        color: 'var(--g-accent)'
                                    }}
                                >
                                    {selectedContentType}
                                </span>
                            )}
                        </div>

                        <DocEditor
                            draft={draft}
                            parentOptions={parentOptions}
                            onChange={setDraft}
                            hideParentSelector
                        />
                    </div>
                )}

                {/* Space content */}
                {mode === 'view' && node.content && (
                    <div 
                        className="mb-6 rounded-lg border p-5"
                        style={{
                            background: 'var(--oil-lowest)',
                            borderColor: 'var(--gb-1)',
                            boxShadow: 'var(--g-shadow-1)'
                        }}
                    >
                        {node.summary && (
                            <p 
                                className="mb-5 rounded-md border p-4 text-sm leading-6"
                                style={{
                                    background: 'var(--oil-low)',
                                    borderColor: 'var(--gb-1)',
                                    color: 'var(--g-on-surface)'
                                }}
                            >
                                {node.summary}
                            </p>
                        )}
                        <MarkdownContent content={node.content} />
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

                {/* Children */}
                {mode === 'view' && (
                    <div>
                        <p className="mb-3 text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--g-on-surface-variant)' }}>
                            Contents
                        </p>

                        {children.length === 0 ? (
                            <div 
                                className="rounded-lg border border-dashed p-8 text-center cursor-pointer hover:opacity-70 transition-opacity"
                                style={{ borderColor: 'var(--gb-1)' }}
                                onClick={handleNewChild}
                            >
                                <span className="material-symbols-outlined mx-auto mb-2 block text-[24px]" style={{ color: 'var(--g-on-surface-variant)' }}>folder_open</span>
                                <p className="text-sm" style={{ color: 'var(--g-on-surface-variant)' }}>No items yet.</p>
                                <button 
                                    type="button"
                                    className="mt-2 text-sm font-medium"
                                    style={{ color: 'var(--g-accent)' }}
                                >
                                    Add your first item →
                                </button>
                            </div>
                        ) : (
                            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                                {children.map(child => (
                                    <ChildCard
                                        key={child._id}
                                        child={child}
                                        childBaseUrl={childBaseUrl}
                                        parentOptions={parentOptions}
                                        projects={projects}
                                        ancestorSlugs={[...ancestorSlugs, node.slug].filter(Boolean)}
                                    />
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* Content Type Selector Modal */}
                <ContentTypeSelector
                    isOpen={showContentSelector}
                    onClose={() => setShowContentSelector(false)}
                    onSelect={handleContentTypeSelected}
                    depth={depth}
                />

                {/* Media Uploader (for images, videos, files) */}
                {selectedContentType && (selectedContentType === 'image' || selectedContentType === 'video' || selectedContentType === 'file') && (
                    <div className="mt-6">
                        <MediaUploader
                            contentType={selectedContentType}
                            onUpload={handleMediaUpload}
                            onCancel={() => setSelectedContentType(null)}
                        />
                    </div>
                )}
            </div>
            {aiIntakeOpen && <AiDocIntakeDialog sectionTitle={node.title} onClose={() => setAiIntakeOpen(false)} />}
        </div>
    );
}

function ChildCard({
    child, childBaseUrl, parentOptions, projects = [], ancestorSlugs,
}: {
    child: DocNodeWithMeta;
    childBaseUrl: string;
    parentOptions: Array<{ _id: string | null; label: string; depth: number }>;
    projects?: Project[];
    ancestorSlugs: string[];
}) {
    const hasContent = child.content && child.content.trim().length > 0;
    const hasMediaContent = child.mediaUrl;
    const isFolder = child.childCount > 0 || (!hasContent && !hasMediaContent);
    const href = `${childBaseUrl}/${child.slug}`;
    const statusCfg = child.status ? STATUS_CONFIG[child.status] : null;
    const nodeType = child.nodeType ?? 'page';

    // Determine icon and color based on nodeType
    const getIcon = () => {
        if (nodeType === 'image') return <ImageIcon className="h-4 w-4" />;
        if (nodeType === 'video') return <VideoIcon className="h-4 w-4" />;
        if (nodeType === 'file') return <File className="h-4 w-4" />;
        if (isFolder) return <Folder className="h-4 w-4" />;
        if (nodeType === 'api') return <Code2 className="h-4 w-4" />;
        if (nodeType === 'component') return <Box className="h-4 w-4" />;
        return <FileText className="h-4 w-4" />;
    };

    const getIconColor = () => {
        if (nodeType === 'image') return '#14b8a6'; // teal
        if (nodeType === 'video') return '#f59e0b'; // orange
        if (nodeType === 'file') return '#6366f1'; // indigo
        if (isFolder) return 'var(--g-accent)';
        if (nodeType === 'api') return 'var(--g-on-surface-variant)';
        if (nodeType === 'component') return '#a78bfa';
        return '#10b981'; // green for regular pages
    };

    return (
        <div 
            className="group relative flex flex-col gap-2 rounded-lg border p-4 transition-colors"
            style={{
                background: 'var(--oil-lowest)',
                borderColor: 'var(--gb-1)',
                boxShadow: 'var(--g-shadow-1)'
            }}
        >
            <div className="absolute right-2 top-2 opacity-0 transition-opacity group-hover:opacity-100">
                <DocActions node={child} ancestorSlugs={ancestorSlugs} parentOptions={parentOptions} projects={projects} variant="compact" />
            </div>

            <Link href={href} prefetch={true} className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                    <span style={{ color: getIconColor() }}>
                        {getIcon()}
                    </span>
                    <div className="flex items-center gap-1.5">
                        {statusCfg && (
                            <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ background: statusCfg.bg, color: statusCfg.color }}>
                                {statusCfg.label}
                            </span>
                        )}
                        {child.draft && (
                            <span 
                                className="rounded px-1 py-0.5 text-[9px] font-semibold uppercase"
                                style={{ background: 'var(--oil-low)', color: 'var(--g-on-surface-variant)' }}
                            >
                                Draft
                            </span>
                        )}
                        {isFolder && child.childCount > 0 && (
                            <span 
                                className="rounded px-1.5 py-0.5 font-mono text-[10px]"
                                style={{ background: 'var(--oil-low)', color: 'var(--g-accent)' }}
                            >
                                {child.childCount}
                            </span>
                        )}
                    </div>
                </div>
                <div>
                    <h3 
                        className="text-sm font-semibold group-hover:underline"
                        style={{ color: 'var(--g-on-surface)' }}
                    >
                        {child.title}
                    </h3>
                    {child.summary && (
                        <p 
                            className="mt-1 line-clamp-2 text-xs leading-5"
                            style={{ color: 'var(--g-on-surface-variant)' }}
                        >
                            {child.summary}
                        </p>
                    )}
                </div>
            </Link>
        </div>
    );
}
