import { ActivityService } from '@/lib/services/activity.service';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import { ConversationRepository } from '@/lib/db/repositories/conversation.repository';
import { ChatMessageRepository } from '@/lib/db/repositories/chat-message.repository';
import { MeetingRepository } from '@/lib/db/repositories/meeting.repository';

/** Meetings starting within this window count as “soon” in the nav bar. */
const MEETING_SOON_MS = 48 * 60 * 60 * 1000;

export interface NotificationSummary {
    activityUnread: number;
    chatUnread: number;
    meetingsSoon: number;
    total: number;
}

export class NotificationSummaryService {
    private activity = new ActivityService();
    private users = new UserRepository();
    private conversations = new ConversationRepository();
    private messages = new ChatMessageRepository();
    private meetings = new MeetingRepository();

    async getSummaryForUser(userId: string): Promise<NotificationSummary> {
        const user = await this.users.findById(userId);
        const [activityUnread, conversationUnread] = await Promise.all([
            this.activity.getUnreadCount(userId, user?.lastReadActivityAt),
            this.getChatUnreadCount(userId, user?.lastOpenedChatAt ?? null),
        ]);

        const now = new Date();
        const meetingsSoon = await this.meetings.countInvolvingUserInDateRange(
            userId,
            now,
            new Date(now.getTime() + MEETING_SOON_MS)
        );

        const total = activityUnread + conversationUnread + meetingsSoon;

        return {
            activityUnread,
            chatUnread: conversationUnread,
            meetingsSoon,
            total,
        };
    }

    /**
     * Only counts messages from others after the user last opened /chat.
     * If they have never opened chat, show 0 — avoids inflated “unread” from a 7‑day lookback.
     */
    private async getChatUnreadCount(userId: string, lastOpenedChatAt: Date | null | undefined): Promise<number> {
        if (!lastOpenedChatAt) {
            return 0;
        }
        await this.conversations.ensureTeamConversation();
        const convs = await this.conversations.listForUser(userId);
        const ids = convs.map((c) => c._id);
        return this.messages.countFromOthersInConversations(ids, userId, lastOpenedChatAt);
    }
}
