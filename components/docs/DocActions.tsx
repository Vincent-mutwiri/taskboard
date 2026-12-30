'use client';

import { useCallback, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
    Check,
    ClipboardCopy,
    Copy,
    Download,
    FolderInput,
    Link2,
    MoreHorizontal,
    Pencil,
    Trash2,
} from 'lucide-react';
import type { DocNodeWithMeta } from '@/lib/types/doc.types';
import type { Project } from '@/lib/types/project.types';
import { fetchWithCsrf } from '@/lib/utils/client-fetch';
import { useToast } from '@/components/providers/ToastProvider';
import { ConfirmDeleteDialog } from './ConfirmDeleteDialog';
import { DocDownloadDialog } from './DocDownloadDialog';
import { MoveDialog, type MoveTarget } from './MoveDialog';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type DocActionsVariant = 'full' | 'compact';

interface DocActionsProps {
    node: DocNodeWithMeta;
    /** Ancestor slugs — needed to navigate back after delete */
    ancestorSlugs: string[];
    parentOptions: Array<{ _id: string | null; label: string; depth: number }>;
    /** Projects available as move targets in the MoveDialog */
    projects?: Project[];
    variant: DocActionsVariant;
    /** Called when the Edit action is triggered (variant="full" only) */
    onEdit?: () => void;
}

// ---------------------------------------------------------------------------
// Clipboard helpers
// ---------------------------------------------------------------------------

async function copyToClipboard(text: string): Promise<void> {
    if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return;
    }
    // Fallback for older browsers / non-HTTPS
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    if (!ok) throw new Error('execCommand copy failed');
}

// ---------------------------------------------------------------------------
// Animated copy button — shared by "Copy content" and "Copy link"
// ---------------------------------------------------------------------------

