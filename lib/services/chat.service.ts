import { ConversationRepository } from '@/lib/db/repositories/conversation.repository';
import { ChatMessageRepository } from '@/lib/db/repositories/chat-message.repository';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import { getSmtpTransporter, isSmtpConfigured } from '@/lib/email-transport';
import { broadcastToUsers } from '@/lib/realtime/hub';
import { getChatMessageEmailTemplate, getChatMessageEmailText } from '@/lib/utils/email-templates';
import type { ChatMessageWithSender, Conversation, ConversationListItem } from '@/lib/types/chat.types';
import type { User } from '@/lib/types/user.types';

export type ChatMessagePayload = {
    type: 'chat:message';
    message: ChatMessageWithSender;
};

export class ChatService {
    private conversationRepo = new ConversationRepository();
    private messageRepo = new ChatMessageRepository();
    private userRepo = new UserRepository();

    async ensureTeamConversation(): Promise<Conversation> {
        return this.conversationRepo.ensureTeamConversation();
    }

    async getOrCreateDm(currentUserId: string, peerUserId: string): Promise<Conversation> {
        if (currentUserId === peerUserId) {
            throw new Error('Cannot DM yourself');
        }
        const peer = await this.userRepo.findById(peerUserId);
        if (!peer) {
            throw new Error('User not found');
        }
        if (peer.suspended) {
            throw new Error('Cannot message a suspended user');
        }
        return this.conversationRepo.findOrCreateDm(currentUserId, peerUserId);
    }

    async assertCanAccessConversation(userId: string, conv: Conversation): Promise<void> {
        if (conv.type === 'team') {
            return;
        }
        if (!conv.participantIds.includes(userId)) {
            throw new Error('Not a participant');
        }
    }

    async sendMessage(senderId: string, conversationId: string, body: string): Promise<ChatMessageWithSender> {
        const conv = await this.conversationRepo.findById(conversationId);
        if (!conv) {
            throw new Error('Conversation not found');
        }
        await this.assertCanAccessConversation(senderId, conv);
        await this.assertCanSendToConversation(conv);

        const msg = await this.messageRepo.create(conversationId, senderId, body);
        await this.conversationRepo.touchUpdatedAt(conversationId);

        const sender = await this.userRepo.findById(senderId);
        const enriched: ChatMessageWithSender = {
            ...msg,
            senderName: sender?.name ?? 'Unknown',
            senderAvatarUrl: sender?.avatarUrl,
        };

        const recipientIds = await this.getBroadcastRecipientIds(conv);
        broadcastToUsers(recipientIds, {
            type: 'chat:message',
            message: enriched,
        } satisfies ChatMessagePayload);

        await this.sendChatMessageEmailNotifications(conv, enriched, sender);

        return enriched;
    }

