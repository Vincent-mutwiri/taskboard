'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { fetchWithCsrf } from '@/lib/utils/client-fetch';
import { Item, ItemType, ItemStatus } from '@/lib/types/item.types';
import { Project } from '@/lib/types/project.types';
import { UserDisplayInfo } from '@/lib/types/user.types';
import { ItemCard } from '@/components/items/ItemCard';
import { ItemForm } from '@/components/items/ItemForm';
import { ItemDetailModal } from '@/components/items/ItemDetailModal';
import { useToast } from '@/components/providers/ToastProvider';
import { notifyGamificationChanged } from '@/lib/utils/gamification-client';

interface ProjectTabsProps {
    projectId: string;
    currentUserId: string;
}

type TabId = 'tasks' | 'bugs' | 'backlog' | 'in_progress' | 'blocked' | 'done';
type DateRangeFilter = 'all' | 'today' | 'this_week' | 'last_week' | 'this_month' | 'last_month' | 'older';
type OwnershipFilter = 'all' | 'mine' | 'others' | 'unassigned';

interface TabConfig {
    id: TabId;
    label: string;
    typeFilter?: ItemType;
    statusFilter?: ItemStatus;
    defaultStatus?: ItemStatus;
    /** If set, only one "New X" button is shown. If unset, both Task + Bug buttons appear. */
    newItemType?: ItemType;
    activeClasses: string;
    iconName: string;
}

const TABS: TabConfig[] = [
    {
        id: 'tasks',
        label: 'Tasks',
        typeFilter: 'task',
        newItemType: 'task',
        activeClasses: 'border-[var(--g-accent)] text-[var(--g-accent)]',
        iconName: 'task_alt',
    },
    {
        id: 'bugs',
        label: 'Bugs',
        typeFilter: 'bug',
        newItemType: 'bug',
        activeClasses: 'border-red-500 text-red-500',
        iconName: 'bug_report',
    },
    {
        id: 'backlog',
        label: 'Backlog',
        statusFilter: 'backlog',
        defaultStatus: 'backlog',
        activeClasses: 'border-[var(--g-accent)] text-[var(--g-accent)]',
        iconName: 'list',
    },
    {
        id: 'in_progress',
        label: 'In Progress',
        statusFilter: 'in_progress',
        defaultStatus: 'in_progress',
        activeClasses: 'border-yellow-500 text-yellow-500',
        iconName: 'sync',
    },
    {
        id: 'blocked',
        label: 'Blocked',
        statusFilter: 'blocked',
        defaultStatus: 'blocked',
        activeClasses: 'border-red-500 text-red-500',
        iconName: 'block',
    },
    {
        id: 'done',
        label: 'Done',
        statusFilter: 'done',
        defaultStatus: 'done',
        activeClasses: 'border-green-500 text-green-500',
        iconName: 'check_circle',
    },
];

const DATE_RANGE_OPTIONS: Array<{ id: DateRangeFilter; label: string }> = [
    { id: 'all', label: 'Any time' },
    { id: 'today', label: 'Today' },
    { id: 'this_week', label: 'This week' },
    { id: 'last_week', label: 'Last week' },
    { id: 'this_month', label: 'This month' },
    { id: 'last_month', label: 'Last month' },
    { id: 'older', label: 'Older' },
];

const OWNERSHIP_OPTIONS: Array<{ id: OwnershipFilter; label: string }> = [
    { id: 'all', label: 'All tasks' },
    { id: 'mine', label: 'My tasks' },
    { id: 'others', label: "Other people's" },
    { id: 'unassigned', label: 'Unassigned' },
];

const STATUS_LABELS: Record<ItemStatus, string> = {
    backlog: 'Backlog',
    todo: 'To Do',
    in_progress: 'In Progress',
    blocked: 'Blocked',
    done: 'Done',
};

const STATUS_BAR_CLASSES: Record<ItemStatus, string> = {
    backlog: 'bg-gray-500',
    todo: 'bg-[var(--g-accent)]',
    in_progress: 'bg-yellow-500',
    blocked: 'bg-red-500',
    done: 'bg-green-500',
};

function getStartOfDay(date: Date): Date {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    return d;
}

function getStartOfWeek(date: Date): Date {
    const d = getStartOfDay(date);
    const day = d.getDay();
    const mondayOffset = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + mondayOffset);
    return d;
}

