'use client';

import { Item, ItemStatus } from '@/lib/types/item.types';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { ArrowRightLeft } from 'lucide-react';
import { fetchWithCsrf } from '@/lib/utils/client-fetch';
import { useToast } from '@/components/providers/ToastProvider';
import { ItemForm } from '@/components/items/ItemForm';
import { MoveTaskModal } from '@/components/items/MoveTaskModal';
import { notifyGamificationChanged } from '@/lib/utils/gamification-client';
import { CommentSection } from '@/components/comments/CommentSection';

interface ItemDetailModalProps {
    item: Item;
    projectName?: string; // For backwards compatibility
    currentUserId?: string; // For backwards compatibility
    projects?: Record<string, string>;
    users?: Record<string, { name: string; avatarUrl?: string; suspended?: boolean }>;
    onClose: () => void;
    onUpdate?: (item: Item) => void;
    onDelete?: () => void;
}

export function ItemDetailModal({ item, projectName, currentUserId, projects = {}, users = {}, onClose, onUpdate, onDelete }: ItemDetailModalProps) {
    const router = useRouter();
    const toast = useToast();
    const [localItem, setLocalItem] = useState(item);
    const [isDeleting, setIsDeleting] = useState(false);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [currentStatus, setCurrentStatus] = useState<ItemStatus>(item.status);
    const [isChangingStatus, setIsChangingStatus] = useState(false);
    const [editing, setEditing] = useState(false);
    const [showMoveModal, setShowMoveModal] = useState(false);
    const displayProjectName = projectName || projects[localItem.projectId] || 'Unknown';

    useEffect(() => {
        setLocalItem(item);
        setCurrentStatus(item.status);
    }, [item]);

    const statusColors: Record<ItemStatus, { bg: string; text: string; border: string }> = {
        backlog: { bg: 'rgba(107,114,128,0.14)', text: 'var(--g-todo)', border: 'var(--g-todo)' },
        todo: { bg: 'rgba(107,114,128,0.14)', text: 'var(--g-todo)', border: 'var(--g-todo)' },
        in_progress: { bg: 'var(--g-accent-dim)', text: 'var(--g-accent)', border: 'var(--g-accent)' },
        blocked: { bg: 'rgba(226,87,76,0.1)', text: 'var(--g-error)', border: 'var(--g-error)' },
        done: { bg: 'rgba(79,163,126,0.14)', text: 'var(--g-done)', border: 'var(--g-done)' },
    };

    const statusOptions: { value: ItemStatus; label: string }[] = [
        { value: 'backlog', label: 'Backlog' },
        { value: 'todo', label: 'To Do' },
        { value: 'in_progress', label: 'In Progress' },
        { value: 'blocked', label: 'Blocked' },
        { value: 'done', label: 'Done' },
    ];

    const priorityColors: Record<string, string> = {
        low: 'var(--g-on-surface-variant)',
        medium: 'var(--g-on-surface)',
        high: '#FFA726',
        critical: 'var(--g-error)',
    };

    const typeLabels = {
        task: 'Task',
        bug: 'Bug',
    };

    const formatDate = (date?: Date) => {
        if (!date) {
            return 'Not set';
        }
        const d = new Date(date);
        return d.toLocaleDateString('en-US', {
            month: 'long',
            day: 'numeric',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    const handleDelete = async () => {
        setIsDeleting(true);
        try {
            const response = await fetchWithCsrf(`/api/items/${localItem._id}`, {
                method: 'DELETE',
            });

            if (!response.ok) {
                throw new Error('Failed to delete item');
            }

            toast('Item deleted', 'success');
            onClose();
            onDelete?.();
            router.refresh();
        } catch (error) {
            console.error('Error deleting item:', error);
            toast('Failed to delete item', 'error');
        } finally {
            setIsDeleting(false);
        }
    };

    const handleStatusChange = async (newStatus: ItemStatus) => {
        if (newStatus === currentStatus) {
            return;
        }

        setIsChangingStatus(true);
        try {
            const response = await fetchWithCsrf(`/api/items/${localItem._id}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ status: newStatus }),
            });

            if (!response.ok) {
                throw new Error('Failed to update status');
            }

            const data = (await response.json()) as { item: Item };
            setCurrentStatus(newStatus);
            setLocalItem(data.item);
            toast('Status updated', 'success');
            if (newStatus === 'done') notifyGamificationChanged();
            onUpdate?.(data.item);
            router.refresh();
        } catch (error) {
            console.error('Error updating status:', error);
            toast('Failed to update status', 'error');
        } finally {
            setIsChangingStatus(false);
        }
    };

    return (
        <div 
            className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4"
            style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
            onClick={onClose}
        >
            <div 
                className="flex w-full max-w-3xl flex-col overflow-hidden rounded-xl shadow-2xl"
                style={{
                    maxHeight: '90vh',
                    background: 'var(--oil-mid)',
                    border: '1px solid var(--oil-highest)',
                }}
                onClick={(e) => e.stopPropagation()}
            >
                {editing ? (
                    <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
                        <div className="mb-4 flex items-center justify-between">
                            <h2 className="text-lg font-semibold" style={{ color: 'var(--g-on-surface)' }}>Edit work item</h2>
                            <button
                                type="button"
                                onClick={() => setEditing(false)}
                                className="text-sm transition-colors"
                                style={{ color: 'var(--g-on-surface-variant)' }}
                            >
                                Cancel
                            </button>
                        </div>
                        <ItemForm
                            type={localItem.type}
                            projectId={localItem.projectId}
                            initialData={localItem}
                            onSuccess={updated => {
                                setLocalItem(updated);
                                setCurrentStatus(updated.status);
                                setEditing(false);
                                onUpdate?.(updated);
                                router.refresh();
                            }}
                            onCancel={() => setEditing(false)}
                        />
                    </div>
                ) : (
                    <>
                        {/* Header */}
                        <div 
                            className="flex shrink-0 items-center justify-between px-4 py-3 sm:px-6 sm:py-4"
                            style={{ borderBottom: '1px solid var(--oil-highest)' }}
                        >
                            <div className="flex items-center gap-3">
                                <div className="relative">
                                    <select
                                        value={currentStatus}
                                        onChange={e => handleStatusChange(e.target.value as ItemStatus)}
                                        disabled={isChangingStatus}
                                        className="appearance-none rounded-md px-3 py-1.5 pr-8 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 focus:outline-none focus:ring-2"
                                        style={{
                                            background: statusColors[currentStatus].bg,
                                            color: statusColors[currentStatus].text,
                                            border: `1px solid ${statusColors[currentStatus].border}`,
                                            fontFamily: "var(--font-inter)",
                                        }}
                                    >
                                        {statusOptions.map(option => (
                                            <option 
                                                key={option.value} 
                                                value={option.value}
                                                style={{
                                                    background: 'var(--oil-mid)',
                                                    color: 'var(--g-on-surface)',
                                                }}
                                            >
                                                {option.label}
                                            </option>
                                        ))}
                                    </select>
                                    <svg 
                                        className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none"
                                        width="12" 
                                        height="12" 
                                        viewBox="0 0 12 12" 
                                        fill="none"
                                        style={{ color: statusColors[currentStatus].text }}
                                    >
                                        <path 
                                            d="M3 4.5L6 7.5L9 4.5" 
                                            stroke="currentColor" 
                                            strokeWidth="1.5" 
                                            strokeLinecap="round" 
                                            strokeLinejoin="round"
                                        />
                                    </svg>
                                </div>
                                <span className="text-sm" style={{ color: 'var(--g-on-surface-variant)' }}>
                                    {typeLabels[localItem.type]}
                                </span>
                                {isChangingStatus && (
                                    <svg
                                        className="h-4 w-4 animate-spin"
                                        style={{ color: 'var(--g-accent)' }}
                                        fill="none"
                                        viewBox="0 0 24 24"
                                    >
                                        <circle
                                            className="opacity-25"
                                            cx="12"
                                            cy="12"
                                            r="10"
                                            stroke="currentColor"
                                            strokeWidth="4"
                                        ></circle>
                                        <path
                                            className="opacity-75"
                                            fill="currentColor"
                                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                        ></path>
                                    </svg>
                                )}
                            </div>

                            <button
                                type="button"
                                onClick={onClose}
                                className="transition-colors"
                                style={{ color: 'var(--g-on-surface-variant)' }}
                                aria-label="Close"
                            >
                                <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            </button>
                        </div>

                        {/* Content */}
                        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 py-4 sm:px-6 sm:py-6">
                            {/* Title & Project */}
                            <div>
                                <h2 className="mb-2 text-2xl font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                                    {localItem.title}
                                </h2>
                                <p className="text-sm" style={{ color: 'var(--g-on-surface-variant)' }}>
                                    Project: <span style={{ color: 'var(--g-on-surface)' }}>{displayProjectName}</span>
                                </p>
                            </div>

                            {/* Metadata Grid */}
                            <div 
                                className="grid grid-cols-1 gap-4 rounded-lg p-4 text-sm sm:grid-cols-2"
                                style={{ background: 'var(--oil-low)', border: '1px solid var(--oil-highest)' }}
                            >
                                <div>
                                    <span style={{ color: 'var(--g-on-surface-variant)' }}>Priority:</span>
                                    <span 
                                        className="ml-2 font-medium"
                                        style={{ color: priorityColors[localItem.priority] }}
                                    >
                                        {localItem.priority.charAt(0).toUpperCase() + localItem.priority.slice(1)}
                                    </span>
                                </div>

                                <div>
                                    <span style={{ color: 'var(--g-on-surface-variant)' }}>Due Date:</span>
                                    <span className="ml-2" style={{ color: 'var(--g-on-surface)' }}>
                                        {formatDate(localItem.dueDate)}
                                    </span>
                                </div>

                                <div>
                                    <span style={{ color: 'var(--g-on-surface-variant)' }}>Created:</span>
                                    <span className="ml-2" style={{ color: 'var(--g-on-surface)' }}>
                                        {formatDate(localItem.createdAt)}
                                    </span>
                                </div>

                                <div>
                                    <span style={{ color: 'var(--g-on-surface-variant)' }}>Updated:</span>
                                    <span className="ml-2" style={{ color: 'var(--g-on-surface)' }}>
                                        {formatDate(localItem.updatedAt)}
                                    </span>
                                </div>
                            </div>

                            {/* Tags */}
                            {localItem.tags && localItem.tags.length > 0 && (
                                <div>
                                    <span className="mb-2 block text-sm font-medium" style={{ color: 'var(--g-on-surface-variant)' }}>
                                        Tags:
                                    </span>
                                    <div className="flex flex-wrap gap-2">
                                        {localItem.tags.map((tag, index) => (
                                            <span
                                                key={index}
                                                className="rounded-full px-3 py-1 text-xs font-medium"
                                                style={{
                                                    background: 'var(--oil-low)',
                                                    color: 'var(--g-on-surface)',
                                                    border: '1px solid var(--oil-highest)',
                                                }}
                                            >
                                                {tag}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Description */}
                            <div>
                                <h3 className="mb-2 text-sm font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                                    Description
                                </h3>
                                <p 
                                    className="whitespace-pre-wrap rounded-lg p-4 text-sm leading-relaxed"
                                    style={{ 
                                        color: 'var(--g-on-surface-variant)',
                                        background: 'var(--oil-low)',
                                        border: '1px solid var(--oil-highest)',
                                    }}
                                >
                                    {localItem.description || '—'}
                                </p>
                            </div>

                            {/* Bug Images */}
                            {localItem.type === 'bug' && localItem.images && localItem.images.length > 0 && (
                                <div>
                                    <h3 className="mb-3 text-sm font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                                        Attached Images
                                    </h3>
                                    <div className="grid grid-cols-2 gap-4">
                                        {localItem.images.map(image => (
                                            <a
                                                key={image._id}
                                                href={image.imageUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="block overflow-hidden rounded-lg transition-opacity hover:opacity-80"
                                                style={{ border: '1px solid var(--oil-highest)' }}
                                            >
                                                <Image
                                                    src={image.imageUrl}
                                                    alt="Bug screenshot"
                                                    width={400}
                                                    height={300}
                                                    className="h-48 w-full object-cover"
                                                    loading="lazy"
                                                />
                                            </a>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Comments Section */}
                            <div 
                                className="border-t pt-6"
                                style={{ borderColor: 'var(--oil-highest)' }}
                            >
                                <CommentSection itemId={localItem._id} currentUserId={localItem.createdByUserId} />
                            </div>
                        </div>

                        {/* Footer */}
                        <div 
                            className="flex shrink-0 flex-wrap items-center justify-between gap-2 px-4 py-3 sm:gap-3 sm:px-6 sm:py-4"
                            style={{ 
                                borderTop: '1px solid var(--oil-highest)',
                                background: 'var(--oil-low)',
                            }}
                        >
                            <button
                                type="button"
                                onClick={() => setShowDeleteConfirm(true)}
                                disabled={isDeleting}
                                className="min-h-[40px] rounded-md px-3.5 py-2 text-sm font-medium touch-manipulation transition-colors disabled:opacity-50 sm:px-4"
                                style={{ 
                                    color: 'var(--g-error)',
                                    background: 'rgba(226,87,76,0.1)',
                                    border: '1px solid var(--g-error)',
                                }}
                            >
                                Delete
                            </button>

                            <div className="flex flex-wrap gap-2 sm:gap-3">
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="min-h-[40px] rounded-md px-3.5 py-2 text-sm font-medium touch-manipulation transition-colors sm:px-4"
                                    style={{ 
                                        color: 'var(--g-on-surface-variant)',
                                        background: 'var(--oil-mid)',
                                        border: '1px solid var(--oil-highest)',
                                    }}
                                >
                                    Close
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowMoveModal(true)}
                                    className="inline-flex min-h-[40px] items-center gap-2 rounded-md px-3.5 py-2 text-sm font-medium touch-manipulation transition-colors sm:px-4"
                                    style={{ 
                                        color: 'var(--g-on-surface)',
                                        background: 'var(--oil-mid)',
                                        border: '1px solid var(--oil-highest)',
                                    }}
                                >
                                    <ArrowRightLeft className="h-4 w-4" aria-hidden />
                                    Move
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setEditing(true)}
                                    className="min-h-[40px] rounded-md px-3.5 py-2 text-sm font-medium touch-manipulation transition-colors sm:px-4"
                                    style={{ 
                                        background: 'var(--g-accent)',
                                        color: 'var(--g-on-primary)',
                                        border: '1px solid var(--g-accent)',
                                    }}
                                >
                                    Edit
                                </button>
                            </div>
                        </div>

                        <MoveTaskModal
                            isOpen={showMoveModal}
                            task={localItem}
                            onClose={() => setShowMoveModal(false)}
                            onSuccess={(updatedItem, nextProjectName) => {
                                setLocalItem(updatedItem);
                                setCurrentStatus(updatedItem.status);
                                onUpdate?.(updatedItem);
                                router.refresh();
                            }}
                        />

                        {/* Delete Confirmation */}
                        {showDeleteConfirm && (
                            <div 
                                className="absolute inset-0 flex items-center justify-center p-4"
                                style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
                            >
                                <div 
                                    className="mx-4 max-w-sm rounded-lg p-6 shadow-2xl"
                                    style={{
                                        background: 'var(--oil-mid)',
                                        border: '1px solid var(--oil-highest)',
                                    }}
                                >
                                    <h3 className="mb-2 text-lg font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                                        Delete item?
                                    </h3>
                                    <p className="mb-4 text-sm" style={{ color: 'var(--g-on-surface-variant)' }}>
                                        Are you sure you want to delete &quot;{localItem.title}&quot;? This cannot be undone.
                                    </p>
                                    <div className="flex justify-end gap-3">
                                        <button
                                            type="button"
                                            onClick={() => setShowDeleteConfirm(false)}
                                            disabled={isDeleting}
                                            className="rounded-md px-4 py-2 text-sm font-medium transition-colors"
                                            style={{ 
                                                color: 'var(--g-on-surface-variant)',
                                                background: 'var(--oil-low)',
                                                border: '1px solid var(--oil-highest)',
                                            }}
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleDelete}
                                            disabled={isDeleting}
                                            className="rounded-md px-4 py-2 text-sm font-medium transition-colors disabled:opacity-50"
                                            style={{ 
                                                background: 'var(--g-error)',
                                                color: '#FFFFFF',
                                            }}
                                        >
                                            {isDeleting ? 'Deleting…' : 'Delete'}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
