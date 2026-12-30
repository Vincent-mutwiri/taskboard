'use client';

import { useActivityRealtime } from '@/lib/hooks/useActivityRealtime';

/**
 * Keeps a WebSocket connection open on all dashboard routes so activity badges update in realtime.
 */
export function ActivityRealtimeProvider({ children }: { children: React.ReactNode }) {
    useActivityRealtime(() => {
        /* events handled inside hook via activity:refresh */
    });
    return <>{children}</>;
}