function getDateRange(range: DateRangeFilter): { start?: Date; end?: Date } {
    if (range === 'all') return {};

    const now = new Date();
    const today = getStartOfDay(now);

    if (range === 'today') {
        const end = new Date(today);
        end.setDate(end.getDate() + 1);
        return { start: today, end };
    }

    if (range === 'this_week') {
        const start = getStartOfWeek(now);
        const end = new Date(start);
        end.setDate(end.getDate() + 7);
        return { start, end };
    }

    if (range === 'last_week') {
        const end = getStartOfWeek(now);
        const start = new Date(end);
        start.setDate(start.getDate() - 7);
        return { start, end };
    }

    if (range === 'this_month') {
        const start = new Date(now.getFullYear(), now.getMonth(), 1);
        const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
        return { start, end };
    }

    if (range === 'last_month') {
        const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const end = new Date(now.getFullYear(), now.getMonth(), 1);
        return { start, end };
    }

    return { end: new Date(now.getFullYear(), now.getMonth() - 1, 1) };
}

function isInDateRange(value: Date | string | undefined, range: DateRangeFilter): boolean {
    if (range === 'all') return true;
    if (!value) return false;

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return false;

    const { start, end } = getDateRange(range);
    if (start && date < start) return false;
    if (end && date >= end) return false;
    return true;
}

