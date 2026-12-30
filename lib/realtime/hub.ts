import type { WebSocket } from 'ws';

const socketsByUser = new Map<string, Set<WebSocket>>();

export function registerSocket(userId: string, ws: WebSocket): void {
    if (!socketsByUser.has(userId)) {
        socketsByUser.set(userId, new Set());
    }
    const set = socketsByUser.get(userId)!;
    const isFirstSocket = set.size === 0;
    set.add(ws);

    if (isFirstSocket) {
        void import('./chat-presence').then(({ onFirstSocketConnected }) => onFirstSocketConnected(userId));
    }

    const cleanup = () => {
        const s = socketsByUser.get(userId);
        if (s) {
            s.delete(ws);
            if (s.size === 0) {
                socketsByUser.delete(userId);
                void import('./chat-presence').then(({ onLastSocketDisconnected }) =>
                    onLastSocketDisconnected(userId)
                );
            }
        }
    };

    ws.on('message', (raw: Buffer | ArrayBuffer | Buffer[]) => {
        const buf = Buffer.isBuffer(raw)
            ? raw
            : Array.isArray(raw)
              ? Buffer.concat(raw)
              : Buffer.from(raw);
        void import('./chat-ws-handler').then(({ handleChatWsMessage }) =>
            handleChatWsMessage(userId, buf)
        );
    });

    ws.on('close', cleanup);
    ws.on('error', cleanup);
}

/**
 * Push a JSON message to all connected sockets for the given users (same tab/process as custom server).
 */
export function broadcastToUsers(userIds: string[], message: unknown): void {
    const payload = JSON.stringify(message);
    const seen = new Set<string>();
    for (const uid of userIds) {
        if (seen.has(uid)) {
            continue;
        }
        seen.add(uid);
        const set = socketsByUser.get(uid);
        if (!set) {
            continue;
        }
        for (const ws of set) {
            if (ws.readyState === 1 /* OPEN */) {
                try {
                    ws.send(payload);
                } catch {
                    /* ignore */
                }
            }
        }
    }
}

export function getConnectedUserCount(): number {
    return socketsByUser.size;
}

/** Whether the user has at least one open WebSocket (online for chat). */
export function isUserOnline(userId: string): boolean {
    const s = socketsByUser.get(userId);
    return !!s && s.size > 0;
}

export function getOnlineUserIds(): string[] {
    return Array.from(socketsByUser.keys());
}
