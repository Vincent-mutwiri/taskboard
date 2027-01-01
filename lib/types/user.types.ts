export type UserRole = 'admin' | 'member' | 'pending';

export interface User {
    _id: string;
    name: string;
    email: string;
    avatarUrl?: string;
    googleId?: string;
    role: UserRole;
    invitedByUserId?: string;
    invitationId?: string;
    approvedByUserId?: string;
    approvedAt?: Date;
    notificationEnabled: boolean;
    suspended: boolean;
    commentDigestMode?: 'instant' | 'daily';
    googleCalendarConnected?: boolean;
    googleCalendarRefreshToken?: string;
    googleCalendarScope?: string;
    googleCalendarConnectedAt?: Date;
    /** Feed cursor: activities at or before this time are treated as read */
    lastReadActivityAt?: Date;
    /** Clears chat “new message” counts when user last opened /chat */
    lastOpenedChatAt?: Date;
    /** Last time the user was seen offline (chat presence) */
    lastSeenAt?: Date;
    createdAt: Date;
    updatedAt: Date;
}

export type UserDisplayInfo = Pick<User, '_id' | 'name' | 'avatarUrl' | 'suspended'>;

export interface CreateUserInput {
    name: string;
    email: string;
    avatarUrl?: string;
    role?: UserRole;
    invitedByUserId?: string;
    invitationId?: string;
    googleId?: string;
    passwordHash?: string;
}

export interface UpdateUserInput {
    name?: string;
    avatarUrl?: string | null;
    googleId?: string;
    role?: UserRole;
    invitedByUserId?: string;
    invitationId?: string;
    approvedByUserId?: string;
    approvedAt?: Date;
    notificationEnabled?: boolean;
    suspended?: boolean;
    commentDigestMode?: 'instant' | 'daily';
    googleCalendarConnected?: boolean;
    googleCalendarRefreshToken?: string;
    googleCalendarScope?: string;
    googleCalendarConnectedAt?: Date;
    lastReadActivityAt?: Date;
    lastOpenedChatAt?: Date;
    lastSeenAt?: Date;
}
