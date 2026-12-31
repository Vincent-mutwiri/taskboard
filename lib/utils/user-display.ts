import type { User, UserDisplayInfo } from '@/lib/types/user.types';

/**
 * The only user fields that may be sent to other people. User records also hold
 * emails and Google Calendar tokens, so list fields here instead of removing
 * private ones: a field added to User later then stays private by default.
 */
export function toUserDisplayInfo(user: User): UserDisplayInfo {
    return {
        _id: user._id,
        name: user.name,
        avatarUrl: user.avatarUrl,
        suspended: user.suspended,
    };
}
