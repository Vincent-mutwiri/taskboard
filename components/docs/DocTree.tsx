'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronRight, File, Folder, FolderOpen, Hash, Code2, Box, FileText, Plus, Edit2, Trash2, Check, X, Image, Video } from 'lucide-react';
import type { DocNodeType, DocNodeWithMeta } from '@/lib/types/doc.types';
import { fetchWithCsrf } from '@/lib/utils/client-fetch';
import { useToast } from '@/components/providers/ToastProvider';
import { ConfirmDeleteDialog } from './ConfirmDeleteDialog';

interface DocTreeProps {
    /** All nodes in the current tree — will be filtered by parentId client-side */
    nodes: DocNodeWithMeta[];
    /** The _id of the currently-active node (for highlight) */
    activeId: string;
    /** Base slug path up to and including this tree's root (e.g. ["platform-apis"]) */
    basePath: string[];
    /** Depth level (root = 0) — used for indentation */
    depth?: number;
    /** _id of the root space node — tree is rendered relative to this */
    parentId: string | null;
    /** Pre-expanded node IDs (ancestor chain of active node) */
    expandedIds: Set<string>;
}

export function DocTree({
    nodes,
    activeId,
    basePath,
    depth = 0,
    parentId,
    expandedIds,
}: DocTreeProps) {
    const children = nodes
        .filter(n => n.parentId === parentId)
        .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));

    if (children.length === 0) return null;

    return (
        <ul className="space-y-0.5">
            {children.map(node => (
                <DocTreeNode
                    key={node._id}
                    node={node}
                    nodes={nodes}
                    activeId={activeId}
                    basePath={basePath}
                    depth={depth}
                    expandedIds={expandedIds}
                />
            ))}
        </ul>
    );
}

