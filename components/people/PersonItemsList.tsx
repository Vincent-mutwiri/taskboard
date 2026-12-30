'use client';

import { useCallback, useEffect, useState } from 'react';
import { ItemCard } from '@/components/items/ItemCard';
import { ItemDetailModal } from '@/components/items/ItemDetailModal';
import { fetchWithCsrf } from '@/lib/utils/client-fetch';
import { useToast } from '@/components/providers/ToastProvider';
import { notifyGamificationChanged } from '@/lib/utils/gamification-client';
import type { LeaderboardPeriod } from '@/lib/types/gamification.types';
import type { Item, ItemStatus, ItemType } from '@/lib/types/item.types';
import type { PeopleItemsTab } from '@/lib/types/people.types';

interface ItemsResponse {
    data: Item[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    projectNames: Record<string, string>;
    assignees: Record<string, { name: string; avatarUrl?: string; suspended?: boolean }>;
}

interface ProjectOption {
    _id: string;
    name: string;
}

const PERIODS: Array<{ value: LeaderboardPeriod; label: string }> = [
    { value: 'weekly', label: 'Weekly' },
    { value: 'monthly', label: 'Monthly' },
    { value: 'allTime', label: 'All time' },
];

const STATUSES: Array<{ value: '' | ItemStatus; label: string }> = [
    { value: '', label: 'All statuses' },
    { value: 'backlog', label: 'Backlog' },
    { value: 'todo', label: 'To Do' },
    { value: 'in_progress', label: 'In Progress' },
    { value: 'blocked', label: 'Blocked' },
    { value: 'done', label: 'Done' },
];

const TYPES: Array<{ value: '' | ItemType; label: string }> = [
    { value: '', label: 'All types' },
    { value: 'task', label: 'Tasks' },
    { value: 'bug', label: 'Bugs' },
];

export function PersonItemsList({ userId }: { userId: string }) {
    const toast = useToast();
    const [tab, setTab] = useState<PeopleItemsTab>('assigned');
    const [period, setPeriod] = useState<LeaderboardPeriod>('allTime');
    const [status, setStatus] = useState<'' | ItemStatus>('');
    const [type, setType] = useState<'' | ItemType>('');
    const [projectId, setProjectId] = useState('');
    const [page, setPage] = useState(1);
    const [data, setData] = useState<ItemsResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [selectedItem, setSelectedItem] = useState<Item | null>(null);
    const [projectOptions, setProjectOptions] = useState<ProjectOption[]>([]);

    const fetchItems = useCallback(async () => {
        setLoading(true);
        const params = new URLSearchParams({
            tab,
            period,
            page: String(page),
            limit: '8',
        });
        if (status) params.set('status', status);
        if (type) params.set('type', type);
        if (projectId) params.set('projectId', projectId);

        try {
            const response = await fetch(`/api/people/${userId}/items?${params.toString()}`, { credentials: 'same-origin' });
            if (!response.ok) throw new Error('Failed to load items');
            setData(await response.json());
        } catch (error) {
            console.error('PersonItemsList fetch failed', error);
            setData(null);
        } finally {
            setLoading(false);
        }
    }, [page, period, projectId, status, tab, type, userId]);

    useEffect(() => {
        void fetchItems();
    }, [fetchItems]);

    useEffect(() => {
        let cancelled = false;

        const fetchProjects = async () => {
            const pageSize = 100;
            let pageNumber = 1;
            let totalPages = 1;
            const allProjects: ProjectOption[] = [];

            try {
                while (pageNumber <= totalPages) {
                    const response = await fetch(`/api/projects?page=${pageNumber}&limit=${pageSize}`, { credentials: 'same-origin' });
                    if (!response.ok) {
                        throw new Error('Failed to load projects');
                    }

                    const data = (await response.json()) as { projects?: ProjectOption[]; data?: ProjectOption[]; pagination?: { totalPages?: number } };
                    const batch = data.projects ?? data.data ?? [];
                    allProjects.push(...batch.map(project => ({ _id: project._id, name: project.name })));
                    totalPages = data.pagination?.totalPages ?? (batch.length < pageSize ? pageNumber : pageNumber + 1);
                    pageNumber += 1;
                }

                if (!cancelled) {
                    setProjectOptions(allProjects.sort((a, b) => a.name.localeCompare(b.name)));
                }
            } catch (error) {
                console.error('PersonItemsList project fetch failed', error);
            }
        };

        void fetchProjects();

        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        const handleItemsRefresh = () => {
            void fetchItems();
        };

        window.addEventListener('items:refresh', handleItemsRefresh);
        return () => window.removeEventListener('items:refresh', handleItemsRefresh);
    }, [fetchItems]);

    const handleStatusChange = useCallback(async (itemId: string, newStatus: ItemStatus) => {
        try {
            const response = await fetchWithCsrf(`/api/items/${itemId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: newStatus }),
            });

            if (!response.ok) {
                throw new Error('Failed to update status');
            }

            if (newStatus === 'done') {
                notifyGamificationChanged();
            }

            toast('Status updated', 'success');
            void fetchItems();
        } catch (error) {
            console.error('PersonItemsList status update failed', error);
            toast(error instanceof Error ? error.message : 'Failed to update status', 'error');
        }
    }, [fetchItems, toast]);

    function resetPage<T>(setter: (value: T) => void, value: T) {
        setter(value);
        setPage(1);
    }

    return (
        <section
            className="rounded-2xl p-5"
            style={{
                background: 'var(--oil-lowest)',
                border: '1px solid var(--gb-1)',
                boxShadow: 'var(--g-shadow-1)',
            }}
        >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-base font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                    Work items
                </h2>
                <div
                    className="flex rounded-xl p-0.5"
                    style={{ background: 'var(--oil-low)', border: '1px solid var(--gb-1)' }}
                >
                    {(['all', 'assigned', 'created'] as PeopleItemsTab[]).map(value => (
                        <button
                            key={value}
                            onClick={() => resetPage(setTab, value)}
                            className="rounded-lg px-3 py-1.5 text-xs font-medium"
                            style={
                                tab === value
                                    ? { background: 'var(--g-accent)', color: 'var(--g-on-primary)' }
                                    : { color: 'var(--g-on-surface-variant)' }
                            }
                        >
                            {value === 'all' ? 'All' : value === 'assigned' ? 'Assigned' : 'Created'}
                        </button>
                    ))}
                </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Select label="Period" value={period} onChange={value => resetPage(setPeriod, value as LeaderboardPeriod)} options={PERIODS} />
                <Select label="Project" value={projectId} onChange={value => resetPage(setProjectId, value)} options={[
                    { value: '', label: 'All projects' },
                    ...projectOptions.map(project => ({ value: project._id, label: project.name })),
                ]} />
                <Select label="Status" value={status} onChange={value => resetPage(setStatus, value as '' | ItemStatus)} options={STATUSES} />
                <Select label="Type" value={type} onChange={value => resetPage(setType, value as '' | ItemType)} options={TYPES} />
            </div>

            <div className="mt-5">
                {loading ? (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        {Array.from({ length: 4 }).map((_, index) => (
                            <div
                                key={index}
                                className="h-44 animate-pulse rounded-2xl"
                                style={{ background: 'var(--oil-high)' }}
                            />
                        ))}
                    </div>
                ) : !data || data.data.length === 0 ? (
                    <div
                        className="rounded-2xl border border-dashed py-10 text-center text-sm"
                        style={{ borderColor: 'var(--gb-1)', color: 'var(--g-outline)' }}
                    >
                        No items match these filters.
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        {data.data.map(item => {
                            const assignee = item.assigneeId ? data.assignees[item.assigneeId] : undefined;
                            return (
                                <ItemCard
                                    key={item._id}
                                    item={item}
                                    projectName={data.projectNames[item.projectId] || 'Unknown project'}
                                    assigneeName={assignee?.name}
                                    assigneeAvatar={assignee?.avatarUrl}
                                    assigneeSuspended={assignee?.suspended}
                                    onItemClick={setSelectedItem}
                                    onStatusChange={handleStatusChange}
                                />
                            );
                        })}
                    </div>
                )}
            </div>

            {data && data.totalPages > 1 && (
                <div className="mt-5 flex items-center justify-between text-sm">
                    <span style={{ color: 'var(--g-outline)' }}>
                        Page {data.page} of {data.totalPages}
                    </span>
                    <div className="flex gap-2">
                        <button
                            onClick={() => setPage(value => Math.max(1, value - 1))}
                            disabled={page <= 1}
                            className="rounded-xl px-3 py-1.5 disabled:opacity-50"
                            style={{ border: '1px solid var(--gb-1)', color: 'var(--g-on-surface-variant)' }}
                        >
                            Previous
                        </button>
                        <button
                            onClick={() => setPage(value => Math.min(data.totalPages, value + 1))}
                            disabled={page >= data.totalPages}
                            className="rounded-xl px-3 py-1.5 disabled:opacity-50"
                            style={{ border: '1px solid var(--gb-1)', color: 'var(--g-on-surface-variant)' }}
                        >
                            Next
                        </button>
                    </div>
                </div>
            )}

            {selectedItem && data && (
                <ItemDetailModal
                    item={selectedItem}
                    projectName={data.projectNames[selectedItem.projectId] || 'Unknown project'}
                    currentUserId={userId}
                    onClose={() => setSelectedItem(null)}
                    onUpdate={() => void fetchItems()}
                />
            )}
        </section>
    );
}

function Select({
    label,
    value,
    onChange,
    options,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    options: Array<{ value: string; label: string }>;
}) {
    return (
        <label className="text-xs font-medium" style={{ color: 'var(--g-outline)' }}>
            {label}
            <select
                value={value}
                onChange={event => onChange(event.target.value)}
                className="mt-1 w-full rounded-xl px-3 py-2 text-sm outline-none"
                style={{
                    background: 'var(--oil-low)',
                    border: '1px solid var(--gb-1)',
                    color: 'var(--g-on-surface)',
                }}
            >
                {options.map(option => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                ))}
            </select>
        </label>
    );
}
