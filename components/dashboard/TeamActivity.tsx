'use client';

import { useCallback, useEffect, useRef, useState, type JSX } from 'react';
import Link from 'next/link';
import type { Activity, ActivityType } from '@/lib/types/activity.types';
import type { UserDisplayInfo } from '@/lib/types/user.types';
import { useToast } from '@/components/providers/ToastProvider';

const PAGE_SIZE = 20;

interface TeamActivityProps {
    currentUserId: string;
}

/* ── Helpers ──────────────────────────────────────────────────────── */

function timeAgo(date: Date | string): string {
    const diff = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
    if (diff < 5) return 'just now';
    if (diff < 60) return `${diff}s ago`;
    const m = Math.floor(diff / 60);
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    const d = Math.floor(h / 24);
    if (d < 7) return `${d}d ago`;
    return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

const TYPE_META: Record<ActivityType, { icon: JSX.Element; bg: string; text: string }> = {
    item_created: { 
        icon: <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M5 12h14"/></svg>,
        bg: 'bg-blue-100 dark:bg-blue-900/50', 
        text: 'text-blue-600 dark:text-blue-300' 
    },
    item_updated: { 
        icon: <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>,
        bg: 'bg-gray-100 dark:bg-gray-800', 
        text: 'text-gray-600 dark:text-gray-300' 
    },
    item_deleted: { 
        icon: <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>,
        bg: 'bg-red-100 dark:bg-red-900/50', 
        text: 'text-red-600 dark:text-red-300' 
    },
    item_assigned: { 
        icon: <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>,
        bg: 'bg-purple-100 dark:bg-purple-900/50', 
        text: 'text-purple-600 dark:text-purple-300' 
    },
    comment_added: { 
        icon: <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>,
        bg: 'bg-sky-100 dark:bg-sky-900/50', 
        text: 'text-sky-700 dark:text-sky-300' 
    },
    item_status_changed: { 
        icon: <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>,
        bg: 'bg-yellow-100 dark:bg-yellow-900/50', 
        text: 'text-yellow-700 dark:text-yellow-300' 
    },
    project_created: { 
        icon: <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>,
        bg: 'bg-indigo-100 dark:bg-indigo-900/50', 
        text: 'text-indigo-600 dark:text-indigo-300' 
    },
    project_updated: { 
        icon: <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>,
        bg: 'bg-gray-100 dark:bg-gray-800', 
        text: 'text-gray-600 dark:text-gray-300' 
    },
    project_deleted: { 
        icon: <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>,
        bg: 'bg-red-100 dark:bg-red-900/50', 
        text: 'text-red-600 dark:text-red-300' 
    },
    project_archived: { 
        icon: <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><line x1="10" y1="12" x2="14" y2="12"/></svg>,
        bg: 'bg-amber-100 dark:bg-amber-900/50', 
        text: 'text-amber-600 dark:text-amber-300' 
    },
    project_restored: { 
        icon: <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>,
        bg: 'bg-green-100 dark:bg-green-900/50', 
        text: 'text-green-600 dark:text-green-300' 
    },
    deletion_requested: { 
        icon: <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>,
        bg: 'bg-red-100 dark:bg-red-900/50', 
        text: 'text-red-600 dark:text-red-300' 
    },
    deletion_approved: { 
        icon: <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>,
        bg: 'bg-green-100 dark:bg-green-900/50', 
        text: 'text-green-600 dark:text-green-300' 
    },
    deletion_denied: { 
        icon: <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>,
        bg: 'bg-orange-100 dark:bg-orange-900/50', 
        text: 'text-orange-600 dark:text-orange-300' 
    },
    resource_uploaded: { 
        icon: <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>,
        bg: 'bg-teal-100 dark:bg-teal-900/50', 
        text: 'text-teal-600 dark:text-teal-300' 
    },
    doc_created: {
        icon: <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/></svg>,
        bg: 'bg-emerald-100 dark:bg-emerald-900/50',
        text: 'text-emerald-600 dark:text-emerald-300'
    },
    doc_updated: {
        icon: <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>,
        bg: 'bg-gray-100 dark:bg-gray-800',
        text: 'text-gray-600 dark:text-gray-300'
    },
    doc_moved: {
        icon: <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>,
        bg: 'bg-sky-100 dark:bg-sky-900/50',
        text: 'text-sky-700 dark:text-sky-300'
    },
    doc_deleted: {
        icon: <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>,
        bg: 'bg-red-100 dark:bg-red-900/50',
        text: 'text-red-600 dark:text-red-300'
    },
    docs_reorganized: {
        icon: <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>,
        bg: 'bg-violet-100 dark:bg-violet-900/50',
        text: 'text-violet-600 dark:text-violet-300'
    },
};

function isDoneEvent(a: Activity) {
    return a.type === 'item_status_changed' && a.meta?.to === 'done';
}

function getActivityHref(activity: Activity): string | null {
    if (activity.meta?.docHref) {
        return activity.meta.docHref;
    }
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

function getReadableTitle(activity: Activity, currentUserId: string, actorName?: string): string {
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

/* ── Small actor avatar ───────────────────────────────────────────── */
function MiniAvatar({ user }: { user?: UserDisplayInfo }) {
    if (!user) {
        return (
            <div className="h-5 w-5 rounded-full bg-gray-300 dark:bg-gray-700 flex items-center justify-center text-[10px] text-gray-500 flex-shrink-0">
                ?
            </div>
        );
    }
    if (user.avatarUrl) {
        return (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.avatarUrl} alt={user.name} className={`h-5 w-5 rounded-full object-cover flex-shrink-0 ${user.suspended ? 'grayscale opacity-60' : ''}`} />
        );
    }
    return (
        <div className={`h-5 w-5 rounded-full flex items-center justify-center text-[10px] text-white font-semibold flex-shrink-0 ${user.suspended ? 'bg-gray-400 opacity-70 dark:bg-gray-700' : 'bg-blue-600'}`}>
            {user.name.charAt(0).toUpperCase()}
        </div>
    );
}

/* ── Main component ───────────────────────────────────────────────── */
export function TeamActivity({ currentUserId }: TeamActivityProps) {
    const toast = useToast();
    const [activities, setActivities] = useState<Activity[]>([]);
    const [users, setUsers] = useState<Record<string, UserDisplayInfo>>({});
    const [loading, setLoading] = useState(true);
    const [newBadge, setNewBadge] = useState(0);
    const [total, setTotal] = useState(0);
    const usersRef = useRef(users);
    usersRef.current = users;

    const loadActivities = useCallback(async () => {
        setLoading(true);
        try {
            // Load more to filter on client side for today only
            const res = await fetch(
                `/api/activities?limit=50&skip=0`,
                { credentials: 'same-origin' }
            );
            if (!res.ok) return;
            const data = (await res.json()) as { activities?: Activity[]; total?: number };
            
            // Filter to only today's activities and limit to 3
            const now = new Date();
            const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            const todayActivities = (data.activities ?? [])
                .filter(a => new Date(a.createdAt) >= todayStart)
                .slice(0, 3);
            
            setActivities(todayActivities);
            setTotal(data.total ?? 0);
        } catch (e) {
            console.error('TeamActivity: failed to load', e);
        } finally {
            setLoading(false);
        }
    }, []);

    /* Fetch users once for name/avatar resolution */
    useEffect(() => {
        fetch('/api/users?includeSuspended=true', { credentials: 'same-origin' })
            .then(r => r.json())
            .then((d: { users?: UserDisplayInfo[] }) => {
                const map: Record<string, UserDisplayInfo> = {};
                (d.users ?? []).forEach(u => { map[u._id] = u; });
                setUsers(map);
            })
            .catch(console.error);
    }, []);

    useEffect(() => { void loadActivities(); }, [loadActivities]);

    /* Auto-poll every 60 s as a fallback when WebSocket is unavailable */
    useEffect(() => {
        const id = window.setInterval(() => {
            void (async () => {
                try {
                    const res = await fetch(
                        `/api/activities?limit=50&skip=0`,
                        { credentials: 'same-origin' }
                    );
                    if (!res.ok) return;
                    const data = (await res.json()) as { activities?: Activity[]; total?: number };
                    
                    // Filter to only today's activities and limit to 3
                    const now = new Date();
                    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                    const todayActivities = (data.activities ?? [])
                        .filter(a => new Date(a.createdAt) >= todayStart)
                        .slice(0, 3);
                    
                    setActivities(todayActivities);
                    setTotal(data.total ?? 0);
                } catch { /* silent */ }
            })();
        }, 60_000);
        return () => window.clearInterval(id);
    }, []);

    /* Real-time: window events dispatched by ActivityRealtimeProvider */
    useEffect(() => {
        const onNew = (e: Event) => {
            const activity = (e as CustomEvent<Activity>).detail;
            if (!activity) return;

            setActivities(prev => {
                if (prev.some(a => a._id === activity._id)) return prev;
                
                // Only add if from today
                const now = new Date();
                const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                if (new Date(activity.createdAt) < todayStart) return prev;
                
                return [activity, ...prev].slice(0, 3);
            });
            setTotal(t => t + 1);

            if (activity.actorUserId !== currentUserId) {
                const actor = usersRef.current[activity.actorUserId];
                
                // If actor not found, fetch user data
                if (!actor) {
                    fetch('/api/users?includeSuspended=true', { credentials: 'same-origin' })
                        .then(r => r.json())
                        .then((d: { users?: UserDisplayInfo[] }) => {
                            const map: Record<string, UserDisplayInfo> = {};
                            (d.users ?? []).forEach(u => { map[u._id] = u; });
                            setUsers(prev => ({ ...prev, ...map }));
                        })
                        .catch(console.error);
                }
                
                const name = actor?.name ?? 'A team member';

                let msg = `${name}: ${activity.title}`;
                if (isDoneEvent(activity)) {
                    msg = `🎉 ${name} completed a task`;
                } else if (activity.type === 'item_created') {
                    msg = `${name} created a new ${activity.title.toLowerCase().startsWith('bug') ? 'bug' : 'task'}`;
                } else if (activity.type === 'item_assigned') {
                    msg = `${name} assigned a task`;
                }

                toast(msg, 'info');
                setNewBadge(n => n + 1);
            }
        };

        window.addEventListener('activity:new', onNew as EventListener);
        return () => window.removeEventListener('activity:new', onNew as EventListener);
    }, [currentUserId, toast]);

    const handleRefresh = () => {
        setNewBadge(0);
        void loadActivities();
    };

    /* ── Render ─────────────────────────────────────────────────── */
    return (
        <div 
            className="panel rounded-lg overflow-hidden"
            style={{
                background: 'var(--oil-lowest)',
                border: '1px solid var(--gb-1)',
                boxShadow: 'var(--g-shadow-1)',
            }}
        >
            {/* Header */}
            <div 
                className="flex items-center justify-between px-4 py-3"
                style={{ borderBottom: '1px solid var(--gb-1)' }}
            >
                <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[20px]" style={{ color: 'var(--g-on-surface)' }}>
                        group
                    </span>
                    <h3 className="text-[14.5px] font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                        Recent activity
                    </h3>
                    <span 
                        className="text-[11px] px-2 py-0.5 rounded-full"
                        style={{ 
                            background: 'var(--oil-low)', 
                            color: 'var(--g-outline)',
                            fontFamily: 'var(--font-jetbrains), monospace'
                        }}
                    >
                        Today
                    </span>
                    {newBadge > 0 && (
                        <span
                            className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                            style={{ background: 'rgba(255,255,255,0.12)', color: '#ffffff' }}
                        >
                            {newBadge}
                        </span>
                    )}
                </div>
                <button
                    onClick={handleRefresh}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[12px] font-medium transition-all hover:scale-105 active:scale-95"
                    style={{ 
                        background: 'var(--oil-low)', 
                        border: '1px solid var(--gb-1)',
                        color: 'var(--g-on-surface-variant)'
                    }}
                    title="Refresh"
                >
                    <span className="material-symbols-outlined text-[16px]">refresh</span>
                    <span className="hidden sm:inline">Refresh</span>
                </button>
            </div>

            {/* Feed */}
            <div style={{ maxHeight: '380px', overflowY: 'auto' }}>
                {loading ? (
                    <div className="flex justify-center py-10">
                        <div 
                            className="h-6 w-6 animate-spin rounded-full"
                            style={{ 
                                border: '2px solid var(--oil-highest)',
                                borderTopColor: 'var(--g-accent)',
                            }}
                        />
                    </div>
                ) : activities.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 px-4">
                        <span
                            className="material-symbols-outlined text-[48px] mb-3"
                            style={{ color: 'var(--g-outline)' }}
                        >
                            event_busy
                        </span>
                        <p className="text-[13px] text-center" style={{ color: 'var(--g-on-surface-variant)' }}>
                            No activity today yet
                        </p>
                    </div>
                ) : (
                    <div className="space-y-0">
                        {activities.map(a => {
                            const actor = users[a.actorUserId];
                            const isMe = a.actorUserId === currentUserId;
                            const meta = TYPE_META[a.type] ?? TYPE_META.item_updated;
                            const done = isDoneEvent(a);
                            const href = getActivityHref(a) ?? '/activity';
                            const readableTitle = getReadableTitle(a, currentUserId, actor?.name);
                            const actorSuspended = actor?.suspended === true;

                            return (
                                <Link
                                    key={a._id}
                                    href={href}
                                    className="flex gap-3 px-4 py-3 transition-colors"
                                    style={{
                                        background: done ? 'rgba(0,255,100,0.05)' : 'transparent',
                                        borderBottom: '1px solid var(--gb-1)',
                                    }}
                                    onMouseEnter={(e) => {
                                        e.currentTarget.style.background = done ? 'rgba(0,255,100,0.08)' : 'var(--oil-high)';
                                    }}
                                    onMouseLeave={(e) => {
                                        e.currentTarget.style.background = done ? 'rgba(0,255,100,0.05)' : 'transparent';
                                    }}
                                >
                                    <div 
                                        className={`mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-sm ${meta.bg} ${meta.text}`}
                                        style={{
                                            border: done ? '2px solid rgba(0,255,100,0.4)' : 'none',
                                        }}
                                    >
                                        {done ? (
                                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
                                                <polyline points="22 4 12 14.01 9 11.01"/>
                                            </svg>
                                        ) : meta.icon}
                                    </div>

                                    <div className="min-w-0 flex-1">
                                        <div className="mb-0.5 flex items-center gap-1.5">
                                            <MiniAvatar user={actor} />
                                            <span 
                                                className={`text-xs font-semibold ${actorSuspended ? 'line-through opacity-60' : ''}`}
                                                style={{ color: actorSuspended ? 'var(--g-on-surface-variant)' : 'var(--g-on-surface)' }}
                                            >
                                                {isMe ? 'You' : (actor?.name ?? 'Team member')}
                                            </span>
                                            {actorSuspended && (
                                                <span 
                                                    className="text-[10px]"
                                                    style={{ color: 'var(--g-on-surface-variant)' }}
                                                >
                                                    suspended
                                                </span>
                                            )}
                                            <span 
                                                className="ml-auto flex-shrink-0 text-[11px]"
                                                style={{ 
                                                    color: 'var(--g-on-surface-variant)',
                                                    fontFamily: "var(--font-jetbrains), monospace",
                                                }}
                                            >
                                                {timeAgo(a.createdAt)}
                                            </span>
                                        </div>

                                        <p 
                                            className="text-[13px] leading-snug"
                                            style={{ color: 'var(--g-on-surface-variant)' }}
                                        >
                                            {readableTitle}
                                        </p>

                                        {a.meta?.projectName && (
                                            <p 
                                                className="mt-0.5 text-[11px]"
                                                style={{ 
                                                    color: 'var(--g-outline)',
                                                    fontFamily: "var(--font-jetbrains), monospace",
                                                }}
                                            >
                                                {a.meta.projectName}
                                            </p>
                                        )}
                                    </div>
                                </Link>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* View All Button */}
            {!loading && activities.length > 0 && (
                <div 
                    className="px-4 py-3 text-center"
                    style={{ borderTop: '1px solid var(--gb-1)' }}
                >
                    <Link
                        href="/activity"
                        className="inline-flex items-center gap-2 px-4 py-2 text-[13px] font-medium rounded-md transition-all hover:scale-105 active:scale-95"
                        style={{ 
                            background: 'var(--oil-low)',
                            border: '1px solid var(--gb-1)',
                            color: 'var(--g-secondary)'
                        }}
                    >
                        <span>View all activity</span>
                        <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                    </Link>
                </div>
            )}
        </div>
    );
}
