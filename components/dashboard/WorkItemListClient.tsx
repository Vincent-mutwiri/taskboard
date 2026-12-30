'use client';

import { Item, ItemPriority, ItemStatus } from '@/lib/types/item.types';
import { ItemDetailModal } from '@/components/items/ItemDetailModal';
import { DashboardQuickTask, type DashboardQuickTaskProject } from '@/components/dashboard/DashboardQuickTask';
import { useToast } from '@/components/providers/ToastProvider';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Clock, Circle, CheckCircle2 } from 'lucide-react';
import { getCsrfToken } from '@/lib/utils/client-fetch';

interface MemberInfo {
    name: string;
    avatarUrl?: string;
    suspended?: boolean;
}

interface WorkItemListClientProps {
    userId: string;
    projects: Record<string, string>;
    projectList: DashboardQuickTaskProject[];
    users: Record<string, MemberInfo>;
    openItemId?: string;
    initialTab?: 'mine' | 'assigned' | 'team';
}

type ViewTab = 'mine' | 'assigned' | 'team';

const ITEMS_PAGE_SIZE = 50;
/** Below xl the list isn't a scroll box, so long lists are collapsed to keep the rest of the dashboard reachable. */
const COLLAPSED_ITEMS = 6;

interface ApiPagination {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
}

const STATUS_OPTIONS: { value: ItemStatus | ''; label: string }[] = [
    { value: '', label: 'All statuses' },
    { value: 'backlog', label: 'Backlog' },
    { value: 'todo', label: 'To do' },
    { value: 'in_progress', label: 'In progress' },
    { value: 'blocked', label: 'Blocked' },
    { value: 'done', label: 'Done' },
];

const PRIORITY_OPTIONS: { value: ItemPriority | ''; label: string }[] = [
    { value: '', label: 'All priorities' },
    { value: 'low', label: 'Low' },
    { value: 'medium', label: 'Medium' },
    { value: 'high', label: 'High' },
    { value: 'critical', label: 'Critical' },
];

const STATUS_CLASSES: Record<ItemStatus, string> = {
    backlog: 'st-todo',
    todo: 'st-todo',
    in_progress: 'st-progress',
    blocked: 'st-blocked',
    done: 'st-todo',
};

const STATUS_PILL_CLASSES: Record<ItemStatus, string> = {
    backlog: 'todo',
    todo: 'todo',
    in_progress: 'progress',
    blocked: 'blocked',
    done: 'todo',
};

const STATUS_LABELS: Record<ItemStatus, string> = {
    backlog: 'Backlog',
    todo: 'To do',
    in_progress: 'In progress',
    blocked: 'Blocked',
    done: 'Done',
};

