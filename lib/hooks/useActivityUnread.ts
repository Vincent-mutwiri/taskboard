'use client';

import { useCallback, useEffect, useState } from 'react';

export function useActivityUnread() {
    const [unreadCount, setUnreadCount] = useState(0);

    const refresh = useCallback(async () => {
        try {
            const res = await fetch('/api/activities?limit=1', { credentials: 'same-origin' });
            if (!res.ok) {
                return;
            }
            const data = (await res.json()) as { unreadCount?: number };
            if (typeof data.unreadCount === 'number') {
                setUnreadCount(data.unreadCount);
            }
        } catch {
            /* ignore */
        }
    }, []);

    useEffect(() => {
        void refresh();
    }, [refresh]);

    useEffect(() => {
        const id = window.setInterval(() => void refresh(), 45_000);
        const onRefresh = () => void refresh();
        window.addEventListener('activity:refresh', onRefresh);
        return () => {
            window.clearInterval(id);
            window.removeEventListener('activity:refresh', onRefresh);
        };
    }, [refresh]);

    return { unreadCount, refresh, setUnreadCount };
}
