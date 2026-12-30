export type ConversationType = 'team' | 'dm';

export interface Conversation {
    _id: string;
    type: ConversationType;
    /** For DM: sorted "id1:id2" for uniqueness */
    dmKey?: string;
    participantIds: string[];
    createdAt: Date;
    updatedAt: Date;
}

export interface ChatMessage {
    _id: string;
    conversationId: string;
    senderId: string;
    body: string;
    createdAt: Date;
}

export interface ChatMessageWithSender extends ChatMessage {
    senderName: string;
    senderAvatarUrl?: string;
}

export interface ConversationListItem {
    conversation: Conversation;
    lastMessage?: Pick<ChatMessage, 'body' | 'createdAt' | 'senderId'>;
    /** Other participant for DM (not current user) */
    peer?: { _id: string; name: string; avatarUrl?: string };
}
