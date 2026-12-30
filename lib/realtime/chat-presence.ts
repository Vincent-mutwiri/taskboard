import { UserRepository } from '@/lib/db/repositories/user.repository';
import { broadcastToUsers } from '@/lib/realtime/hub';

/**
 * First socket for this user — they are now "online" for chat.
 */
export async function onFirstSocketConnected(userId: string): Promise<void> {
    try {
        const userRepo = new UserRepository();
        const users = await userRepo.findAll();
        const ids = users.map((u) => u._id);
        broadcastToUsers(ids, {
            type: 'presence:update',
            userId,
            online: true,
        });
    } catch (e) {
        console.error('onFirstSocketConnected', e);
    }
}

/**
 * Last socket closed — user is offline; persist last seen and notify others.
 */
export async function onLastSocketDisconnected(userId: string): Promise<void> {
    try {
        const userRepo = new UserRepository();
        const now = new Date();
        await userRepo.update(userId, { lastSeenAt: now });
        const users = await userRepo.findAll();
        const ids = users.map((u) => u._id);
        broadcastToUsers(ids, {
            type: 'presence:update',
            userId,
            online: false,
            lastSeenAt: now.toISOString(),
        });
    } catch (e) {
        console.error('onLastSocketDisconnected', e);
    }
}
