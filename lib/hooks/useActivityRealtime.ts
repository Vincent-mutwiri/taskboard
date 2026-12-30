'use client';

import type { Activity } from '@/lib/types/activity.types';
import { useEffect, useRef } from 'react';

/**
 * Connects to /ws (custom server) for push activity events.
 * Falls back silently if token or WebSocket is unavailable.
 */
export function useActivityRealtime(onActivity: (a: Activity) => void) {
    const cb = useRef(onActivity);
    cb.current = onActivity;

    useEffect(() => {
        let ws: WebSocket | null = null;
        let cancelled = false;

        void (async () => {
            try {
                const tr = await fetch('/api/realtime/token', { credentials: 'same-origin' });
                if (!tr.ok || cancelled) {
                    return;
                }
                const { token } = (await tr.json()) as { token?: string };
                if (!token || cancelled) {
                    return;
                }

                const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
                const url = `${proto}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;
                ws = new WebSocket(url);

                ws.onmessage = event => {
                    try {
                        const data = JSON.parse(event.data as string) as {
                            type?: string;
                            activity?: Activity;
                            message?: unknown;
                            userId?: string;
                            online?: boolean;
                            lastSeenAt?: string;
                            event?: unknown;
                        };
                        if (data.type === 'docs-ai:progress' && data.event) {
                            window.dispatchEvent(new CustomEvent('docs-ai:progress', { detail: data.event }));
                        }
                        if (data.type === 'docs:changed') {
                            window.dispatchEvent(new CustomEvent('docs:changed'));
                        }
                        if (data.type === 'activity' && data.activity) {
                            cb.current(data.activity);
                            window.dispatchEvent(
                                new CustomEvent('activity:new', { detail: data.activity })
                            );
                            window.dispatchEvent(new CustomEvent('activity:refresh'));
                        }
                        if (data.type === 'chat:message' && data.message) {
                            window.dispatchEvent(
                                new CustomEvent('chat:message', { detail: data.message })
                            );
                        }
                        if (data.type === 'presence:update' && typeof data.userId === 'string') {
                            window.dispatchEvent(
                                new CustomEvent('chat:presence', {
                                    detail: {
                                        userId: data.userId,
                                        online: Boolean(data.online),
                                        lastSeenAt: data.lastSeenAt,
                                    },
                                })
                            );
                        }
                    } catch {
                        /* ignore */
                    }
                };

                ws.onclose = () => {
                    /* optional: reconnect with backoff — polling covers gaps */
                };
            } catch {
                /* no WS in serverless / missing custom server */
            }
        })();

        return () => {
            cancelled = true;
            ws?.close();
        };
    }, []);
}
