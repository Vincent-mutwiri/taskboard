'use client';

import { Item, ItemStatus } from '@/lib/types/item.types';
import { useState, type CSSProperties } from 'react';
import Image from 'next/image';
import { MoveTaskModal } from '@/components/items/MoveTaskModal';
import { QuickStatusActions } from '@/components/items/QuickStatusActions';

interface ItemCardProps {
    item: Item;
    projectName: string;
    assigneeName?: string;
    assigneeAvatar?: string;
    assigneeSuspended?: boolean;
    creatorName?: string; // Added creator name
    commentCount?: number;
    onItemClick?: (item: Item) => void;
    onStatusChange?: (itemId: string, newStatus: ItemStatus) => void;
    onEdit?: () => void;
    onDelete?: () => void;
    /** Undefined means the item is already done — button is hidden */
    onMarkDone?: () => void;
    onDragStart?: (itemId: string) => void;
    onDragEnd?: () => void;
}

export function ItemCard({
    item,
    projectName,
    assigneeName,
    assigneeAvatar,
    assigneeSuspended,
    creatorName,
    commentCount = 0,
    onItemClick,
    onStatusChange,
    onEdit,
    onDelete,
    onMarkDone,
    onDragStart,
    onDragEnd,
}: ItemCardProps) {
    const [isChangingStatus, setIsChangingStatus] = useState(false);
    const [showStatusMenu, setShowStatusMenu] = useState(false);
    const [showMoveModal, setShowMoveModal] = useState(false);
    const [optimisticStatus, setOptimisticStatus] = useState<ItemStatus | null>(null);
    
    // Use optimistic status if available, otherwise use item status
    const displayStatus = optimisticStatus ?? item.status;

    const statusColors: Record<ItemStatus, string> = {
        backlog: 'text-gray-400',
        todo: 'text-[var(--g-accent)]',
        in_progress: 'text-yellow-500',
        blocked: 'text-red-500',
        done: 'text-green-500',
    };

    const statusLabels: Record<ItemStatus, string> = {
        backlog: 'Backlog',
        todo: 'To Do',
        in_progress: 'In Progress',
        blocked: 'Blocked',
        done: 'Done',
    };

    const priorityColors = {
        low: 'text-gray-400',
        medium: 'text-[var(--g-accent)]',
        high: 'text-orange-500',
        critical: 'text-red-500',
    };

    const priorityIcons = { low: '↓', medium: '→', high: '↑', critical: '⚠' };

    const typeIconName = item.type === 'bug' ? 'bug_report' : 'task_alt';

    const statusOptions: ItemStatus[] = ['backlog', 'todo', 'in_progress', 'blocked', 'done'];

    const formatDate = (date?: Date) => {
        if (!date) return null;
        const d = new Date(date);
        const now = new Date();
        const diffDays = Math.ceil((d.getTime() - now.getTime()) / 86_400_000);

        if (diffDays < 0) return <span className="text-red-500 font-medium">Overdue</span>;
        if (diffDays === 0) return <span className="text-orange-500">Due today</span>;
        if (diffDays === 1) return <span className="text-orange-500">Due tomorrow</span>;
        if (diffDays <= 7) return <span className="text-yellow-500">In {diffDays}d</span>;
        return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    };

    const formatRelativeTime = (date: Date) => {
        const now = new Date();
        const diff = now.getTime() - new Date(date).getTime();
        const minutes = Math.floor(diff / 60000);
        const hours = Math.floor(diff / 3600000);
        const days = Math.floor(diff / 86400000);

        if (minutes < 1) return 'just now';
        if (minutes < 60) return `${minutes}m ago`;
        if (hours < 24) return `${hours}h ago`;
        if (days < 7) return `${days}d ago`;
        return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    };

    const handleStatusChange = async (newStatus: ItemStatus) => {
        if (newStatus === displayStatus || !onStatusChange) return;
        
        // Optimistically update the UI
        setOptimisticStatus(newStatus);
        setShowStatusMenu(false);
        setIsChangingStatus(true);
        
        try {
            await onStatusChange(item._id, newStatus);
        } catch (error) {
            // Revert on error
            setOptimisticStatus(null);
        } finally {
            setIsChangingStatus(false);
            // Clear optimistic state once server updates
            setOptimisticStatus(null);
        }
    };

    const handleCardClick = (e: React.MouseEvent) => {
        if ((e.target as HTMLElement).closest('[data-no-card-click]')) return;
        onItemClick?.(item);
    };

    return (
        <div
            data-item-card
            draggable
            onDragStart={(e) => {
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', item._id);
                onDragStart?.(item._id);
            }}
            onDragEnd={() => onDragEnd?.()}
            onClick={handleCardClick}
            className="group cursor-pointer rounded-lg p-3 transition-shadow hover:shadow-lg flex flex-col"
            style={{
                background: 'var(--oil-lowest)',
                border: '1px solid var(--gb-1)',
                boxShadow: 'var(--g-shadow-1)'
            }}
        >
            {/* ── Header with status badge ─────────────────────────── */}
            <div className="flex items-start justify-between mb-2 gap-2">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                    <span className={`material-symbols-outlined text-[16px] flex-shrink-0 ${item.type === 'bug' ? 'text-red-500' : 'text-[var(--g-accent)]'}`}>
                        {typeIconName}
                    </span>
                    <h3 className={`text-sm font-medium truncate ${displayStatus === 'done' ? 'line-through opacity-60' : ''}`} style={{ color: 'var(--g-on-surface)' }}>
                        {item.title}
                    </h3>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                    {/* Status badge */}
                    <span 
                        className={`px-2 py-0.5 text-[10px] font-medium rounded-full ${statusColors[displayStatus]}`}
                        style={{
                            background: 'var(--oil-low)',
                            border: '1px solid var(--gb-1)'
                        }}
                    >
                        {statusLabels[displayStatus]}
                    </span>
                    {/* Priority icon */}
                    <span className={`text-base ${priorityColors[item.priority]}`} title={item.priority}>
                        {priorityIcons[item.priority]}
                    </span>
                </div>
            </div>

            {/* ── Description ──────────────────────────────────────────── */}
            <p className="mb-2 line-clamp-2 text-xs flex-1" style={{ color: 'var(--g-outline)' }}>
                {item.description}
            </p>

            {/* ── Tags ─────────────────────────────────────────────────── */}
            {item.tags && item.tags.length > 0 && (
                <div className="flex flex-wrap gap-1 mb-2">
                    {item.tags.slice(0, 2).map(tag => (
                        <span 
                            key={tag} 
                            className="rounded-full px-2 py-0.5 text-[10px]"
                            style={{
                                background: 'var(--oil-low)',
                                color: 'var(--g-outline)',
                                border: '1px solid var(--gb-1)'
                            }}
                        >
                            {tag}
                        </span>
                    ))}
                    {item.tags.length > 2 && (
                        <span className="px-1 py-0.5 text-[10px]" style={{ color: 'var(--g-outline)' }}>+{item.tags.length - 2}</span>
                    )}
                </div>
            )}

            {/* ── Image thumbnails ─────────────────────────────────────── */}
            {item.images && item.images.length > 0 && (
                <div className="flex gap-1.5 mb-2">
                    {item.images.slice(0, 2).map((img, i) => (
                        <div
                            key={img._id}
                            className="relative h-12 w-12 flex-shrink-0 overflow-hidden rounded-md"
                            style={{ border: '1px solid var(--gb-1)' }}
                        >
                            <Image
                                src={img.imageUrl}
                                alt={`Attachment ${i + 1}`}
                                fill
                                sizes="48px"
                                className="object-cover"
                                loading="lazy"
                            />
                            {i === 1 && item.images.length > 2 && (
                                <div className="absolute inset-0 flex items-center justify-center bg-black/50 text-[10px] font-semibold text-white">
                                    +{item.images.length - 2}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}

            {/* ── Meta info: creator & due date ───────────────────────── */}
            <div className="flex items-center justify-between text-[10px] mb-2 gap-2" style={{ color: 'var(--g-outline)' }}>
                <div className="flex items-center gap-1 min-w-0 flex-1">
                    <span className="material-symbols-outlined text-[12px]">person</span>
                    <span className="truncate">{creatorName || 'Unknown'}</span>
                    <span>•</span>
                    <span className="whitespace-nowrap">{formatRelativeTime(item.updatedAt)}</span>
                </div>
                {item.dueDate && (
                    <div className="flex items-center gap-1 flex-shrink-0">
                        <span className="material-symbols-outlined text-[12px]">schedule</span>
                        {formatDate(item.dueDate)}
                    </div>
                )}
            </div>

            {/* ── Assignee row ─────────────────────────────────────────── */}
            {item.assigneeId && assigneeName && (
                <div className="flex items-center gap-1.5 mb-2 text-[10px]" style={{ color: 'var(--g-outline)' }}>
                    <span className="material-symbols-outlined text-[12px]">assignment_ind</span>
                    <span className="truncate">Assigned to:</span>
                    <div className="flex items-center gap-1" title={assigneeSuspended ? `${assigneeName} (suspended)` : assigneeName}>
                        {assigneeAvatar ? (
                            <img
                                src={assigneeAvatar}
                                alt={assigneeName}
                                className={`h-4 w-4 rounded-full object-cover ring-1 ${assigneeSuspended ? 'grayscale opacity-60' : ''}`}
                                style={{ '--tw-ring-color': 'var(--gb-1)' } as CSSProperties}
                            />
                        ) : (
                            <div className={`flex h-4 w-4 items-center justify-center rounded-full text-[8px] font-bold text-white ring-1 ${assigneeSuspended ? 'bg-gray-400 opacity-70' : ''}`} style={{ background: assigneeSuspended ? undefined : 'var(--g-accent)', '--tw-ring-color': 'var(--gb-1)' } as CSSProperties}>
                                {assigneeName.charAt(0).toUpperCase()}
                            </div>
                        )}
                        <span className={`truncate ${assigneeSuspended ? 'line-through' : ''}`}>{assigneeName}</span>
                    </div>
                </div>
            )}

            {/* ── Footer: quick actions ────────────────────────────────── */}
            <div className="flex items-center justify-between border-t pt-2 mt-auto gap-1" style={{ borderColor: 'var(--gb-1)' }} data-no-card-click>
                {/* Quick Status Actions - Left side */}
                <QuickStatusActions
                    currentStatus={displayStatus}
                    onStatusChange={handleStatusChange}
                    className="flex-shrink-0"
                />

                {/* Action buttons - Right side */}
                <div className="flex items-center gap-0.5" data-no-card-click>
                    {/* Comments */}
                    <button
                        onClick={e => { e.stopPropagation(); onItemClick?.(item); }}
                        title="View comments"
                        className="rounded p-1.5 touch-manipulation transition-colors flex items-center gap-0.5"
                        style={{ color: 'var(--g-outline)' }}
                    >
                        <span className="material-symbols-outlined text-[15px]">chat_bubble</span>
                        {commentCount > 0 && (
                            <span className="text-[10px] font-medium">{commentCount}</span>
                        )}
                    </button>

                    {/* Move */}
                    <button
                        onClick={e => { e.stopPropagation(); setShowMoveModal(true); }}
                        title="Move"
                        className="rounded p-1.5 touch-manipulation transition-colors"
                        style={{ color: 'var(--g-outline)' }}
                    >
                        <span className="material-symbols-outlined text-[15px]">swap_horiz</span>
                    </button>

                    {/* Edit */}
                    {onEdit && (
                        <button
                            onClick={e => { e.stopPropagation(); onEdit(); }}
                            title="Edit"
                            className="rounded p-1.5 touch-manipulation transition-colors"
                            style={{ color: 'var(--g-outline)' }}
                        >
                            <span className="material-symbols-outlined text-[15px]">edit</span>
                        </button>
                    )}

                    {/* Delete */}
                    {onDelete && (
                        <button
                            onClick={e => { e.stopPropagation(); onDelete(); }}
                            title="Delete"
                            className="rounded p-1.5 touch-manipulation text-red-500 hover:bg-red-500/10 transition-colors"
                        >
                            <span className="material-symbols-outlined text-[15px]">delete</span>
                        </button>
                    )}
                </div>
            </div>

            <MoveTaskModal
                isOpen={showMoveModal}
                task={item}
                onClose={() => setShowMoveModal(false)}
                onSuccess={() => {
                    window.dispatchEvent(new CustomEvent('items:refresh'));
                    window.dispatchEvent(new CustomEvent('activity:refresh'));
                }}
            />
        </div>
    );
}