function AnimatedCopyButton({
    onCopy,
    label,
    icon,
    compactLabel,
    variant,
}: {
    onCopy: () => Promise<void>;
    label: string;
    icon: React.ReactNode;
    compactLabel: string;
    variant: DocActionsVariant;
}) {
    const [state, setState] = useState<'idle' | 'copied'>('idle');
    const lockRef = useRef(false);

    const handleClick = async () => {
        if (lockRef.current) return;
        lockRef.current = true;
        try {
            await onCopy();
            setState('copied');
            setTimeout(() => {
                setState('idle');
                lockRef.current = false;
            }, 1500);
        } catch {
            lockRef.current = false;
        }
    };

    const isCopied = state === 'copied';

    if (variant === 'full') {
        return (
            <button
                type="button"
                onClick={handleClick}
                disabled={isCopied}
                title={isCopied ? 'Copied!' : label}
                className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors hover:opacity-80 disabled:opacity-75"
                style={{
                    background: 'var(--oil-low)',
                    borderColor: 'var(--gb-1)',
                    color: 'var(--g-on-surface)'
                }}
            >
                <span className={`transition-all duration-200 ${isCopied ? 'scale-110 opacity-100' : 'opacity-100'}`}>
                    {isCopied ? <Check className="h-3.5 w-3.5 text-green-500" /> : icon}
                </span>
                <span className={`transition-opacity duration-200 ${isCopied ? 'text-green-600 dark:text-green-400' : ''}`}>
                    {isCopied ? 'Copied' : label}
                </span>
            </button>
        );
    }

    return (
        <button
            type="button"
            onClick={handleClick}
            disabled={isCopied}
            title={isCopied ? 'Copied!' : compactLabel}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-800"
        >
            <span className="transition-all duration-200">
                {isCopied ? <Check className="h-3.5 w-3.5 text-green-500" /> : icon}
            </span>
            {isCopied ? 'Copied' : compactLabel}
        </button>
    );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function DocActions({ node, ancestorSlugs, parentOptions, projects = [], variant, onEdit }: DocActionsProps) {
    const [showDownloadDialog, setShowDownloadDialog] = useState(false);
    const [showDeleteDialog, setShowDeleteDialog] = useState(false);
    const [showMoveDialog, setShowMoveDialog] = useState(false);
    const [moveError, setMoveError] = useState<string | null>(null);
    const [isMoving, setIsMoving] = useState(false);
    const [compactMenuOpen, setCompactMenuOpen] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);
    const toast = useToast();
    const router = useRouter();

    // Check if this is a media file (image, video, file) vs a document/folder
    const isMediaFile = node.nodeType === 'image' || node.nodeType === 'video' || node.nodeType === 'file';
    const isFolder = node.nodeType === 'section' || node.childCount > 0;
    const isDocument = !isMediaFile && !isFolder;
    // PDF for written docs + uploaded text/files (content resolved server-side)
    const canDownloadPdf =
        isDocument ||
        node.nodeType === 'file' ||
        Boolean(node.content && node.content.trim().length > 0);

    // ------------------------------------------------------------------
    // Copy content
    // NOTE: uses raw content regardless of secret mask state.
    // The mask is a screen/screenshare guard; the person copying is
    // authenticated and needs the real values.
    // ------------------------------------------------------------------
    const handleCopyContent = useCallback(async () => {
        try {
            await copyToClipboard(node.content ?? '');
        } catch {
            toast('Failed to copy — clipboard not available', 'error');
            throw new Error('copy failed');
        }
    }, [node.content, toast]);

    // ------------------------------------------------------------------
    // Copy link
    // ------------------------------------------------------------------
    const handleCopyLink = useCallback(async () => {
        try {
            await copyToClipboard(window.location.href);
        } catch {
            toast('Failed to copy link', 'error');
            throw new Error('copy failed');
        }
    }, [toast]);

    // ------------------------------------------------------------------
    // Delete
    // ------------------------------------------------------------------
    const handleDeleteConfirm = useCallback(async () => {
        setShowDeleteDialog(false);
        const res = await fetchWithCsrf(`/api/docs/${node._id}`, { method: 'DELETE' });
        if (!res.ok) {
            const data = await res.json().catch(() => ({})) as { error?: { message?: string } };
            toast(data.error?.message ?? 'Failed to delete', 'error');
            return;
        }
        toast('Deleted', 'success');
        if (ancestorSlugs.length > 0) {
            router.push('/docs/' + ancestorSlugs.join('/'));
        } else {
            router.push('/docs');
        }
    }, [node._id, ancestorSlugs, toast, router]);

    // ------------------------------------------------------------------
    // Move — supports both doc-tree reparent and move to project space
    // ------------------------------------------------------------------
    const handleMoveConfirm = useCallback(async (target: MoveTarget) => {
        setMoveError(null);
        setIsMoving(true);
        try {
            // Standard doc-tree reparent
            const res = await fetchWithCsrf(`/api/docs/${node._id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ parentId: target.type === 'project' ? null : target.parentId }),
            });
            if (!res.ok) {
                const data = await res.json().catch(() => ({})) as { error?: { message?: string } };
                setMoveError(data.error?.message ?? 'Failed to move');
                return;
            }
            setShowMoveDialog(false);
            toast('Moved', 'success');
            router.refresh();
        } finally {
            setIsMoving(false);
        }
    }, [node._id, toast, router]);

    // ------------------------------------------------------------------
    // Duplicate
    // ------------------------------------------------------------------
    const handleDuplicate = useCallback(async () => {
        try {
            const res = await fetchWithCsrf('/api/docs', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    title: `${node.title} (copy)`,
                    parentId: node.parentId,
                    summary: node.summary,
                    content: node.content,
                }),
            });
            if (!res.ok) {
                const data = await res.json().catch(() => ({})) as { error?: { message?: string } };
                toast(data.error?.message ?? 'Failed to duplicate', 'error');
                return;
            }
            const data = await res.json() as { node?: DocNodeWithMeta };
            toast('Duplicated', 'success');
            // Navigate to the new copy
            if (data.node) {
                const newPath = [...ancestorSlugs.slice(0, -1), data.node.slug];
                router.push('/docs/' + newPath.join('/'));
            } else {
                router.refresh();
            }
        } catch {
            toast('Failed to duplicate', 'error');
        }
    }, [node, ancestorSlugs, toast, router]);

    // ------------------------------------------------------------------
    // Render helpers - Teal colors to align with Glass UI
    // ------------------------------------------------------------------

    const btnBase = variant === 'full'
        ? 'inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors'
        : 'flex w-full items-center gap-2 px-3 py-1.5 text-sm transition-colors';
    
    const btnStyles = variant === 'full'
        ? { 
            background: 'var(--oil-low)', 
            borderColor: 'var(--gb-1)', 
            color: 'var(--g-on-surface)' 
          }
        : {};
    
    const btnHoverClass = variant === 'full'
        ? 'hover:opacity-80'
        : 'hover:bg-gray-50 dark:hover:bg-gray-800';

    const destructiveBtn = variant === 'full'
        ? 'inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-1.5 text-sm font-medium text-red-600 hover:border-red-300 hover:bg-red-50 dark:border-red-800/60 dark:bg-gray-800 dark:text-red-400 dark:hover:bg-red-950/30'
        : 'flex w-full items-center gap-2 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30';

    // ------------------------------------------------------------------
    // Full variant — labeled button row
    // ------------------------------------------------------------------
    if (variant === 'full') {
        return (
            <>
                <div className="flex flex-wrap items-center gap-2">
                    {/* Edit - Only for documents */}
                    {isDocument && onEdit && (
                        <button 
                            type="button" 
                            onClick={onEdit} 
                            className={`${btnBase} ${btnHoverClass}`}
                            style={btnStyles}
                        >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                        </button>
                    )}

                    {/* Download PDF — documents + uploaded files */}
                    {canDownloadPdf && (
                        <button
                            type="button"
                            onClick={() => setShowDownloadDialog(true)}
                            title="Download PDF — as written or in plain language"
                            className={`${btnBase} ${btnHoverClass}`}
                            style={btnStyles}
                        >
                            <Download className="h-3.5 w-3.5" />
                            Download PDF
                        </button>
                    )}

                    {/* Copy content - Only for documents */}
                    {isDocument && (
                        <AnimatedCopyButton
                            onCopy={handleCopyContent}
                            label="Copy content"
                            icon={<Copy className="h-3.5 w-3.5" />}
                            compactLabel="Copy content"
                            variant="full"
                        />
                    )}

                    {/* Copy link - Available for all */}
                    <AnimatedCopyButton
                        onCopy={handleCopyLink}
                        label="Copy link"
                        icon={<Link2 className="h-3.5 w-3.5" />}
                        compactLabel="Copy link"
                        variant="full"
                    />

                    {/* Move - Available for all */}
                    <button 
                        type="button" 
                        onClick={() => setShowMoveDialog(true)} 
                        className={`${btnBase} ${btnHoverClass}`}
                        style={btnStyles}
                    >
                        <FolderInput className="h-3.5 w-3.5" />
                        Move
                    </button>

                    {/* Duplicate - Only for documents */}
                    {isDocument && (
                        <button 
                            type="button" 
                            onClick={handleDuplicate} 
                            className={`${btnBase} ${btnHoverClass}`}
                            style={btnStyles}
                        >
                            <ClipboardCopy className="h-3.5 w-3.5" />
                            Duplicate
                        </button>
                    )}

                    {/* Delete - Available for all */}
                    <button
                        type="button"
                        onClick={() => setShowDeleteDialog(true)}
                        className={destructiveBtn}
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                    </button>
                </div>

                {showDeleteDialog && (
                    <ConfirmDeleteDialog
                        docTitle={node.title}
                        childCount={node.childCount}
                        onConfirm={handleDeleteConfirm}
                        onCancel={() => setShowDeleteDialog(false)}
                    />
                )}

                {showMoveDialog && (
                    <MoveDialog
                        movingNodeId={node._id}
                        currentParentId={node.parentId}
                        currentProjectId={undefined}
                        parentOptions={parentOptions}
                        projects={projects}
                        onConfirm={handleMoveConfirm}
                        onCancel={() => { setShowMoveDialog(false); setMoveError(null); }}
                        isSaving={isMoving}
                        errorMessage={moveError}
                    />
                )}

                {showDownloadDialog && (
                    <DocDownloadDialog docId={node._id} docTitle={node.title} onClose={() => setShowDownloadDialog(false)} />
                )}
            </>
        );
    }

    // ------------------------------------------------------------------
    // Compact variant — icon overflow menu
    // ------------------------------------------------------------------
    return (
        <>
            <div ref={menuRef} className="relative">
                <button
                    type="button"
                    onClick={() => setCompactMenuOpen(o => !o)}
                    className="flex h-7 w-7 items-center justify-center rounded text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-700 dark:hover:text-gray-200"
                    aria-label="More actions"
                    aria-expanded={compactMenuOpen}
                >
                    <MoreHorizontal className="h-4 w-4" />
                </button>

                {compactMenuOpen && (
                    <>
                        {/* Dismiss overlay */}
                        <div
                            className="fixed inset-0 z-30"
                            onClick={() => setCompactMenuOpen(false)}
                        />
                        <div className="absolute right-0 z-40 mt-1 w-44 overflow-hidden rounded-lg border border-gray-200 bg-white py-1 shadow-lg dark:border-gray-700 dark:bg-gray-900">
                            {/* Edit - Only for documents */}
                            {isDocument && onEdit && (
                                <button
                                    type="button"
                                    onClick={() => { setCompactMenuOpen(false); onEdit(); }}
                                    className={`${btnBase} ${btnHoverClass}`}
                                >
                                    <Pencil className="h-3.5 w-3.5" /> Edit
                                </button>
                            )}

                            {/* Download PDF — documents + uploaded files */}
                            {canDownloadPdf && (
                                <button
                                    type="button"
                                    onClick={() => { setCompactMenuOpen(false); setShowDownloadDialog(true); }}
                                    className={`${btnBase} ${btnHoverClass}`}
                                >
                                    <Download className="h-3.5 w-3.5" /> Download PDF
                                </button>
                            )}

                            {/* Copy content - Only for documents */}
                            {isDocument && (
                                <AnimatedCopyButton
                                    onCopy={async () => { setCompactMenuOpen(false); await handleCopyContent(); }}
                                    label="Copy content"
                                    icon={<Copy className="h-3.5 w-3.5" />}
                                    compactLabel="Copy content"
                                    variant="compact"
                                />
                            )}

                            {/* Copy link - Available for all */}
                            <AnimatedCopyButton
                                onCopy={async () => { setCompactMenuOpen(false); await handleCopyLink(); }}
                                label="Copy link"
                                icon={<Link2 className="h-3.5 w-3.5" />}
                                compactLabel="Copy link"
                                variant="compact"
                            />

                            {/* Move - Available for all */}
                            <button
                                type="button"
                                onClick={() => { setCompactMenuOpen(false); setShowMoveDialog(true); }}
                                className={`${btnBase} ${btnHoverClass}`}
                            >
                                <FolderInput className="h-3.5 w-3.5" /> Move
                            </button>

                            {/* Duplicate - Only for documents */}
                            {isDocument && (
                                <button
                                    type="button"
                                    onClick={() => { setCompactMenuOpen(false); void handleDuplicate(); }}
                                    className={`${btnBase} ${btnHoverClass}`}
                                >
                                    <ClipboardCopy className="h-3.5 w-3.5" /> Duplicate
                                </button>
                            )}

                            <div className="my-1 border-t border-gray-100 dark:border-gray-800" />

                            {/* Delete - Available for all */}
                            <button
                                type="button"
                                onClick={() => { setCompactMenuOpen(false); setShowDeleteDialog(true); }}
                                className={destructiveBtn}
                            >
                                <Trash2 className="h-3.5 w-3.5" /> Delete
                            </button>
                        </div>
                    </>
                )}
            </div>

            {showDeleteDialog && (
                <ConfirmDeleteDialog
                    docTitle={node.title}
                    childCount={node.childCount}
                    onConfirm={handleDeleteConfirm}
                    onCancel={() => setShowDeleteDialog(false)}
                />
            )}

            {showMoveDialog && (
                <MoveDialog
                    movingNodeId={node._id}
                    currentParentId={node.parentId}
                    currentProjectId={undefined}
                    parentOptions={parentOptions}
                    projects={projects}
                    onConfirm={handleMoveConfirm}
                    onCancel={() => { setShowMoveDialog(false); setMoveError(null); }}
                    isSaving={isMoving}
                    errorMessage={moveError}
                />
            )}

            {showDownloadDialog && (
                <DocDownloadDialog docId={node._id} docTitle={node.title} onClose={() => setShowDownloadDialog(false)} />
            )}
        </>
    );
}
