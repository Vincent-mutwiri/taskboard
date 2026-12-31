'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { formatDistanceToNow } from 'date-fns';
import type { Activity } from '@/lib/types/activity.types';
import type { UserDisplayInfo } from '@/lib/types/user.types';

interface NotificationDropdownProps {
    total: number;
}

interface ApiResponse {
    activities: Activity[];
    unreadCount: number;
    lastReadActivityAt: Date | null;
}

export function NotificationDropdown({ total }: NotificationDropdownProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [activities, setActivities] = useState<Activity[]>([]);
    const [users, setUsers] = useState<Record<string, Pick<UserDisplayInfo, 'name' | 'avatarUrl' | 'suspended'>>>({});
    const [lastReadActivityAt, setLastReadActivityAt] = useState<Date | null>(null);
    const [loading, setLoading] = useState(false);
    const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    // Load users
    useEffect(() => {
        fetch('/api/users?includeSuspended=true', { credentials: 'same-origin' })
            .then(r => r.json())
            .then((d: { users?: UserDisplayInfo[] }) => {
                const map: Record<string, Pick<UserDisplayInfo, 'name' | 'avatarUrl' | 'suspended'>> = {};
                (d.users ?? []).forEach(u => {
                    map[u._id] = { name: u.name, avatarUrl: u.avatarUrl, suspended: u.suspended };
                });
                setUsers(map);
            })
            .catch(() => {});
    }, []);

    // Load activities when dropdown opens
    const loadActivities = useCallback(async () => {
        if (hasLoadedOnce) return; // Only load once
        
        setLoading(true);
        try {
            const res = await fetch('/api/activities?limit=10', { credentials: 'same-origin' });
            if (res.ok) {
                const data = await res.json() as ApiResponse;
                setActivities(data.activities || []);
                setLastReadActivityAt(data.lastReadActivityAt);
                setHasLoadedOnce(true);
            }
        } catch (error) {
            console.error('Failed to load activities:', error);
        } finally {
            setLoading(false);
        }
    }, [hasLoadedOnce]);

    // Load when opened
    useEffect(() => {
        if (isOpen && !hasLoadedOnce) {
            void loadActivities();
        }
    }, [isOpen, hasLoadedOnce, loadActivities]);

    // Close on outside click
    useEffect(() => {
        if (!isOpen) return;
        
        const handleClickOutside = (e: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
                setIsOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isOpen]);

    // Close on escape
    useEffect(() => {
        if (!isOpen) return;
        
        const handleEscape = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setIsOpen(false);
        };

        document.addEventListener('keydown', handleEscape);
        return () => document.removeEventListener('keydown', handleEscape);
    }, [isOpen]);

    const getActivityIcon = (type: string) => {
        switch (type) {
            case 'item_created': return 'add_circle';
            case 'item_updated': return 'edit';
            case 'item_status_changed': return 'sync_alt';
            case 'item_assigned': return 'person_add';
            case 'comment_added': return 'comment';
            case 'project_created': return 'folder';
            case 'meeting_created': return 'event';
            default: return 'notifications';
        }
    };

    const getActivityColor = (type: string) => {
        switch (type) {
            case 'item_created': return 'text-green-500';
            case 'item_updated': return 'text-blue-500';
            case 'item_status_changed': return 'text-purple-500';
            case 'item_assigned': return 'text-orange-500';
            case 'comment_added': return 'text-indigo-500';
            default: return 'text-gray-500';
        }
    };

    const getActivityHref = (activity: Activity): string => {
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
        return '/activity';
    };

    const isUnread = (activity: Activity): boolean => {
        if (!lastReadActivityAt) return true;
        return new Date(activity.createdAt) > new Date(lastReadActivityAt);
    };

    // Filter to show only top 5 unread, or top 5 if no unread
    const displayActivities = activities.length > 0 
        ? activities.filter(isUnread).slice(0, 5)
        : [];
    
    const showingUnread = displayActivities.length > 0;
    const fallbackActivities = !showingUnread ? activities.slice(0, 5) : [];
    const finalActivities = showingUnread ? displayActivities : fallbackActivities;

    return (
        <div ref={dropdownRef} className="relative">
            {/* Bell Button */}
            <button
                onClick={() => setIsOpen(!isOpen)}
                className="relative flex h-9 w-9 items-center justify-center rounded-full transition-all"
                style={{
                    background: 'var(--gf-2)',
                    border: '1px solid var(--gb-1)',
                    color: 'var(--g-on-surface-variant)',
                }}
                aria-label="Notifications"
                aria-expanded={isOpen}
            >
                <span className="material-symbols-outlined text-[20px] leading-none select-none">notifications</span>
                {total > 0 && (
                    <span
                        className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold"
                        style={{ background: '#ffffff', color: 'var(--g-on-primary)' }}
                    >
                        {total > 9 ? '9+' : total}
                    </span>
                )}
            </button>

            {/* Dropdown Panel */}
            {isOpen && (
                <div
                    className="fixed sm:absolute left-4 right-4 sm:left-auto sm:right-0 top-[70px] sm:top-full sm:mt-2 rounded-lg shadow-2xl z-50 max-w-[400px] sm:w-[400px] mx-auto sm:mx-0"
                    style={{
                        background: 'var(--oil-lowest)',
                        border: '1px solid var(--gb-1)',
                        maxHeight: '80vh',
                        display: 'flex',
                        flexDirection: 'column',
                    }}
                >
                    {/* Header */}
                    <div
                        className="flex items-center justify-between px-4 py-3"
                        style={{ borderBottom: '1px solid var(--gb-1)' }}
                    >
                        <div className="flex items-center gap-2">
                            <span className="material-symbols-outlined text-[20px]" style={{ color: 'var(--g-on-surface)' }}>
                                notifications
                            </span>
                            <h3 className="font-semibold text-[14px]" style={{ color: 'var(--g-on-surface)' }}>
                                {showingUnread ? 'Unread' : 'Recent'}
                            </h3>
                            {total > 0 && (
                                <span
                                    className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                                    style={{ background: 'rgba(255,255,255,0.12)', color: '#ffffff' }}
                                >
                                    {total}
                                </span>
                            )}
                        </div>
                        <Link
                            href="/activity"
                            onClick={() => setIsOpen(false)}
                            className="text-[12px] font-medium transition-colors"
                            style={{ color: 'var(--g-secondary)' }}
                        >
                            View all
                        </Link>
                    </div>

                    {/* Content */}
                    <div className="overflow-y-auto flex-1" style={{ maxHeight: 'calc(80vh - 60px)' }}>
                        {loading && !hasLoadedOnce ? (
                            // Skeleton loading
                            <div className="space-y-0">
                                {[1, 2, 3, 4, 5].map((i) => (
                                    <div
                                        key={i}
                                        className="flex gap-3 px-4 py-3 animate-pulse"
                                        style={{ borderBottom: '1px solid var(--gb-1)' }}
                                    >
                                        <div
                                            className="w-9 h-9 rounded-full shrink-0"
                                            style={{ background: 'var(--oil-low)' }}
                                        />
                                        <div className="flex-1 space-y-2">
                                            <div
                                                className="h-3 rounded"
                                                style={{ background: 'var(--oil-low)', width: '70%' }}
                                            />
                                            <div
                                                className="h-3 rounded"
                                                style={{ background: 'var(--oil-low)', width: '90%' }}
                                            />
                                            <div
                                                className="h-2 rounded"
                                                style={{ background: 'var(--oil-low)', width: '50%' }}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : finalActivities.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-12 px-4">
                                <span
                                    className="material-symbols-outlined text-[48px] mb-3"
                                    style={{ color: 'var(--g-outline)' }}
                                >
                                    notifications_off
                                </span>
                                <p className="text-[13px] text-center" style={{ color: 'var(--g-on-surface-variant)' }}>
                                    No notifications yet
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-0">
                                {finalActivities.map((activity) => {
                                    const actor = users[activity.actorUserId];
                                    const isActivityUnread = isUnread(activity);
                                    
                                    return (
                                        <Link
                                            key={activity._id}
                                            href={getActivityHref(activity)}
                                            onClick={() => setIsOpen(false)}
                                            className="flex gap-3 px-4 py-3 transition-colors hover:bg-opacity-50"
                                            style={{
                                                borderBottom: '1px solid var(--gb-1)',
                                                background: isActivityUnread ? 'var(--oil-low)' : 'transparent',
                                            }}
                                        >
                                            {/* User Avatar */}
                                            {actor?.avatarUrl ? (
                                                // eslint-disable-next-line @next/next/no-img-element
                                                <img
                                                    src={actor.avatarUrl}
                                                    alt=""
                                                    className="h-9 w-9 rounded-full object-cover shrink-0"
                                                />
                                            ) : (
                                                <div
                                                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white"
                                                    style={{ background: '#ffffff', color: 'var(--g-on-primary)' }}
                                                >
                                                    {actor?.name?.charAt(0).toUpperCase() ?? '?'}
                                                </div>
                                            )}
                                            
                                            {/* Content */}
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-baseline gap-2 mb-1">
                                                    <span
                                                        className="font-semibold text-[13px]"
                                                        style={{ color: 'var(--g-on-surface)' }}
                                                    >
                                                        {actor?.name ?? 'Someone'}
                                                    </span>
                                                    <span
                                                        className={`text-[11px] ${getActivityColor(activity.type)}`}
                                                    >
                                                        <span className="material-symbols-outlined text-[14px] align-middle">
                                                            {getActivityIcon(activity.type)}
                                                        </span>
                                                    </span>
                                                </div>
                                                <p
                                                    className="text-[13px] leading-relaxed mb-1"
                                                    style={{ color: 'var(--g-on-surface-variant)' }}
                                                >
                                                    {activity.title}
                                                </p>
                                                <p
                                                    className="text-[11px]"
                                                    style={{ color: 'var(--g-outline)' }}
                                                >
                                                    {formatDistanceToNow(new Date(activity.createdAt), { addSuffix: true })}
                                                </p>
                                            </div>
                                            
                                            {/* Unread indicator */}
                                            {isActivityUnread && (
                                                <span
                                                    className="w-2 h-2 rounded-full shrink-0 mt-2"
                                                    style={{ background: '#ffffff' }}
                                                />
                                            )}
                                        </Link>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Footer */}
                    {finalActivities.length > 0 && (
                        <div
                            className="px-4 py-3 text-center"
                            style={{ borderTop: '1px solid var(--gb-1)' }}
                        >
                            <Link
                                href="/activity"
                                onClick={() => setIsOpen(false)}
                                className="text-[13px] font-medium transition-colors"
                                style={{ color: 'var(--g-secondary)' }}
                            >
                                View all activity →
                            </Link>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
