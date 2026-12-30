import { createHmac, timingSafeEqual, randomBytes } from 'crypto';

function getSecret(): string {
    const s = process.env.SESSION_SECRET;
    if (!s || s.length < 32) {
        throw new Error('SESSION_SECRET must be set for realtime tokens');
    }
    return s;
}

export interface WsTokenPayload {
    userId: string;
    exp: number;
    jti: string;
}

/**
 * Short-lived signed token for WebSocket connections (HMAC-SHA256).
 * Not a full JWT; kept minimal for same-process verification in server.ts.
 */
export function signWsToken(userId: string, ttlMs: number = 120_000): string {
    const payload: WsTokenPayload = {
        userId,
        exp: Date.now() + ttlMs,
        jti: randomBytes(16).toString('hex'),
    };
    const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = createHmac('sha256', getSecret()).update(payloadB64).digest('base64url');
    return `${payloadB64}.${sig}`;
}

export function verifyWsToken(token: string): string | null {
    try {
        const dot = token.indexOf('.');
        if (dot < 1) {
            return null;
        }
        const payloadB64 = token.slice(0, dot);
        const sig = token.slice(dot + 1);
        const expected = createHmac('sha256', getSecret()).update(payloadB64).digest('base64url');
        const a = Buffer.from(sig);
        const b = Buffer.from(expected);
        if (a.length !== b.length || !timingSafeEqual(a, b)) {
            return null;
        }
        const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as WsTokenPayload;
        if (typeof payload.userId !== 'string' || typeof payload.exp !== 'number') {
            return null;
        }
        if (payload.exp < Date.now()) {
            return null;
        }
        return payload.userId;
    } catch {
        return null;
    }
}
