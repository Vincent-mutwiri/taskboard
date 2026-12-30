export interface Comment {
    _id: string;
    itemId: string;
    userId: string;
    userName: string;
    userAvatar?: string;
    userSuspended?: boolean;
    content: string;
    createdAt: Date;
    updatedAt: Date;
}

export interface CreateCommentInput {
    itemId: string;
    content: string;
}
