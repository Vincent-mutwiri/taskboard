'use client';

import type { Activity } from '@/lib/types/activity.types';
import type { UserDisplayInfo } from '@/lib/types/user.types';
import { fetchWithCsrf } from '@/lib/utils/client-fetch';
import { useToast } from '@/components/providers/ToastProvider';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

interface ActivityFeedClientProps {
    initialActivities: Activity[];
    initialUnreadCount: number;
    currentUserId: string;
}

function MiniAvatar({ user }: { user?: Pick<UserDisplayInfo, 'name' | 'avatarUrl' | 'suspended'> }) {
    if (!user) {
        return (
            <div className="h-9 w-9 flex-shrink-0 rounded-full bg-gray-300 dark:bg-gray-600" aria-hidden />
        );
    }
    if (user.avatarUrl) {
        return (
            // eslint-disable-next-line @next/next/no-img-element
            <img
                src={user.avatarUrl}
                alt=""
                className={`h-9 w-9 flex-shrink-0 rounded-full object-cover ${user.suspended ? 'grayscale opacity-60' : ''}`}
            />
        );
    }
    return (
        <div className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white ${user.suspended ? 'bg-gray-400 opacity-70 dark:bg-gray-700' : 'bg-blue-600'}`}>
            {user.name.charAt(0).toUpperCase()}
        </div>
    );
}

function getActivityHref(activity: Activity): string | null {
    if (activity.type === 'item_assigned' && activity.projectId) {
        return `/projects/${encodeURIComponent(activity.projectId)}`;
    }
    if (activity.itemId) {
        const params = new URLSearchParams({ itemId: activity.itemId });
        if (activity.type === 'item_assigned') {
            params.set('tab', 'assigned');
        }
        return `/dashboard?${params.toString()}`;
    }
    if (activity.projectId) {
        return `/projects/${encodeURIComponent(activity.projectId)}`;
    }
    return null;
}

function getReadableTitle(
    activity: Activity,
    currentUserId: string,
    actorName?: string
): string {
    if (activity.type !== 'item_assigned') {
        return activity.title;
    }

    const assigneeId = activity.meta?.assigneeId;
    const assigneeName = activity.meta?.assigneeName ?? 'a teammate';
    const assignerName = actorName ?? 'Someone';

    if (activity.actorUserId === currentUserId) {
        return `You assigned this task to ${assigneeName}`;
    }

    if (assigneeId === currentUserId) {
        return `${assignerName} assigned this task to you`;
    }

    return activity.title;
}

export function ActivityFeedClient({ initialActivities, initialUnreadCount, currentUserId }: ActivityFeedClientProps) {
    const toast = useToast();
    const [activities, setActivities] = useState<Activity[]>(initialActivities);
    const [unreadCount, setUnreadCount] = useState(initialUnreadCount);
    const [loading, setLoading] = useState(false);
    const [usersById, setUsersById] = useState<Record<string, Pick<UserDisplayInfo, 'name' | 'avatarUrl' | 'suspended'>>>({});

    useEffect(() => {
        fetch('/api/users?includeSuspended=true', { credentials: 'same-origin' })
            .then(r => r.json())
            .then((d: { users?: UserDisplayInfo[] }) => {
                const map: Record<string, Pick<UserDisplayInfo, 'name' | 'avatarUrl' | 'suspended'>> = {};
                (d.users ?? []).forEach(u => {
                    map[u._id] = { name: u.name, avatarUrl: u.avatarUrl, suspended: u.suspended };
                });
                setUsersById(map);
            })
            .catch(() => {});
    }, []);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetch('/api/activities?limit=60', { credentials: 'same-origin' });
            if (!res.ok) {
                throw new Error('Failed to load activity');
            }
            const data = (await res.json()) as { activities: Activity[]; unreadCount: number };
            setActivities(data.activities);
            setUnreadCount(data.unreadCount);
        } catch (e) {
            toast(e instanceof Error ? e.message : 'Failed to load', 'error');
        } finally {
            setLoading(false);
        }
    }, [toast]);

    useEffect(() => {
        const onNew = (e: Event) => {
            const a = (e as CustomEvent<Activity>).detail;
            if (!a) {
                return;
            }
            setActivities(prev => {
                if (prev.some(x => x._id === a._id)) {
                    return prev;
                }
                return [a, ...prev];
            });
        };
        const onRefresh = () => void load();
        window.addEventListener('activity:new', onNew as EventListener);
        window.addEventListener('activity:refresh', onRefresh);
        return () => {
            window.removeEventListener('activity:new', onNew as EventListener);
            window.removeEventListener('activity:refresh', onRefresh);
        };
    }, [load]);

    const markAllRead = async () => {
        try {
            const res = await fetchWithCsrf('/api/activities/mark-read', { method: 'POST' });
            if (!res.ok) {
                throw new Error('Could not update read state');
            }
            setUnreadCount(0);
            toast('Marked all as read', 'success');
            window.dispatchEvent(new CustomEvent('activity:refresh'));
        } catch (e) {
            toast(e instanceof Error ? e.message : 'Failed', 'error');
        }
    };

    const typeLabel = (t: Activity['type']) =>
        t
            .replace(/_/g, ' ')
            .replace(/\b\w/g, c => c.toUpperCase());

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <p className="text-sm text-gray-600 dark:text-gray-400">
                    {unreadCount > 0 ? (
                        <span>
                            <span className="font-medium text-gray-900 dark:text-white">{unreadCount}</span> unread
                        </span>
                    ) : (
                        <span>You&apos;re all caught up.</span>
                    )}
                </p>
                <div className="flex gap-2">
                    <button
                        type="button"
                        onClick={() => void load()}
                        disabled={loading}
                        className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm dark:border-gray-600 dark:bg-gray-900"
                    >
                        {loading ? 'Refreshing…' : 'Refresh'}
                    </button>
                    <button
                        type="button"
                        onClick={() => void markAllRead()}
                        disabled={unreadCount === 0}
                        className="rounded-md bg-blue-600 px-3 py-1.5 text-sm text-white disabled:opacity-50"
                    >
                        Mark all read
                    </button>
                </div>
            </div>

            <ul className="divide-y divide-gray-200 overflow-hidden rounded-lg border border-gray-200 bg-white dark:divide-gray-800 dark:border-gray-800 dark:bg-gray-900/50">
                {activities.length === 0 ? (
                    <li className="px-4 py-12 text-center text-sm text-gray-500 dark:text-gray-400">
                        No activity yet. Create projects, tasks, or upload resources to see updates here.
                    </li>
                ) : (
                    activities.map(a => {
                        const actor = usersById[a.actorUserId];
                        const actorSuspended = actor?.suspended === true;
                        const href = getActivityHref(a);
                        const readableTitle = getReadableTitle(a, currentUserId, actor?.name);
                        return (
                            <li key={a._id}>
                                <Link
                                    href={href ?? '/activity'}
                                    className="block px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-800/60"
                                >
                                    <div className="flex gap-3">
                                    <MiniAvatar user={actor} />
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                            <span className={`text-sm font-semibold ${actorSuspended ? 'text-gray-500 line-through dark:text-gray-400' : 'text-gray-900 dark:text-white'}`}>
                                                {actor?.name ?? 'Someone'}
                                            </span>
                                            {actorSuspended && (
                                                <span className="text-xs text-gray-500 dark:text-gray-400">suspended</span>
                                            )}
                                            <span className="text-xs text-gray-500 dark:text-gray-400">
                                                {typeLabel(a.type)} ·{' '}
                                                {new Date(a.createdAt).toLocaleString(undefined, {
                                                    dateStyle: 'medium',
                                                    timeStyle: 'short',
                                                })}
                                            </span>
                                        </div>
                                        <p className="mt-1 text-sm font-medium text-gray-800 dark:text-gray-100">
                                            {readableTitle}
                                        </p>
                                        {a.body && (
                                            <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">{a.body}</p>
                                        )}
                                        <div className="mt-2 flex flex-wrap gap-2 text-xs">
                                            {a.projectId && (
                                                <span className="text-blue-600 dark:text-blue-400">
                                                    Project
                                                </span>
                                            )}
                                            {a.itemId && (
                                                <span className="text-blue-600 dark:text-blue-400">
                                                    Work item
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    </div>
                                </Link>
                            </li>
                        );
                    })
                )}
            </ul>
        </div>
    );
}