function DocTreeNode({
    node,
    nodes,
    activeId,
    basePath,
    depth,
    expandedIds,
}: {
    node: DocNodeWithMeta;
    nodes: DocNodeWithMeta[];
    activeId: string;
    basePath: string[];
    depth: number;
    expandedIds: Set<string>;
}) {
    const hasChildren = node.childCount > 0;
    const isActive = node._id === activeId;
    const [open, setOpen] = useState(expandedIds.has(node._id) || isActive);
    const [isRenaming, setIsRenaming] = useState(false);
    const [newTitle, setNewTitle] = useState(node.title);
    const [showActions, setShowActions] = useState(false);
    const [showContextMenu, setShowContextMenu] = useState(false);
    const [contextMenuPos, setContextMenuPos] = useState({ x: 0, y: 0 });
    const [isCreatingChild, setIsCreatingChild] = useState(false);
    const [newChildTitle, setNewChildTitle] = useState('');
    const [newChildType, setNewChildType] = useState<'folder' | 'file'>('file');
    const [isSavingChild, setIsSavingChild] = useState(false);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const newChildInputRef = useRef<HTMLInputElement>(null);
    const nodeRef = useRef<HTMLDivElement>(null);
    const toast = useToast();
    const router = useRouter();

    // Build href: basePath is the URL prefix up to (but not including) this node.
    const href = ('/' + [...basePath, node.slug].join('/')).replace(/\/{2,}/g, '/');
    const indent = depth * 12;

    // Choose icon based on nodeType
    function NodeIcon() {
        const nodeType = node.nodeType ?? 'section';
        
        // Check for media types first
        if (nodeType === 'image') {
            return <Image className="h-3.5 w-3.5" />;
        }
        if (nodeType === 'video') {
            return <Video className="h-3.5 w-3.5" />;
        }
        if (nodeType === 'file') {
            return <File className="h-3.5 w-3.5" />;
        }
        
        // Root level or specific doc types
        if (depth === 0) {
            if (nodeType === 'api') return <Code2 className="h-3.5 w-3.5" />;
            if (nodeType === 'component') return <Box className="h-3.5 w-3.5" />;
            if (nodeType === 'page') return <FileText className="h-3.5 w-3.5" />;
            return <Hash className="h-3.5 w-3.5" />;
        }
        
        // For non-root nodes: determine if folder or file based on children/content
        const hasContent = node.content && node.content.trim().length > 0;
        const hasMediaContent = node.mediaUrl;
        const isFolder = hasChildren || (!hasContent && !hasMediaContent);
        
        if (isFolder) {
            return open ? <FolderOpen className="h-3.5 w-3.5" /> : <Folder className="h-3.5 w-3.5" />;
        }
        
        // Regular document file
        if (nodeType === 'page') return <FileText className="h-3.5 w-3.5" />;
        if (nodeType === 'api') return <Code2 className="h-3.5 w-3.5" />;
        if (nodeType === 'component') return <Box className="h-3.5 w-3.5" />;
        
        return <FileText className="h-3.5 w-3.5" />;
    }

    // Color for icon based on nodeType
    const iconColor = () => {
        const nodeType = node.nodeType ?? 'section';
        
        // Media types get specific colors
        if (nodeType === 'image') return '#14b8a6'; // teal
        if (nodeType === 'video') return '#f59e0b'; // orange
        if (nodeType === 'file') return '#6366f1'; // indigo
        
        // Root level or specific types
        if (depth === 0) {
            if (nodeType === 'api') return 'var(--g-on-surface-variant)';
            if (nodeType === 'component') return '#a78bfa';
            if (nodeType === 'page') return '#10b981';
            return 'var(--g-accent)';
        }
        
        // For non-root: folders get teal, documents get green
        const hasContent = node.content && node.content.trim().length > 0;
        const hasMediaContent = node.mediaUrl;
        const isFolder = hasChildren || (!hasContent && !hasMediaContent);
        
        if (isFolder) return 'var(--g-accent)';
        
        // Document colors by type
        if (nodeType === 'api') return 'var(--g-on-surface-variant)';
        if (nodeType === 'component') return '#a78bfa';
        
        return '#10b981'; // green for regular pages
    };

    useEffect(() => {
        if (isRenaming && inputRef.current) {
            inputRef.current.focus();
            inputRef.current.select();
        }
    }, [isRenaming]);

    useEffect(() => {
        if (isCreatingChild && newChildInputRef.current) {
            newChildInputRef.current.focus();
        }
    }, [isCreatingChild]);

    const handleRename = async () => {
        if (!newTitle.trim() || newTitle === node.title) {
            setIsRenaming(false);
            setNewTitle(node.title);
            return;
        }

        try {
            const res = await fetchWithCsrf(`/api/docs/${node._id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title: newTitle.trim() }),
            });
            if (!res.ok) throw new Error('Failed to rename');
            toast('Renamed successfully', 'success');
            setIsRenaming(false);
            router.refresh();
        } catch (err) {
            toast(err instanceof Error ? err.message : 'Failed to rename', 'error');
            setNewTitle(node.title);
            setIsRenaming(false);
        }
    };

    const handleCreateChild = async () => {
        if (!newChildTitle.trim()) {
            setIsCreatingChild(false);
            setNewChildTitle('');
            setNewChildType('file');
            return;
        }

        setIsSavingChild(true);
        try {
            // CRITICAL: Copy projectId from parent node if it exists - REMOVED (no longer needed)
            const payload: any = {
                title: newChildTitle.trim(),
                parentId: node._id,
                nodeType: newChildType === 'folder' ? 'section' : 'page',
                status: 'stable',
                draft: false,
                summary: newChildType === 'folder' ? `${newChildTitle.trim()} documentation` : '',
                content: newChildType === 'file' ? '' : '',
            };

            const res = await fetchWithCsrf('/api/docs', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            
            if (!res.ok) {
                const data = await res.json().catch(() => ({})) as { error?: { message?: string } };
                throw new Error(data.error?.message ?? 'Failed to create');
            }
            
            const responseData = await res.json() as { node?: DocNodeWithMeta };
            const newNode = responseData.node;
            
            if (!newNode) {
                throw new Error('No node returned from server');
            }
            
            toast(`${newChildType === 'folder' ? 'Folder' : 'File'} created`, 'success');
            setIsCreatingChild(false);
            setNewChildTitle('');
            setNewChildType('file');
            setIsSavingChild(false);
            setOpen(true);
            
            // Use router.refresh() instead of full reload - faster
            router.refresh();
        } catch (err) {
            toast(err instanceof Error ? err.message : 'Failed to create', 'error');
            setIsSavingChild(false);
        }
    };

    const handleCancelCreate = () => {
        setIsCreatingChild(false);
        setNewChildTitle('');
        setNewChildType('file');
        setIsSavingChild(false);
    };

    const handleNewChildClick = () => {
        // At project root (depth 0), force folder creation
        if (depth === 0) {
            setNewChildType('folder');
        } else if (depth >= 2) {
            // Sub-folders (depth 2+) can only create files
            setNewChildType('file');
        } else {
            // First-level folders (depth 1) default to file
            setNewChildType('file');
        }
        setIsCreatingChild(true);
        setOpen(true); // Expand to show the new input
    };

    const handleDelete = async () => {
        if (hasChildren) {
            const itemType = depth === 0 ? 'folders' : 'items';
            toast(`Cannot delete — remove its ${node.childCount} ${itemType} first`, 'error');
            return;
        }

        setShowDeleteConfirm(true);
    };

    const confirmDelete = async () => {
        try {
            const res = await fetchWithCsrf(`/api/docs/${node._id}`, { method: 'DELETE' });
            if (!res.ok) throw new Error('Failed to delete');
            toast('Deleted successfully', 'success');
            setShowDeleteConfirm(false);
            router.refresh();
        } catch (err) {
            toast(err instanceof Error ? err.message : 'Failed to delete', 'error');
            setShowDeleteConfirm(false);
        }
    };

    const handleContextMenu = (e: React.MouseEvent) => {
        e.preventDefault();
        const menuWidth = 200;
        const menuHeight = 220;
        const x = Math.min(e.clientX, window.innerWidth - menuWidth - 8);
        const y = Math.min(e.clientY, window.innerHeight - menuHeight - 8);
        setContextMenuPos({ x: Math.max(8, x), y: Math.max(8, y) });
        setShowContextMenu(true);
    };

    useEffect(() => {
        const handleClickOutside = () => setShowContextMenu(false);
        if (showContextMenu) {
            document.addEventListener('click', handleClickOutside);
            return () => document.removeEventListener('click', handleClickOutside);
        }
    }, [showContextMenu]);

    return (
        <li>
            <div
                ref={nodeRef}
                onContextMenu={handleContextMenu}
                onMouseEnter={() => setShowActions(true)}
                onMouseLeave={() => setShowActions(false)}
                className={`group relative flex items-center gap-1 rounded pr-2 text-sm transition-colors ${
                    isActive
                        ? ''
                        : ''
                }`}
                style={{
                    paddingLeft: `${4 + indent}px`,
                    background: isActive ? 'var(--oil-low)' : 'transparent',
                    color: isActive ? 'var(--g-accent)' : 'var(--g-on-surface)'
                }}
            >
                {/* Expand/collapse toggle */}
                {hasChildren ? (
                    <button
                        type="button"
                        onClick={() => setOpen(o => !o)}
                        className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded hover:opacity-70"
                        style={{ color: 'var(--g-on-surface-variant)' }}
                        aria-label={open ? 'Collapse' : 'Expand'}
                    >
                        <ChevronRight
                            className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-90' : ''}`}
                        />
                    </button>
                ) : (
                    <span className="h-5 w-5 flex-shrink-0" />
                )}

                {/* Icon */}
                <span className="flex-shrink-0" style={{ color: iconColor() }}>
                    <NodeIcon />
                </span>

                {/* Title (editable or link) */}
                {isRenaming ? (
                    <input
                        ref={inputRef}
                        type="text"
                        value={newTitle}
                        onChange={(e) => setNewTitle(e.target.value)}
                        onBlur={handleRename}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') handleRename();
                            if (e.key === 'Escape') {
                                setIsRenaming(false);
                                setNewTitle(node.title);
                            }
                        }}
                        className="flex-1 rounded border px-1 py-0.5 text-sm focus:outline-none focus:ring-1"
                        style={{
                            background: 'var(--oil-base)',
                            borderColor: 'var(--g-accent)',
                            color: 'var(--g-on-surface)'
                        }}
                    />
                ) : (
                    <Link
                        href={href}
                        prefetch={true}
                        className={`flex-1 truncate py-1.5 ${depth === 0 ? 'text-xs font-semibold uppercase tracking-wide' : 'font-medium'}`}
                    >
                        {node.title}
                    </Link>
                )}

                {/* Draft badge */}
                {node.draft && !isRenaming && (
                    <span 
                        className="flex-shrink-0 rounded px-1 text-[9px] font-semibold uppercase"
                        style={{ background: 'var(--oil-mid)', color: 'var(--g-on-surface-variant)' }}
                    >
                        Draft
                    </span>
                )}

                {/* Actions (hover or active) */}
                {!isRenaming && (showActions || isActive) && (
                    <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                        {/* Add button - only show for containers (folders/sections), NOT for media files or documents */}
                        {(() => {
                            const nodeType = node.nodeType ?? 'section';
                            const isMediaFile = nodeType === 'image' || nodeType === 'video' || nodeType === 'file';
                            const hasContent = node.content && node.content.trim().length > 0;
                            const hasMediaContent = node.mediaUrl;
                            // Show add button only for folders (hasChildren) or empty sections (no content AND no media)
                            const canAddChildren = hasChildren || (!hasContent && !hasMediaContent && !isMediaFile);
                            
                            return canAddChildren && (
                                <button
                                    type="button"
                                    onClick={handleNewChildClick}
                                    className="flex h-5 w-5 items-center justify-center rounded hover:opacity-70"
                                    style={{ color: 'var(--g-on-surface-variant)' }}
                                    title={depth === 0 ? "Add folder" : depth >= 2 ? "Add file" : "Add file/sub-folder"}
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                </button>
                            );
                        })()}
                        <button
                            type="button"
                            onClick={() => setIsRenaming(true)}
                            className="flex h-5 w-5 items-center justify-center rounded hover:opacity-70"
                            style={{ color: 'var(--g-on-surface-variant)' }}
                            title="Rename"
                        >
                            <Edit2 className="h-3 w-3" />
                        </button>
                        {/* Hide delete for root (depth 0) */}
                        {depth > 0 && (
                            <button
                                type="button"
                                onClick={handleDelete}
                                className="flex h-5 w-5 items-center justify-center rounded hover:opacity-70"
                                style={{ color: '#ef4444' }}
                                title="Delete"
                            >
                                <Trash2 className="h-3 w-3" />
                            </button>
                        )}
                    </div>
                )}

                {/* Child count badge */}
                {hasChildren && !isRenaming && (
                    <span 
                        className="ml-1 flex-shrink-0 rounded px-1 font-mono text-[10px]"
                        style={{ background: 'var(--oil-mid)', color: 'var(--g-on-surface-variant)' }}
                    >
                        {node.childCount}
                    </span>
                )}
            </div>

            {/* Context menu */}
            {showContextMenu && (
                <div
                    className="fixed z-50 min-w-[180px] rounded-md border py-1 shadow-lg"
                    style={{ 
                        left: `${contextMenuPos.x}px`, 
                        top: `${contextMenuPos.y}px`,
                        background: 'var(--oil-lowest)',
                        borderColor: 'var(--gb-1)',
                        boxShadow: 'var(--g-shadow-2)'
                    }}
                >
                    {/* Show "Add" only for containers (folders/sections), NOT for media files or documents */}
                    {(() => {
                        const nodeType = node.nodeType ?? 'section';
                        const isMediaFile = nodeType === 'image' || nodeType === 'video' || nodeType === 'file';
                        const hasContent = node.content && node.content.trim().length > 0;
                        const hasMediaContent = node.mediaUrl;
                        const canAddChildren = hasChildren || (!hasContent && !hasMediaContent && !isMediaFile);
                        
                        return canAddChildren && (
                            <button
                                type="button"
                                onClick={() => {
                                    handleNewChildClick();
                                    setShowContextMenu(false);
                                }}
                                className="flex w-full items-center gap-2 px-3 py-1.5 text-sm hover:opacity-70"
                                style={{ color: 'var(--g-on-surface)' }}
                            >
                                <Plus className="h-3.5 w-3.5" />
                                {depth === 0 ? 'Add Folder' : depth >= 2 ? 'Add File' : 'Add File/Sub-folder'}
                            </button>
                        );
                    })()}
                    <button
                        type="button"
                        onClick={() => {
                            setIsRenaming(true);
                            setShowContextMenu(false);
                        }}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-sm hover:opacity-70"
                        style={{ color: 'var(--g-on-surface)' }}
                    >
                        <Edit2 className="h-3.5 w-3.5" />
                        Rename
                    </button>
                    {/* Hide delete for root (depth 0) */}
                    {depth > 0 && (
                        <button
                            type="button"
                            onClick={() => {
                                handleDelete();
                                setShowContextMenu(false);
                            }}
                            className="flex w-full items-center gap-2 px-3 py-1.5 text-sm hover:opacity-70"
                            style={{ color: '#ef4444' }}
                        >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                        </button>
                    )}
                </div>
            )}

            {showDeleteConfirm && (
                <ConfirmDeleteDialog
                    docTitle={node.title}
                    childCount={node.childCount}
                    onConfirm={() => void confirmDelete()}
                    onCancel={() => setShowDeleteConfirm(false)}
                />
            )}

            {/* Recursive subtree - wrapped in UL to avoid nested LI */}
            {(hasChildren || isCreatingChild) && open && (
                <ul className="space-y-0.5">
                    {/* New child input (appears inline when creating) */}
                    {isCreatingChild && (
                        <li>
                            <div
                                className="flex flex-col gap-1 rounded p-1 text-sm"
                                style={{ 
                                    paddingLeft: `${4 + (depth + 1) * 12}px`,
                                    background: 'var(--oil-low)'
                                }}
                            >
                                {/* Type selector (folder/file) - depth-based logic */}
                                {!newChildTitle.trim() && (
                                    <div className="flex items-center gap-2 px-1">
                                        {depth === 0 ? (
                                            // Project root: only folders
                                            <div 
                                                className="flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-white"
                                                style={{ background: 'var(--g-accent)' }}
                                            >
                                                <Folder className="h-3 w-3" />
                                                Creating Folder
                                            </div>
                                        ) : depth >= 2 ? (
                                            // Sub-folders (depth 2+): only files
                                            <div 
                                                className="flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-white"
                                                style={{ background: 'var(--g-accent)' }}
                                            >
                                                <File className="h-3 w-3" />
                                                Creating File
                                            </div>
                                        ) : (
                                            // First-level folders (depth 1): can create files or sub-folders
                                            <>
                                                <button
                                                    type="button"
                                                    onClick={() => setNewChildType('file')}
                                                    className={`flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition-colors ${
                                                        newChildType === 'file' ? 'text-white' : ''
                                                    }`}
                                                    style={newChildType === 'file' ? { background: 'var(--g-accent)' } : { background: 'var(--oil-mid)', color: 'var(--g-on-surface-variant)' }}
                                                >
                                                    <File className="h-3 w-3" />
                                                    File
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setNewChildType('folder')}
                                                    className={`flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition-colors ${
                                                        newChildType === 'folder' ? 'text-white' : ''
                                                    }`}
                                                    style={newChildType === 'folder' ? { background: 'var(--g-accent)' } : { background: 'var(--oil-mid)', color: 'var(--g-on-surface-variant)' }}
                                                >
                                                    <Folder className="h-3 w-3" />
                                                    Sub-folder
                                                </button>
                                            </>
                                        )}
                                    </div>
                                )}
                                
                                {/* Input field */}
                                <div className="flex items-center gap-1">
                                    <span className="h-5 w-5 flex-shrink-0" />
                                    <span className="flex-shrink-0" style={{ color: newChildType === 'folder' ? 'var(--g-accent)' : '#10b981' }}>
                                        {newChildType === 'folder' ? (
                                            <Folder className="h-3.5 w-3.5" />
                                        ) : (
                                            <File className="h-3.5 w-3.5" />
                                        )}
                                    </span>
                                    <input
                                        ref={newChildInputRef}
                                        type="text"
                                        value={newChildTitle}
                                        onChange={(e) => setNewChildTitle(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter' && !isSavingChild) handleCreateChild();
                                            if (e.key === 'Escape') handleCancelCreate();
                                        }}
                                        placeholder={
                                            depth === 0 
                                                ? 'Folder name' 
                                                : depth >= 2 
                                                    ? 'File name' 
                                                    : (newChildType === 'folder' ? 'Sub-folder name' : 'File name')
                                        }
                                        disabled={isSavingChild}
                                        className="min-w-0 flex-1 rounded border px-1 py-0.5 text-sm focus:outline-none focus:ring-1 disabled:opacity-50"
                                        style={{
                                            background: 'var(--oil-base)',
                                            borderColor: 'var(--g-accent)',
                                            color: 'var(--g-on-surface)'
                                        }}
                                    />
                                    {/* Save/Cancel buttons - show when typing */}
                                    {newChildTitle.trim() && (
                                        <div className="flex flex-shrink-0 items-center gap-0.5">
                                            <button
                                                type="button"
                                                onClick={handleCreateChild}
                                                disabled={isSavingChild}
                                                className="flex h-5 w-5 items-center justify-center rounded text-white disabled:opacity-50"
                                                style={{ background: '#10b981' }}
                                                title="Save (Enter)"
                                            >
                                                <Check className="h-3 w-3" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={handleCancelCreate}
                                                disabled={isSavingChild}
                                                className="flex h-5 w-5 items-center justify-center rounded text-white disabled:opacity-50"
                                                style={{ background: '#ef4444' }}
                                                title="Cancel (Esc)"
                                            >
                                                <X className="h-3 w-3" />
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </li>
                    )}
                    
                    {/* Existing children */}
                    {hasChildren && (
                        <DocTree
                            nodes={nodes}
                            activeId={activeId}
                            basePath={[...basePath, node.slug]}
                            depth={depth + 1}
                            parentId={node._id}
                            expandedIds={expandedIds}
                        />
                    )}
                </ul>
            )}
        </li>
    );
}