    private async sendChatMessageEmailNotifications(
        conv: Conversation,
        message: ChatMessageWithSender,
        sender: User | null
    ): Promise<void> {
        if (!isSmtpConfigured()) {
            console.warn('Chat message email skipped: SMTP not configured');
            return;
        }

        const recipients = await this.getEmailRecipients(conv, message.senderId);
        if (recipients.length === 0) {
            return;
        }

        const baseUrl = (process.env.APP_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
        const chatLink = `${baseUrl}/chat`;
        const settingsLink = `${baseUrl}/settings`;
        const senderName = sender?.name ?? message.senderName;
        const conversationLabel = conv.type === 'team' ? 'Team chat' : 'your direct messages';
        const subject = `New message from ${senderName}`;

        await Promise.all(
            recipients.map(async (recipient) => {
                try {
                    const payload = {
                        recipientName: recipient.name,
                        senderName,
                        conversationLabel,
                        messageBody: message.body,
                        chatLink,
                        settingsLink,
                    };

                    await getSmtpTransporter().sendMail({
                        from: process.env.SMTP_FROM_EMAIL!,
                        to: recipient.email,
                        subject,
                        text: getChatMessageEmailText(payload),
                        html: getChatMessageEmailTemplate(payload),
                    });
                } catch (error) {
                    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
                    console.error(`Failed to send chat message notification to ${recipient.email}:`, errorMessage);
                }
            })
        );
    }

    private async getEmailRecipients(conv: Conversation, senderId: string): Promise<User[]> {
        const users =
            conv.type === 'team'
                ? await this.userRepo.findAll()
                : await this.userRepo.findByIds(conv.participantIds);

        return users.filter((user) => user._id !== senderId && !user.suspended && user.notificationEnabled);
    }

    private async getBroadcastRecipientIds(conv: Conversation): Promise<string[]> {
        if (conv.type === 'team') {
            const users = await this.userRepo.findAll();
            return users.filter((u) => !u.suspended).map((u) => u._id);
        }
        const users = await this.userRepo.findByIds(conv.participantIds);
        return users.filter((u) => !u.suspended).map((u) => u._id);
    }

    async listConversationsForUser(userId: string): Promise<ConversationListItem[]> {
        await this.ensureTeamConversation();
        const convs = await this.conversationRepo.listForUser(userId);
        const items: ConversationListItem[] = [];

        for (const conv of convs) {
            const last = await this.messageRepo.findLastForConversation(conv._id);
            let peer: { _id: string; name: string; avatarUrl?: string } | undefined;
            if (conv.type === 'dm') {
                const otherId = conv.participantIds.find((id) => id !== userId);
                if (otherId) {
                    const u = await this.userRepo.findById(otherId);
                    if (u?.suspended) {
                        continue;
                    }
                    if (u) {
                        peer = { _id: u._id, name: u.name, avatarUrl: u.avatarUrl };
                    }
                }
            }
            items.push({
                conversation: conv,
                lastMessage: last
                    ? { body: last.body, createdAt: last.createdAt, senderId: last.senderId }
                    : undefined,
                peer,
            });
        }

        return items.sort((a, b) => {
            const ta = a.lastMessage?.createdAt?.getTime() ?? a.conversation.updatedAt.getTime();
            const tb = b.lastMessage?.createdAt?.getTime() ?? b.conversation.updatedAt.getTime();
            return tb - ta;
        });
    }

    async getMessages(conversationId: string, userId: string, before?: string): Promise<ChatMessageWithSender[]> {
        const conv = await this.conversationRepo.findById(conversationId);
        if (!conv) {
            throw new Error('Conversation not found');
        }
        await this.assertCanAccessConversation(userId, conv);

        let beforeDate: Date | undefined;
        if (before) {
            const d = new Date(before);
            if (!Number.isNaN(d.getTime())) beforeDate = d;
        }
        const msgs = await this.messageRepo.findByConversation(conversationId, {
            limit: 50,
            before: beforeDate,
        });

        const out: ChatMessageWithSender[] = [];
        for (const m of msgs) {
            const sender = await this.userRepo.findById(m.senderId);
            out.push({
                ...m,
                senderName: sender?.name ?? 'Unknown',
                senderAvatarUrl: sender?.avatarUrl,
            });
        }
        return out;
    }

    private async assertCanSendToConversation(conv: Conversation): Promise<void> {
        if (conv.type === 'team') {
            return;
        }

        const activeParticipants = await this.userRepo.findByIds(conv.participantIds);
        if (activeParticipants.length !== conv.participantIds.length) {
            throw new Error('Cannot message a suspended user');
        }
    }

    async getPresenceList(): Promise<
        Array<Pick<User, '_id' | 'name' | 'email' | 'avatarUrl'> & { online: boolean; lastSeenAt?: Date }>
    > {
        const { isUserOnline } = await import('@/lib/realtime/hub');
        const users = await this.userRepo.findAll();
        return users.filter((u) => !u.suspended).map((u) => ({
            _id: u._id,
            name: u.name,
            email: u.email,
            avatarUrl: u.avatarUrl,
            online: isUserOnline(u._id),
            lastSeenAt: u.lastSeenAt,
        }));
    }
}
