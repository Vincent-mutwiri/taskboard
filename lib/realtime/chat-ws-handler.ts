import { UserRepository } from '@/lib/db/repositories/user.repository';
import { ChatService } from '@/lib/services/chat.service';

/**
 * Incoming WebSocket JSON from the browser (same /ws connection as activity).
 */
export async function handleChatWsMessage(userId: string, raw: Buffer): Promise<void> {
    const text = raw.toString('utf8');
    let parsed: unknown;
    try {
        parsed = JSON.parse(text);
    } catch {
        return;
    }
    if (!parsed || typeof parsed !== 'object') return;
    const m = parsed as Record<string, unknown>;

    if (m.type === 'presence:ping') {
        try {
            const repo = new UserRepository();
            await repo.update(userId, { lastSeenAt: new Date() });
        } catch {
            /* ignore */
        }
        return;
    }

    if (m.type === 'chat:send' && typeof m.conversationId === 'string' && typeof m.body === 'string') {
        try {
            const chat = new ChatService();
            await chat.sendMessage(userId, m.conversationId, m.body);
        } catch (e) {
            console.error('chat:send WS error', e);
        }
    }
}
