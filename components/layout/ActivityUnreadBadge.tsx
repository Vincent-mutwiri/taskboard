'use client';

import { useActivityUnread } from '@/lib/hooks/useActivityUnread';

/** Red pill count for unread activity (sidebar / header). */
export function ActivityUnreadBadge() {
    const { unreadCount } = useActivityUnread();

    if (unreadCount <= 0) {
        return null;
    }

    return (
        <span className="ml-2 inline-flex min-w-[1.25rem] justify-center rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
        </span>
    );
}
