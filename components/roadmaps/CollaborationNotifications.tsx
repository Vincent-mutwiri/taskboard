'use client';

import { useEffect, useRef } from 'react';

interface CollaborationNotificationsProps {
    roadmapId: string;
    lastKnownUpdatedAt: string; // ISO string
    onChangeDetected: () => void;
}

const POLL_INTERVAL_MS = 5000;

/**
 * Polls the sync-status endpoint every 5 seconds and fires onChangeDetected
 * when the roadmap has been updated by someone else.
 *
 * This is a renderless component — it returns null and manages its own interval.
 */
export function CollaborationNotifications({
    roadmapId,
    lastKnownUpdatedAt,
    onChangeDetected,
}: CollaborationNotificationsProps) {
    const lastKnownRef = useRef(lastKnownUpdatedAt);
    const onChangeRef = useRef(onChangeDetected);

    // Keep refs up to date without re-subscribing the effect
    useEffect(() => { lastKnownRef.current = lastKnownUpdatedAt; }, [lastKnownUpdatedAt]);
    useEffect(() => { onChangeRef.current = onChangeDetected; }, [onChangeDetected]);

    useEffect(() => {
        let active = true;

        async function poll() {
            if (!active) return;
            try {
                const url = `/api/roadmaps/${roadmapId}/sync-status?lastSyncedAt=${encodeURIComponent(lastKnownRef.current)}`;
                const res = await fetch(url);
                if (!res.ok || !active) return;
                const data = await res.json();
                if (data.hasChanges && active) {
                    lastKnownRef.current = data.updatedAt;
                    onChangeRef.current();
                }
            } catch {
                // Network errors are silently ignored
            }
        }

        const id = setInterval(poll, POLL_INTERVAL_MS);
        return () => {
            active = false;
            clearInterval(id);
        };
    }, [roadmapId]);

    return null;
}
