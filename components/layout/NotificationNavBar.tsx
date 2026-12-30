'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Bell } from 'lucide-react';

type Summary = {
    activityUnread: number;
    chatUnread: number;
    meetingsSoon: number;
    total: number;
};

const empty: Summary = {
    activityUnread: 0,
    chatUnread: 0,
    meetingsSoon: 0,
    total: 0,
};

export function NotificationNavBar() {
    const [summary, setSummary] = useState<Summary>(empty);

    const refresh = useCallback(async () => {
        try {
            const res = await fetch('/api/notifications/summary', { credentials: 'same-origin' });
            if (!res.ok) return;
            const data = (await res.json()) as Summary;
            if (
                typeof data.activityUnread === 'number' &&
                typeof data.chatUnread === 'number' &&
                typeof data.meetingsSoon === 'number' &&
                typeof data.total === 'number'
            ) {
                setSummary(data);
            }
        } catch {
            /* ignore */
        }
    }, []);

    useEffect(() => {
        void refresh();
    }, [refresh]);

    useEffect(() => {
        const onRefresh = () => void refresh();
        window.addEventListener('activity:refresh', onRefresh);
        window.addEventListener('chat:message', onRefresh);
        window.addEventListener('notifications:refresh', onRefresh);
        const id = window.setInterval(() => void refresh(), 60_000);
        return () => {
            window.removeEventListener('activity:refresh', onRefresh);
            window.removeEventListener('chat:message', onRefresh);
            window.removeEventListener('notifications:refresh', onRefresh);
            window.clearInterval(id);
        };
    }, [refresh]);

    if (summary.total <= 0) {
        return null;
    }

    return (
        <div
            className="border-b border-blue-100 bg-gradient-to-r from-blue-50/95 to-indigo-50/90 px-3 py-2 dark:border-blue-900/40 dark:from-blue-950/50 dark:to-indigo-950/40 sm:px-6"
            role="region"
            aria-label="Notifications"
        >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs sm:text-sm">
                <span className="inline-flex items-center gap-1.5 font-semibold text-blue-900 dark:text-blue-100">
                    <Bell className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden />
                    Updates
                    <span className="rounded-full bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white sm:text-[11px]">
                        {summary.total > 99 ? '99+' : summary.total}
                    </span>
                </span>

                <span className="hidden h-4 w-px bg-blue-200 dark:bg-blue-800 sm:block" aria-hidden />

                {summary.activityUnread > 0 && (
                    <Link
                        href="/activity"
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-blue-800 transition-colors hover:bg-white/60 dark:text-blue-200 dark:hover:bg-blue-900/40"
                    >
                        <span className="text-blue-600 dark:text-blue-400">Activity</span>
                        <span className="tabular-nums text-blue-900 dark:text-blue-100">
                            {summary.activityUnread > 99 ? '99+' : summary.activityUnread}
                        </span>
                    </Link>
                )}

                {summary.chatUnread > 0 && (
                    <Link
                        href="/chat"
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-blue-800 transition-colors hover:bg-white/60 dark:text-blue-200 dark:hover:bg-blue-900/40"
                    >
                        <span className="text-blue-600 dark:text-blue-400">Messages</span>
                        <span className="tabular-nums text-blue-900 dark:text-blue-100">
                            {summary.chatUnread > 99 ? '99+' : summary.chatUnread}
                        </span>
                    </Link>
                )}

                {summary.meetingsSoon > 0 && (
                    <Link
                        href="/meetings"
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-blue-800 transition-colors hover:bg-white/60 dark:text-blue-200 dark:hover:bg-blue-900/40"
                    >
                        <span className="text-blue-600 dark:text-blue-400">Meetings (48h)</span>
                        <span className="tabular-nums text-blue-900 dark:text-blue-100">
                            {summary.meetingsSoon > 99 ? '99+' : summary.meetingsSoon}
                        </span>
                    </Link>
                )}
            </div>
        </div>
    );
}
