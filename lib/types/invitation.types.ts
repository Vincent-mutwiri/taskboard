export type InvitationStatus = 'pending' | 'accepted' | 'approved' | 'rejected' | 'expired';

export interface Invitation {
    _id: string;
    email: string;
    name: string;
    tokenHash: string;
    status: InvitationStatus;
    invitedByUserId: string;
    invitedUserId?: string;
    acceptedAt?: Date;
    approvedByUserId?: string;
    approvedAt?: Date;
    rejectedByUserId?: string;
    rejectedAt?: Date;
    expiresAt: Date;
    createdAt: Date;
    updatedAt: Date;
}

export interface CreateInvitationInput {
    email: string;
    name: string;
    invitedByUserId: string;
    tokenHash: string;
    expiresAt: Date;
}