export function ProjectTabs({ projectId, currentUserId }: ProjectTabsProps) {
    const toast = useToast();

    const [activeTab, setActiveTab] = useState<TabId>('tasks');
    const [items, setItems] = useState<Item[]>([]);
    const [projectItems, setProjectItems] = useState<Item[]>([]);
    const [projects, setProjects] = useState<Project[]>([]);
    const [users, setUsers] = useState<UserDisplayInfo[]>([]);
    const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});
    const [isLoading, setIsLoading] = useState(true);

    // Modals
    const [showNewItemForm, setShowNewItemForm] = useState(false);
    const [newItemType, setNewItemType] = useState<ItemType>('task');
    const [selectedItem, setSelectedItem] = useState<Item | null>(null);
    const [editingItem, setEditingItem] = useState<Item | null>(null);

    // Delete confirmation
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    // Search
    const [searchInput, setSearchInput] = useState('');
    const [searchQ, setSearchQ] = useState('');
    const [selectedTags, setSelectedTags] = useState<string[]>([]);
    const [dateRange, setDateRange] = useState<DateRangeFilter>('all');
    const [ownershipFilter, setOwnershipFilter] = useState<OwnershipFilter>('all');

    useEffect(() => {
        const t = window.setTimeout(() => setSearchQ(searchInput.trim()), 300);
        return () => window.clearTimeout(t);
    }, [searchInput]);

    const fetchItems = useCallback(async () => {
        setIsLoading(true);
        try {
            const params = new URLSearchParams({ projectId, limit: '100' });
            const tab = TABS.find(t => t.id === activeTab);
            if (tab?.typeFilter) params.set('type', tab.typeFilter);
            if (tab?.statusFilter) params.set('status', tab.statusFilter);
            if (activeTab === 'tasks') params.set('excludeDone', 'true');
            if (searchQ) params.set('q', searchQ);
            if (selectedTags.length > 0) params.set('tags', selectedTags.join(','));

            const res = await fetch(`/api/items?${params.toString()}`, { credentials: 'same-origin' });
            if (res.ok) {
                const data = (await res.json()) as { data?: Item[]; items?: Item[] };
                const fetchedItems = data.data ?? data.items ?? [];
                setItems(fetchedItems);

                // Fetch comment counts in batch
                if (fetchedItems.length > 0) {
                    const itemIds = fetchedItems.map(item => item._id).join(',');
                    try {
                        const countRes = await fetch(`/api/comments/counts?itemIds=${itemIds}`, { credentials: 'same-origin' });
                        if (countRes.ok) {
                            const countData = await countRes.json();
                            setCommentCounts(countData.counts ?? {});
                        }
                    } catch {
                        setCommentCounts({});
                    }
                } else {
                    setCommentCounts({});
                }
            }
        } catch (err) {
            console.error('Error fetching items:', err);
        } finally {
            setIsLoading(false);
        }
    }, [activeTab, projectId, searchQ, selectedTags]);

    const fetchProjectSnapshot = useCallback(async () => {
        try {
            const params = new URLSearchParams({ projectId, limit: '100' });
            const res = await fetch(`/api/items?${params.toString()}`, { credentials: 'same-origin' });
            if (!res.ok) return;
            const data = (await res.json()) as { data?: Item[]; items?: Item[] };
            setProjectItems(data.data ?? data.items ?? []);
        } catch (err) {
            console.error('Error fetching project snapshot:', err);
        }
    }, [projectId]);

    useEffect(() => {
        void fetchItems();
    }, [fetchItems]);

    useEffect(() => {
        void fetchProjectSnapshot();
    }, [fetchProjectSnapshot]);

    useEffect(() => {
        fetch('/api/projects')
            .then(r => r.json())
            .then((d: { data?: Project[]; projects?: Project[] }) => {
                setProjects(d.data ?? d.projects ?? []);
            })
            .catch(console.error);
        
        fetch('/api/users?includeSuspended=true')
            .then(r => r.json())
            .then((d: { users?: UserDisplayInfo[] }) => {
                setUsers(d.users ?? []);
            })
            .catch(console.error);
    }, []);

    const getProjectName = (pid: string) =>
        projects.find(p => p._id === pid)?.name ?? 'Unknown Project';

    const getAssigneeInfo = (assigneeId?: string) => {
        if (!assigneeId) return { name: undefined, avatar: undefined, suspended: undefined };
        const user = users.find(u => u._id === assigneeId);
        return { name: user?.name, avatar: user?.avatarUrl, suspended: user?.suspended };
    };

    const getCreatorInfo = (createdByUserId: string) => {
        const user = users.find(u => u._id === createdByUserId);
        return user?.name || 'Unknown';
    };

    /* ── Status change (from card dropdown) ─────────────────────── */
    const handleStatusChange = async (itemId: string, newStatus: string) => {
        try {
            const res = await fetchWithCsrf(`/api/items/${itemId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: newStatus }),
            });
            if (res.ok) {
                if (newStatus === 'done') notifyGamificationChanged();
                void fetchItems();
                void fetchProjectSnapshot();
            } else {
                toast('Failed to update status', 'error');
            }
        } catch {
            toast('Failed to update status', 'error');
        }
    };

    /* ── Mark done (quick action) ────────────────────────────────── */
    const handleMarkDone = async (itemId: string) => {
        try {
            const res = await fetchWithCsrf(`/api/items/${itemId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: 'done' }),
            });
            if (res.ok) {
                toast('Marked as done ✓', 'success');
                notifyGamificationChanged();
                void fetchItems();
                void fetchProjectSnapshot();
            } else {
                toast('Failed to update', 'error');
            }
        } catch {
            toast('Failed to update', 'error');
        }
    };

    /* ── Delete ──────────────────────────────────────────────────── */
    const handleDeleteConfirmed = async () => {
        if (!confirmDeleteId) return;
        setIsDeleting(true);
        try {
            const res = await fetchWithCsrf(`/api/items/${confirmDeleteId}`, { method: 'DELETE' });
            if (res.ok) {
                toast('Item deleted', 'success');
                void fetchItems();
                void fetchProjectSnapshot();
            } else {
                toast('Failed to delete item', 'error');
            }
        } catch {
            toast('Failed to delete item', 'error');
        } finally {
            setIsDeleting(false);
            setConfirmDeleteId(null);
        }
    };

    /* ── Shared success callback ─────────────────────────────────── */
    const handleItemSuccess = useCallback(() => {
        setShowNewItemForm(false);
        setSelectedItem(null);
        setEditingItem(null);
        void fetchItems();
        void fetchProjectSnapshot();
    }, [fetchItems, fetchProjectSnapshot]);

    useEffect(() => {
        const handleItemsRefresh = () => {
            handleItemSuccess();
        };

        window.addEventListener('items:refresh', handleItemsRefresh);
        return () => window.removeEventListener('items:refresh', handleItemsRefresh);
    }, [handleItemSuccess]);

    const openNewItemForm = (type: ItemType) => {
        setNewItemType(type);
        setShowNewItemForm(true);
    };

    const activeTabConfig = TABS.find(t => t.id === activeTab)!;
    const dateFilterLabel = activeTab === 'done' ? 'Completed' : 'Modified';
    const filteredItems = useMemo(
        () => items.filter(item => {
            if (!isInDateRange(item.updatedAt, dateRange)) return false;
            if (ownershipFilter === 'mine') return item.assigneeId === currentUserId;
            if (ownershipFilter === 'others') return !!item.assigneeId && item.assigneeId !== currentUserId;
            if (ownershipFilter === 'unassigned') return !item.assigneeId;
            return true;
        }),
        [currentUserId, dateRange, items, ownershipFilter]
    );

    const tagFacets = useMemo(() => {
        const counts = new Map<string, number>();
        projectItems.forEach(item => {
            item.tags?.forEach(tag => {
                const normalized = tag.trim();
                if (!normalized) return;
                counts.set(normalized, (counts.get(normalized) ?? 0) + 1);
            });
        });
        return Array.from(counts.entries())
            .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
            .slice(0, 14);
    }, [projectItems]);

    const statusCounts = useMemo(() => {
        const counts: Record<ItemStatus, number> = {
            backlog: 0,
            todo: 0,
            in_progress: 0,
            blocked: 0,
            done: 0,
        };
        projectItems.forEach(item => {
            counts[item.status] += 1;
        });
        return counts;
    }, [projectItems]);

    const doneInsights = useMemo(() => {
        const doneItems = projectItems.filter(item => item.status === 'done');
        return {
            thisWeek: doneItems.filter(item => isInDateRange(item.updatedAt, 'this_week')).length,
            lastWeek: doneItems.filter(item => isInDateRange(item.updatedAt, 'last_week')).length,
            lastMonth: doneItems.filter(item => isInDateRange(item.updatedAt, 'last_month')).length,
        };
    }, [projectItems]);

    const totalProjectItems = projectItems.length;
    const ownershipCounts = useMemo(() => ({
        all: items.length,
        mine: items.filter(item => item.assigneeId === currentUserId).length,
        others: items.filter(item => !!item.assigneeId && item.assigneeId !== currentUserId).length,
        unassigned: items.filter(item => !item.assigneeId).length,
    }), [currentUserId, items]);
    const completionPercent = totalProjectItems > 0
        ? Math.round((statusCounts.done / totalProjectItems) * 100)
        : 0;
    const activeFilterCount = selectedTags.length
        + (dateRange === 'all' ? 0 : 1)
        + (ownershipFilter === 'all' ? 0 : 1)
        + (searchQ ? 1 : 0);

    const toggleTag = (tag: string) => {
        setSelectedTags(prev => (
            prev.includes(tag)
                ? prev.filter(t => t !== tag)
                : [...prev, tag]
        ));
    };

    const clearFilters = () => {
        setSearchInput('');
        setSearchQ('');
        setSelectedTags([]);
        setDateRange('all');
        setOwnershipFilter('all');
    };

    return (
        <div>
            {/* ── Tab Navigation ───────────────────────────────────── */}
            <div className="mb-6 min-w-0 overflow-x-auto scrollbar-none" style={{ borderBottom: '1px solid var(--gb-1)' }}>
                <nav className="flex w-max max-w-none space-x-1">
                    {TABS.map(tab => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={`
                                flex items-center gap-1.5 border-b-2 px-3 py-3.5 text-sm font-medium whitespace-nowrap
                                transition-colors duration-150
                                ${activeTab === tab.id
                                    ? `${tab.activeClasses} border-current`
                                    : 'border-transparent hover:border-[var(--gb-1)]'
                                }
                            `}
                            style={{ 
                                color: activeTab === tab.id ? undefined : 'var(--g-outline)'
                            }}
                        >
                            <span className="material-symbols-outlined text-[18px]">{tab.iconName}</span>
                            {tab.label}
                        </button>
                    ))}
                </nav>
            </div>

            {/* ── Project Snapshot ─────────────────────────────────── */}
            {totalProjectItems > 0 && (
                <div 
                    className="mb-5 rounded-lg p-4"
                    style={{
                        background: 'var(--oil-lowest)',
                        border: '1px solid var(--gb-1)',
                        boxShadow: 'var(--g-shadow-1)'
                    }}
                >
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        <div className="min-w-0 flex-1">
                            <div className="mb-2 flex flex-wrap items-center gap-3">
                                <span className="text-sm font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                                    {completionPercent}% complete
                                </span>
                                <span className="text-xs" style={{ color: 'var(--g-outline)' }}>
                                    {statusCounts.done} done of {totalProjectItems} total
                                </span>
                            </div>
                            <div className="flex h-2 overflow-hidden rounded-full" style={{ background: 'var(--oil-low)' }}>
                                {(Object.keys(statusCounts) as ItemStatus[]).map(status => {
                                    const width = totalProjectItems > 0
                                        ? (statusCounts[status] / totalProjectItems) * 100
                                        : 0;
                                    if (width === 0) return null;
                                    return (
                                        <div
                                            key={status}
                                            className={STATUS_BAR_CLASSES[status]}
                                            style={{ width: `${width}%` }}
                                            title={`${STATUS_LABELS[status]}: ${statusCounts[status]}`}
                                        />
                                    );
                                })}
                            </div>
                            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px]" style={{ color: 'var(--g-outline)' }}>
                                {(Object.keys(statusCounts) as ItemStatus[]).map(status => (
                                    <span key={status} className="inline-flex items-center gap-1">
                                        <span className={`h-2 w-2 rounded-full ${STATUS_BAR_CLASSES[status]}`} />
                                        {STATUS_LABELS[status]} {statusCounts[status]}
                                    </span>
                                ))}
                            </div>
                        </div>

                        <div className="grid grid-cols-3 gap-3 text-center sm:min-w-[330px]">
                            <div className="border-l-2 border-green-500 px-3 py-1">
                                <div className="text-lg font-semibold text-green-500">{doneInsights.thisWeek}</div>
                                <div className="text-[11px] text-green-500/80">done this week</div>
                            </div>
                            <div className="border-l-2 px-3 py-1" style={{ borderColor: 'var(--g-accent)' }}>
                                <div className="text-lg font-semibold" style={{ color: 'var(--g-accent)' }}>{doneInsights.lastWeek}</div>
                                <div className="text-[11px]" style={{ color: 'var(--g-accent)', opacity: 0.8 }}>done last week</div>
                            </div>
                            <div className="border-l-2 border-gray-500 px-3 py-1">
                                <div className="text-lg font-semibold" style={{ color: 'var(--g-on-surface)' }}>{doneInsights.lastMonth}</div>
                                <div className="text-[11px]" style={{ color: 'var(--g-outline)' }}>done last month</div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ── Action Bar ───────────────────────────────────────── */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-6">
                <h2 className="text-xl font-semibold flex items-center gap-2" style={{ color: 'var(--g-on-surface)' }}>
                    {activeTabConfig.label}
                    {!isLoading && (
                        <span className="text-sm font-normal" style={{ color: 'var(--g-outline)' }}>
                            ({filteredItems.length}{filteredItems.length !== items.length ? ` of ${items.length}` : ''})
                        </span>
                    )}
                </h2>

                <div className="flex flex-wrap items-center gap-2">
                    <div className="relative w-full sm:w-56">
                        <span className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 text-[18px] -translate-y-1/2" style={{ color: 'var(--g-outline)' }} aria-hidden>search</span>
                        <input
                            type="search"
                            value={searchInput}
                            onChange={e => setSearchInput(e.target.value)}
                            placeholder="Search items"
                            aria-label="Search items"
                            className="min-h-[44px] w-full min-w-0 rounded-md py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 sm:min-h-0"
                            style={{
                                background: 'var(--oil-lowest)',
                                border: '1px solid var(--gb-1)',
                                color: 'var(--g-on-surface)'
                            }}
                        />
                    </div>

                    {activeTabConfig.newItemType ? (
                        <button
                            onClick={() => openNewItemForm(activeTabConfig.newItemType!)}
                            className={`flex items-center gap-1 rounded-md px-4 py-2 text-sm font-medium text-white focus:outline-none focus:ring-2 focus:ring-offset-2
                                ${activeTabConfig.id === 'bugs'
                                    ? 'bg-red-600 hover:bg-red-700'
                                    : ''}`}
                            style={activeTabConfig.id !== 'bugs' ? {
                                background: 'var(--g-accent)',
                                color: 'white'
                            } : undefined}
                        >
                            <span className="material-symbols-outlined text-[18px]">add</span>
                            New {activeTabConfig.newItemType === 'task' ? 'Task' : 'Bug'}
                        </button>
                    ) : (
                        <>
                            <button
                                onClick={() => openNewItemForm('task')}
                                className="flex items-center gap-1 rounded-md px-4 py-2 text-sm font-medium text-white focus:outline-none focus:ring-2 focus:ring-offset-2"
                                style={{ background: 'var(--g-accent)' }}
                            >
                                <span className="material-symbols-outlined text-[18px]">add</span>
                                New Task
                            </button>
                            <button
                                onClick={() => openNewItemForm('bug')}
                                className="flex items-center gap-1 rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2"
                            >
                                <span className="material-symbols-outlined text-[18px]">add</span>
                                New Bug
                            </button>
                        </>
                    )}
                </div>
            </div>

            {/* ── Filters ──────────────────────────────────────────── */}
            <div 
                className="mb-6 rounded-lg p-4"
                style={{
                    background: 'var(--oil-lowest)',
                    border: '1px solid var(--gb-1)',
                    boxShadow: 'var(--g-shadow-1)'
                }}
            >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                        <span className="material-symbols-outlined text-[18px]" aria-hidden>filter_alt</span>
                        Focus
                        {activeFilterCount > 0 && (
                            <span className="rounded-full px-2 py-0.5 text-xs font-medium" style={{ 
                                background: 'var(--g-accent)', 
                                color: 'white' 
                            }}>
                                {activeFilterCount}
                            </span>
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={clearFilters}
                        disabled={activeFilterCount === 0}
                        className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-[var(--oil-low)] disabled:cursor-not-allowed disabled:opacity-40"
                        style={{
                            color: 'var(--g-outline)',
                        }}
                    >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden>refresh</span>
                        Reset
                    </button>
                </div>

                <div className="mb-4">
                    <div className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide" style={{ color: 'var(--g-outline)' }}>
                        <span className="material-symbols-outlined text-[16px]" aria-hidden>group</span>
                        Ownership
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                        {OWNERSHIP_OPTIONS.map(option => {
                            const selected = ownershipFilter === option.id;
                            return (
                                <button
                                    key={option.id}
                                    type="button"
                                    onClick={() => setOwnershipFilter(option.id)}
                                    className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors`}
                                    style={selected ? {
                                        border: '1px solid var(--g-accent)',
                                        background: 'var(--oil-low)',
                                        color: 'var(--g-accent)'
                                    } : {
                                        border: '1px solid var(--gb-1)',
                                        background: 'var(--oil-low)',
                                        color: 'var(--g-outline)'
                                    }}
                                >
                                    <span className="material-symbols-outlined text-[16px]" aria-hidden>
                                        {option.id === 'mine' ? 'person' : 'group'}
                                    </span>
                                    {option.label}
                                    <span className="text-[11px] opacity-70">{ownershipCounts[option.id]}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_240px]">
                    <div>
                        <div className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide" style={{ color: 'var(--g-outline)' }}>
                            <span className="material-symbols-outlined text-[16px]" aria-hidden>label</span>
                            Tags
                        </div>
                        {tagFacets.length === 0 ? (
                            <p className="text-sm" style={{ color: 'var(--g-outline)' }}>No tags on this project yet.</p>
                        ) : (
                            <div className="flex flex-wrap gap-2">
                                {tagFacets.map(([tag, count]) => {
                                    const selected = selectedTags.includes(tag);
                                    return (
                                        <button
                                            key={tag}
                                            type="button"
                                            onClick={() => toggleTag(tag)}
                                            className={`inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors`}
                                            style={selected ? {
                                                border: '1px solid var(--g-accent)',
                                                background: 'var(--oil-low)',
                                                color: 'var(--g-accent)'
                                            } : {
                                                border: '1px solid var(--gb-1)',
                                                background: 'var(--oil-low)',
                                                color: 'var(--g-outline)'
                                            }}
                                        >
                                            {tag}
                                            <span className="text-[11px] opacity-70">{count}</span>
                                            {selected && <span className="material-symbols-outlined text-[14px]" aria-hidden>close</span>}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    <div>
                        <label className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide" style={{ color: 'var(--g-outline)' }}>
                            <span className="material-symbols-outlined text-[16px]" aria-hidden>calendar_month</span>
                            {dateFilterLabel}
                        </label>
                        <select
                            value={dateRange}
                            onChange={e => setDateRange(e.target.value as DateRangeFilter)}
                            className="min-h-10 w-full rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2"
                            style={{
                                background: 'var(--oil-lowest)',
                                border: '1px solid var(--gb-1)',
                                color: 'var(--g-on-surface)'
                            }}
                        >
                            {DATE_RANGE_OPTIONS.map(option => (
                                <option key={option.id} value={option.id}>
                                    {option.label}
                                </option>
                            ))}
                        </select>
                        {dateRange !== 'all' && (
                            <p className="mt-2 text-xs" style={{ color: 'var(--g-outline)' }}>
                                Showing items {activeTab === 'done' ? 'completed' : 'modified'} in this range.
                            </p>
                        )}
                    </div>
                </div>

                {selectedTags.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3 text-xs" style={{ borderColor: 'var(--gb-1)' }}>
                        <span style={{ color: 'var(--g-outline)' }}>Selected:</span>
                        {selectedTags.map(tag => (
                            <button
                                key={tag}
                                type="button"
                                onClick={() => toggleTag(tag)}
                                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium text-white"
                                style={{ background: 'var(--g-accent)' }}
                            >
                                {tag}
                                <span className="material-symbols-outlined text-[14px]" aria-hidden>close</span>
                            </button>
                        ))}
                    </div>
                )}
            </div>

            {/* ── Loading ──────────────────────────────────────────── */}
            {isLoading && (
                <div className="flex items-center justify-center py-12">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2" style={{ borderColor: 'var(--g-accent)' }} />
                </div>
            )}

            {/* ── Empty state ──────────────────────────────────────── */}
            {!isLoading && filteredItems.length === 0 && (
                <div 
                    className="rounded-lg py-12 text-center"
                    style={{
                        background: 'var(--oil-lowest)',
                        border: '1px solid var(--gb-1)'
                    }}
                >
                    {activeFilterCount > 0 ? (
                        <span className="material-symbols-outlined mx-auto text-[48px]" style={{ color: 'var(--g-outline)' }} aria-hidden>filter_alt</span>
                    ) : (
                        <span className="material-symbols-outlined mx-auto text-[48px]" style={{ color: 'var(--g-outline)' }} aria-hidden>check_circle</span>
                    )}
                    <h3 className="mt-2 text-sm font-medium" style={{ color: 'var(--g-on-surface)' }}>
                        {activeFilterCount > 0 ? 'No matching items' : `No ${activeTabConfig.label.toLowerCase()} yet`}
                    </h3>
                    <p className="mt-1 text-sm" style={{ color: 'var(--g-outline)' }}>
                        {activeFilterCount > 0 ? 'Adjust filters or reset the current focus.' : 'Create one with the button above.'}
                    </p>
                </div>
            )}

            {/* ── Items grid ───────────────────────────────────────── */}
            {!isLoading && filteredItems.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredItems.map(item => {
                        const assigneeInfo = getAssigneeInfo(item.assigneeId);
                        const creatorName = getCreatorInfo(item.createdByUserId);
                        return (
                            <ItemCard
                                key={item._id}
                                item={item}
                                projectName={getProjectName(item.projectId)}
                                assigneeName={assigneeInfo.name}
                                assigneeAvatar={assigneeInfo.avatar}
                                assigneeSuspended={assigneeInfo.suspended}
                                creatorName={creatorName}
                                commentCount={commentCounts[item._id] ?? 0}
                                onItemClick={setSelectedItem}
                                onStatusChange={handleStatusChange}
                                onEdit={() => setEditingItem(item)}
                                onDelete={() => setConfirmDeleteId(item._id)}
                                onMarkDone={item.status !== 'done' ? () => handleMarkDone(item._id) : undefined}
                                onDragStart={() => {}}
                                onDragEnd={() => {}}
                            />
                        );
                    })}
                </div>
            )}

            {/* ── Delete confirmation dialog ───────────────────────── */}
            {confirmDeleteId && (
                <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
                    <div 
                        className="w-full max-w-sm rounded-t-lg p-6 shadow-xl sm:rounded-lg"
                        style={{
                            background: 'var(--oil-lowest)',
                            border: '1px solid var(--gb-1)'
                        }}
                    >
                        <h3 className="mb-2 text-lg font-semibold" style={{ color: 'var(--g-on-surface)' }}>Delete item?</h3>
                        <p className="mb-5 text-sm" style={{ color: 'var(--g-outline)' }}>
                            This cannot be undone.
                        </p>
                        <div className="flex justify-end gap-3">
                            <button
                                onClick={() => setConfirmDeleteId(null)}
                                disabled={isDeleting}
                                className="rounded-md px-4 py-2 text-sm font-medium disabled:opacity-50"
                                style={{ 
                                    color: 'var(--g-outline)',
                                    background: 'var(--oil-low)'
                                }}
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleDeleteConfirmed}
                                disabled={isDeleting}
                                className="rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
                            >
                                {isDeleting ? 'Deleting…' : 'Delete'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ── New item modal ───────────────────────────────────── */}
            {showNewItemForm && (
                <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/50 p-0 sm:items-center sm:p-4">
                    <div 
                        className="flex h-[100dvh] max-h-[100dvh] w-full max-w-2xl flex-col overflow-hidden rounded-none sm:h-auto sm:max-h-[90vh] sm:rounded-lg"
                        style={{
                            background: 'var(--oil-lowest)'
                        }}
                    >
                        <div 
                            className="flex shrink-0 items-center justify-between px-4 py-3 sm:px-6 sm:py-4"
                            style={{
                                background: 'var(--oil-lowest)',
                                borderBottom: '1px solid var(--gb-1)'
                            }}
                        >
                            <h2 className="text-lg font-semibold sm:text-xl" style={{ color: 'var(--g-on-surface)' }}>
                                Create New {newItemType === 'task' ? 'Task' : 'Bug'}
                            </h2>
                            <button
                                onClick={() => setShowNewItemForm(false)}
                                className="text-gray-400 hover:text-gray-600"
                                aria-label="Close"
                            >
                                <span className="material-symbols-outlined text-[20px]">close</span>
                            </button>
                        </div>
                        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
                            <ItemForm
                                type={newItemType}
                                projectId={projectId}
                                defaultStatus={activeTabConfig.defaultStatus}
                                onSuccess={handleItemSuccess}
                                onCancel={() => setShowNewItemForm(false)}
                            />
                        </div>
                    </div>
                </div>
            )}

            {/* ── Edit item modal ──────────────────────────────────── */}
            {editingItem && (
                <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/50 p-0 sm:items-center sm:p-4">
                    <div 
                        className="flex h-[100dvh] max-h-[100dvh] w-full max-w-2xl flex-col overflow-hidden rounded-none sm:h-auto sm:max-h-[90vh] sm:rounded-lg"
                        style={{
                            background: 'var(--oil-lowest)'
                        }}
                    >
                        <div 
                            className="flex shrink-0 items-center justify-between px-4 py-3 sm:px-6 sm:py-4"
                            style={{
                                background: 'var(--oil-lowest)',
                                borderBottom: '1px solid var(--gb-1)'
                            }}
                        >
                            <h2 className="text-lg font-semibold sm:text-xl" style={{ color: 'var(--g-on-surface)' }}>
                                Edit {editingItem.type === 'task' ? 'Task' : 'Bug'}
                            </h2>
                            <button
                                onClick={() => setEditingItem(null)}
                                className="text-gray-400 hover:text-gray-600"
                                aria-label="Close"
                            >
                                <span className="material-symbols-outlined text-[20px]">close</span>
                            </button>
                        </div>
                        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
                            <ItemForm
                                type={editingItem.type}
                                projectId={editingItem.projectId}
                                initialData={editingItem}
                                onSuccess={handleItemSuccess}
                                onCancel={() => setEditingItem(null)}
                            />
                        </div>
                    </div>
                </div>
            )}

            {/* ── Detail modal (read-only view) ────────────────────── */}
            {selectedItem && (
                <ItemDetailModal
                    item={selectedItem}
                    projectName={getProjectName(selectedItem.projectId)}
                    currentUserId={currentUserId}
                    onClose={() => setSelectedItem(null)}
                    onUpdate={handleItemSuccess}
                />
            )}
        </div>
    );
}