export function WorkItemListClient({ userId, projects, projectList, users, openItemId, initialTab = 'mine' }: WorkItemListClientProps) {
    const router = useRouter();
    const toast = useToast();
    const [activeTab, setActiveTab] = useState<ViewTab>(initialTab);
    const [showAll, setShowAll] = useState(false);
    const [items, setItems] = useState<Item[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedItem, setSelectedItem] = useState<Item | null>(null);
    const [page, setPage] = useState(1);
    const [pagination, setPagination] = useState<ApiPagination>({
        page: 1,
        limit: ITEMS_PAGE_SIZE,
        total: 0,
        totalPages: 0,
        hasNext: false,
        hasPrev: false,
    });
    const deepLinkHandledId = useRef<string | null>(null);
    const [updatingItemIds, setUpdatingItemIds] = useState<Set<string>>(new Set());

    // Filters
    const [q, setQ] = useState('');
    const [debouncedQ, setDebouncedQ] = useState('');
    const [status, setStatus] = useState<ItemStatus | ''>('');
    const [priority, setPriority] = useState<ItemPriority | ''>('');
    const [memberFilter, setMemberFilter] = useState<string>('');

    // Quick add toggle
    const [quickAddOpen, setQuickAddOpen] = useState(false);

    useEffect(() => {
        const t = window.setTimeout(() => setDebouncedQ(q.trim()), 320);
        return () => window.clearTimeout(t);
    }, [q]);

    useEffect(() => { setMemberFilter(''); }, [activeTab]);
    useEffect(() => { setPage(1); }, [activeTab, debouncedQ, status, priority, memberFilter]);

    const loadItems = useCallback(async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams({
                page: String(page),
                limit: String(ITEMS_PAGE_SIZE),
            });

            if (activeTab === 'mine' || activeTab === 'assigned') {
                params.set('assigneeId', userId);
                if (activeTab === 'assigned') params.set('assignedByOthers', 'true');
            } else {
                params.set('all', 'true');
                if (memberFilter) params.set('assigneeId', memberFilter);
            }

            if (debouncedQ) params.set('q', debouncedQ);
            if (status) params.set('status', status);
            if (priority) params.set('priority', priority);

            const res = await fetch(`/api/items?${params}`, { credentials: 'same-origin' });
            if (!res.ok) throw new Error('Failed to load items');
            const data = (await res.json()) as { data?: Item[]; items?: Item[]; pagination?: ApiPagination };
            setItems(data.data ?? data.items ?? []);
            if (data.pagination) setPagination(data.pagination);
        } catch (e) {
            console.error(e);
            toast(e instanceof Error ? e.message : 'Failed to load items', 'error');
        } finally {
            setLoading(false);
        }
    }, [activeTab, userId, memberFilter, debouncedQ, status, priority, page, toast]);

    useEffect(() => { void loadItems(); }, [loadItems]);

    useEffect(() => {
        const handleItemsRefresh = () => void loadItems();
        window.addEventListener('items:refresh', handleItemsRefresh);
        return () => window.removeEventListener('items:refresh', handleItemsRefresh);
    }, [loadItems]);

    // Open item from email link
    useEffect(() => {
        if (!openItemId?.trim()) {
            deepLinkHandledId.current = null;
            return;
        }
        if (loading) return;

        const id = openItemId.trim();
        if (deepLinkHandledId.current === id) return;

        const match = items.find(i => i._id === id);
        if (match) {
            setSelectedItem(match);
            deepLinkHandledId.current = id;
            return;
        }

        let cancelled = false;
        void (async () => {
            try {
                const res = await fetch(`/api/items/${id}`, { credentials: 'same-origin' });
                if (!res.ok || cancelled) return;
                const data = (await res.json()) as { item?: Item };
                if (!cancelled && data.item) {
                    setSelectedItem(data.item);
                    deepLinkHandledId.current = id;
                }
            } catch { /* ignore */ }
        })();

        return () => { cancelled = true; };
    }, [openItemId, items, loading]);

    const handleItemClick = useCallback((item: Item) => {
        setSelectedItem(item);
        router.push(`/dashboard?itemId=${encodeURIComponent(item._id)}&tab=${activeTab}`, { scroll: false });
    }, [router, activeTab]);

    const handleItemClose = useCallback(() => {
        setSelectedItem(null);
        router.push('/dashboard', { scroll: false });
    }, [router]);

    const handleItemUpdate = useCallback((updatedItem: Item) => {
        setItems(prev => prev.map(i => i._id === updatedItem._id ? updatedItem : i));
        setSelectedItem(updatedItem);
        void loadItems();
    }, [loadItems]);

    const handleItemDelete = useCallback(() => {
        if (selectedItem) {
            setItems(prev => prev.filter(i => i._id !== selectedItem._id));
            setSelectedItem(null);
            router.push('/dashboard', { scroll: false });
            void loadItems();
        }
    }, [selectedItem, router, loadItems]);

    const handleTabChange = (tab: ViewTab) => {
        setActiveTab(tab);
        setShowAll(false);
        router.push(`/dashboard?tab=${tab}`, { scroll: false });
    };

    const handleQuickStatusChange = async (itemId: string, newStatus: ItemStatus, e: React.MouseEvent) => {
        e.stopPropagation();
        
        // Mark as updating
        setUpdatingItemIds(prev => new Set(prev).add(itemId));
        
        // Optimistically update the UI
        setItems(prev => prev.map(item =>
            item._id === itemId ? { ...item, status: newStatus } : item
        ));

        try {
            const csrfToken = await getCsrfToken();
            const res = await fetch(`/api/items/${itemId}`, {
                method: 'PATCH',
                credentials: 'same-origin',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-Token': csrfToken,
                },
                body: JSON.stringify({ status: newStatus }),
            });

            if (!res.ok) throw new Error('Failed to update status');
            
            const data = await res.json();
            
            // Update with server response
            setItems(prev => prev.map(item =>
                item._id === itemId ? data.item : item
            ));
            
            toast('Status updated', 'success');
            
            // Trigger refresh events
            window.dispatchEvent(new CustomEvent('items:refresh'));
            window.dispatchEvent(new CustomEvent('activity:refresh'));
        } catch (error) {
            // Revert on error - reload items
            void loadItems();
            toast('Failed to update status', 'error');
        } finally {
            setUpdatingItemIds(prev => {
                const next = new Set(prev);
                next.delete(itemId);
                return next;
            });
        }
    };

    return (
        <div 
            className="panel flex flex-col overflow-hidden rounded-lg xl:max-h-[800px]"
            style={{
                background: 'var(--oil-lowest)',
                border: '1px solid var(--gb-1)',
                boxShadow: 'var(--g-shadow-1)',
                height: 'fit-content',
            }}
        >
            {/* Panel Header */}
            <div 
                className="panel-head-mobile flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between flex-shrink-0" 
                style={{ 
                    padding: '14px 16px 12px',
                    borderBottom: '1px solid var(--gb-1)' 
                }}
            >
                <div className="min-w-0">
                    <div className="text-[14.5px] font-semibold text-primary mb-0.5">Work items</div>
                    <div className="text-xs" style={{ color: 'var(--g-outline)' }}>
                        {activeTab === 'mine' ? 'Everything on your plate' : activeTab === 'assigned' ? 'Assigned to you by teammates' : 'Everyone on the team'}
                    </div>
                </div>
                {/* Tabs */}
                <div className="tabs-mobile flex w-full gap-0.5 overflow-x-auto p-[3px] rounded-lg sm:w-auto sm:shrink-0" style={{ background: 'var(--oil-lowest)' }}>
                    {(['mine', 'assigned', 'team'] as const).map((tab) => {
                        const labels = { mine: 'My tasks', assigned: 'Assigned', team: 'Team tasks' };
                        const isActive = activeTab === tab;
                        return (
                            <button
                                key={tab}
                                onClick={() => handleTabChange(tab)}
                                className="shrink-0 px-3 py-1.5 rounded-md text-[12.5px] font-medium transition-all whitespace-nowrap"
                                style={{
                                    background: isActive ? 'var(--oil-low)' : 'transparent',
                                    color: isActive ? 'var(--g-on-surface)' : 'var(--g-on-surface-variant)',
                                }}
                            >
                                {labels[tab]}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Toolbar */}
            <div 
                className="grid flex-shrink-0 grid-cols-2 gap-2 p-3 sm:flex" 
                style={{ borderBottom: '1px solid var(--gb-1)' }}
            >
                <input
                    type="text"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Search work items…"
                    className="col-span-2 min-w-0 rounded-[7px] px-[11px] py-[7px] text-base sm:flex-1 sm:text-[12.5px]"
                    style={{ 
                        background: 'var(--oil-lowest)', 
                        border: '1px solid var(--gb-1)',
                        color: 'var(--g-on-surface)'
                    }}
                />
                <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ItemStatus | '')}
                    className="min-w-0 rounded-[7px] px-2.5 py-[7px] text-base sm:text-[12.5px]"
                    style={{ 
                        background: 'var(--oil-lowest)', 
                        border: '1px solid var(--gb-1)', 
                        color: 'var(--g-on-surface-variant)' 
                    }}
                >
                    {STATUS_OPTIONS.map(opt => (
                        <option key={opt.value || 'all'} value={opt.value}>{opt.label}</option>
                    ))}
                </select>
                <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as ItemPriority | '')}
                    className="min-w-0 rounded-[7px] px-2.5 py-[7px] text-base sm:text-[12.5px]"
                    style={{ 
                        background: 'var(--oil-lowest)', 
                        border: '1px solid var(--gb-1)', 
                        color: 'var(--g-on-surface-variant)' 
                    }}
                >
                    {PRIORITY_OPTIONS.map(opt => (
                        <option key={opt.value || 'all'} value={opt.value}>{opt.label}</option>
                    ))}
                </select>
            </div>

            {/* Quick Add Toggle */}
            <button
                onClick={() => setQuickAddOpen(!quickAddOpen)}
                className="w-full flex items-center justify-between px-4 py-[11px] text-[12.5px] font-medium transition-colors hover:bg-opacity-50 flex-shrink-0"
                style={{ borderBottom: '1px solid var(--gb-1)', color: 'var(--g-on-surface-variant)' }}
            >
                <span className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-md flex items-center justify-center text-sm leading-none" style={{ background: 'var(--g-accent-dim)', color: 'var(--g-accent)' }}>
                        +
                    </span>
                    New task
                </span>
                <span className="text-[11px]" style={{ color: 'var(--g-outline)' }}>
                    {quickAddOpen ? 'Hide' : 'Add'}
                </span>
            </button>

            {/* Quick Add Tray */}
            {quickAddOpen && (
                <div 
                    className="px-[18px] py-[14px] flex-shrink-0" 
                    style={{ borderBottom: '1px solid var(--gb-1)', background: 'var(--oil-lowest)' }}
                >
                    <DashboardQuickTask 
                        userId={userId}
                        projects={projects}
                        projectList={projectList}
                        onCreated={() => {
                            setQuickAddOpen(false);
                            void loadItems();
                        }}
                    />
                </div>
            )}

            {/* Task List with Scrolling */}
            <div className="min-h-0 flex-1 xl:max-h-[600px] xl:overflow-y-auto">
                {loading ? (
                    <div className="flex justify-center py-12">
                        <div 
                            className="h-8 w-8 animate-spin rounded-full"
                            style={{ 
                                border: '2px solid var(--oil-highest)',
                                borderTopColor: 'var(--g-accent)',
                            }}
                        />
                    </div>
                ) : items.length === 0 ? (
                    <p className="py-12 text-center text-[14px]" style={{ color: 'var(--g-on-surface-variant)' }}>
                        No work items found. {activeTab === 'mine' ? 'Create your first task above.' : 'Adjust your filters.'}
                    </p>
                ) : (
                    <>
                        {items.map((item, index) => {
                            const statusClass = STATUS_CLASSES[item.status] || 'st-todo';
                            const pillClass = STATUS_PILL_CLASSES[item.status] || 'todo';
                            const isUpdating = updatingItemIds.has(item._id);
                            
                            // Quick action buttons based on current status
                            const getQuickAction = () => {
                                if (item.status === 'todo') return { status: 'in_progress' as ItemStatus, icon: Clock, label: 'Start' };
                                if (item.status === 'in_progress') return { status: 'done' as ItemStatus, icon: CheckCircle2, label: 'Done' };
                                if (item.status === 'backlog') return { status: 'todo' as ItemStatus, icon: Circle, label: 'To Do' };
                                return null;
                            };
                            
                            const quickAction = getQuickAction();
                            
                            return (
                                <div
                                    key={item._id}
                                    onClick={() => handleItemClick(item)}
                                    className={`task-row ${statusClass} flex items-start gap-3 px-4 py-3 cursor-pointer transition-colors hover:bg-opacity-50 ${!showAll && index >= COLLAPSED_ITEMS ? 'max-xl:hidden' : ''}`}
                                    style={{ 
                                        borderBottom: '1px solid var(--gb-1)',
                                        borderLeft: '2.5px solid transparent',
                                    }}
                                >
                                    {/* Checkbox - mark as done */}
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            if (item.status !== 'done' && !isUpdating) {
                                                void handleQuickStatusChange(item._id, 'done', e);
                                            }
                                        }}
                                        disabled={isUpdating}
                                        className={`w-4 h-4 rounded-[5px] flex-shrink-0 mt-0.5 transition-all flex items-center justify-center ${
                                            item.status === 'done'
                                                ? 'bg-green-500 border-green-500'
                                                : 'hover:bg-green-50 dark:hover:bg-green-950 hover:border-green-400'
                                        } ${isUpdating ? 'opacity-50 cursor-not-allowed' : ''}`}
                                        style={{ border: item.status === 'done' ? '1.5px solid' : '1.5px solid var(--oil-highest)' }}
                                        title={item.status === 'done' ? 'Completed' : 'Mark as done'}
                                    >
                                        {isUpdating ? (
                                            <svg className="animate-spin h-3 w-3" fill="currentColor" viewBox="0 0 24 24">
                                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                                                <path className="opacity-75" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                                            </svg>
                                        ) : item.status === 'done' ? (
                                            <Check className="h-3 w-3 text-white" strokeWidth={3} />
                                        ) : null}
                                    </button>
                                    
                                    {/* Task Body */}
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                                            <span className="text-[11px]" style={{ color: 'var(--g-outline)' }}>
                                                {projects[item.projectId] ?? 'Unknown'}
                                            </span>
                                            <span className={`status-pill ${pillClass} text-[10.5px] px-[7px] py-[2px] rounded-[5px] font-medium flex items-center gap-1`}>
                                                <span className="w-[5px] h-[5px] rounded-full" style={{ background: 'currentColor' }} />
                                                {STATUS_LABELS[item.status]}
                                            </span>
                                        </div>
                                        <div className={`text-[13.5px] font-medium text-primary mb-1 ${item.status === 'done' ? 'line-through opacity-60' : ''}`}>
                                            {item.title}
                                        </div>
                                        <div className="flex items-center gap-2.5">
                                            <span className="text-[11.5px] flex items-center gap-1" style={{ color: 'var(--g-outline)' }}>
                                                — {item.priority.charAt(0).toUpperCase() + item.priority.slice(1)}
                                            </span>
                                        </div>
                                    </div>
                                    
                                    {/* Quick Action Button */}
                                    {quickAction && item.status !== 'done' && (
                                        <button
                                            onClick={(e) => void handleQuickStatusChange(item._id, quickAction.status, e)}
                                            disabled={isUpdating}
                                            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-all hover:scale-105 active:scale-95 ${isUpdating ? 'opacity-50 cursor-not-allowed' : ''}`}
                                            style={{
                                                background: quickAction.status === 'done' ? 'var(--g-accent-dim)' : 'var(--oil-low)',
                                                color: quickAction.status === 'done' ? 'var(--g-accent)' : 'var(--g-on-surface-variant)',
                                                border: '1px solid var(--oil-highest)'
                                            }}
                                            title={`Mark as ${quickAction.label}`}
                                        >
                                            {isUpdating ? (
                                                <svg className="animate-spin h-3.5 w-3.5" fill="none" viewBox="0 0 24 24">
                                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                                                </svg>
                                            ) : (
                                                <quickAction.icon className="h-3.5 w-3.5" />
                                            )}
                                            <span className="hidden sm:inline">{quickAction.label}</span>
                                        </button>
                                    )}
                                    
                                    {/* Task ID */}
                                    <span className="text-[11px] flex-shrink-0 mt-0.5" style={{ color: 'var(--g-outline)', fontFamily: 'var(--font-jetbrains), monospace' }}>
                                        #{item._id.slice(-6).toUpperCase()}
                                    </span>
                                </div>
                            );
                        })}
                        {!showAll && items.length > COLLAPSED_ITEMS && (
                            <button
                                type="button"
                                onClick={() => setShowAll(true)}
                                className="w-full px-4 py-3 text-[12.5px] font-medium transition-colors hover:bg-[var(--oil-low)] xl:hidden"
                                style={{ color: 'var(--g-accent)' }}
                            >
                                Show all {items.length} items
                            </button>
                        )}
                    </>
                )}
            </div>

            {/* Item Detail Modal */}
            {selectedItem && (
                <ItemDetailModal
                    item={selectedItem}
                    projects={projects}
                    users={users}
                    onClose={handleItemClose}
                    onUpdate={handleItemUpdate}
                    onDelete={handleItemDelete}
                />
            )}
        </div>
    );
}
