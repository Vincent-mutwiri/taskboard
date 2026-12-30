import type { SessionData } from '@/lib/types/session.types';
import { AuthenticationError, AuthorizationError } from '@/lib/utils/errors';

/**
 * Pending users are only redirected by the page proxy, which skips /api —
 * so every mutating API route must call this explicitly.
 */
export function requireApprovedMember(session: SessionData): void {
    if (!session.isAuthenticated || !session.userId) {
        throw new AuthenticationError();
    }
    if (session.role !== 'admin' && session.role !== 'member') {
        throw new AuthorizationError('Your account is awaiting approval');
    }
}

export function isApprovedMember(session: SessionData): boolean {
    return session.isAuthenticated && (session.role === 'admin' || session.role === 'member');
}
