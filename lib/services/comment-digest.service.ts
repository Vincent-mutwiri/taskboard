import { sendEmail } from '@/lib/email';
import { ItemRepository } from '@/lib/db/repositories/item.repository';
import { MeetingRepository } from '@/lib/db/repositories/meeting.repository';
import { ProjectRepository } from '@/lib/db/repositories/project.repository';
import { ActivityRepository } from '@/lib/db/repositories/activity.repository';
import { ItemStatus } from '@/lib/types/item.types';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import {
    CommentDigestEmailData,
    CommentDigestGroup,
    formatStatus,
    getCommentDigestEmailTemplate,
    getCommentDigestEmailText,
} from '@/lib/utils/email-templates';
import {
    CommentNotificationDigestRepository,
    CreatePendingCommentDigestInput,
    PendingCommentDigestEntry,
} from '@/lib/db/repositories/comment-notification-digest.repository';

export type CommentDigestMode = 'instant' | 'daily';

const DEFAULT_MODE: CommentDigestMode = 'instant';

export class CommentDigestService {
    private digestRepository = new CommentNotificationDigestRepository();
    private itemRepository = new ItemRepository();
    private meetingRepository = new MeetingRepository();
    private projectRepository = new ProjectRepository();
    private activityRepository = new ActivityRepository();
    private userRepository = new UserRepository();

    getMode(): CommentDigestMode {
        const raw = process.env.COMMENT_NOTIFICATION_DIGEST_MODE?.toLowerCase();
        return raw === 'daily' ? 'daily' : DEFAULT_MODE;
    }

    getModeForUser(userMode?: 'instant' | 'daily'): CommentDigestMode {
        if (userMode === 'instant' || userMode === 'daily') {
            return userMode;
        }
        return this.getMode();
    }

    async enqueue(entries: CreatePendingCommentDigestInput[]): Promise<void> {
        await this.digestRepository.enqueueMany(entries);
    }

    async flushPending(options?: { userIds?: string[]; timeframeLabel?: string; includeDailySummary?: boolean }): Promise<{
        processedUsers: number;
        sentEmails: number;
        skippedUsers: number;
        pendingEntries: number;
    }> {
        const pending = await this.digestRepository.findPendingByUsers(options?.userIds);
        if (pending.length === 0) {
            return { processedUsers: 0, sentEmails: 0, skippedUsers: 0, pendingEntries: 0 };
        }

        const byUser = new Map<string, PendingCommentDigestEntry[]>();
        for (const entry of pending) {
            if (!byUser.has(entry.userId)) byUser.set(entry.userId, []);
            byUser.get(entry.userId)!.push(entry);
        }

        let sentEmails = 0;
        let skippedUsers = 0;
        const sentIds: string[] = [];

        for (const entries of byUser.values()) {
            const first = entries[0];
            if (!first?.recipientEmail) {
                skippedUsers += 1;
                continue;
            }

            const user = await this.userRepository.findById(first.userId);
            if (!user || user.suspended || !user.notificationEnabled) {
                skippedUsers += 1;
                continue;
            }

            const groups = this.groupEntries(entries);
            if (groups.length === 0) {
                skippedUsers += 1;
                continue;
            }

            const payload: CommentDigestEmailData = {
                recipientName: first.recipientName,
                timeframeLabel: options?.timeframeLabel ?? 'since your last digest',
                totalComments: entries.length,
                groups,
                settingsLink: this.settingsLink(),
            };

            if (options?.includeDailySummary) {
                const summary = await this.getPlannerSummary(first.userId);
                payload.pendingTasks = summary.pendingTasks;
                payload.upcomingMeetings = summary.upcomingMeetings;
                payload.previousDayActivities = summary.previousDayActivities;
            }

            const result = await sendEmail({
                to: first.recipientEmail,
                subject: this.subjectLine(entries.length, payload.timeframeLabel),
                html: getCommentDigestEmailTemplate(payload),
                text: getCommentDigestEmailText(payload),
            });

            if (result.success) {
                sentEmails += 1;
                sentIds.push(...entries.map((entry) => entry._id));
            }
        }

        await this.digestRepository.markSent(sentIds);
        return {
            processedUsers: byUser.size,
            sentEmails,
            skippedUsers,
            pendingEntries: pending.length,
        };
    }

    async flushDailyUpdates(options?: { timeframeLabel?: string }): Promise<{
        processedUsers: number;
        sentEmails: number;
        skippedUsers: number;
        pendingEntries: number;
    }> {
        const [pending, users] = await Promise.all([
            this.digestRepository.findPendingByUsers(),
            this.userRepository.findAll(),
        ]);

        const pendingByUser = new Map<string, PendingCommentDigestEntry[]>();
        for (const entry of pending) {
            if (!pendingByUser.has(entry.userId)) pendingByUser.set(entry.userId, []);
            pendingByUser.get(entry.userId)!.push(entry);
        }

        const dailyUsers = users.filter((user) =>
            !user.suspended &&
            user.notificationEnabled &&
            user.email &&
            this.getModeForUser(user.commentDigestMode) === 'daily'
        );

        let sentEmails = 0;
        let skippedUsers = 0;
        const sentIds: string[] = [];

        for (const user of dailyUsers) {
            const entries = pendingByUser.get(user._id) ?? [];
            const groups = entries.length > 0 ? this.groupEntries(entries) : [];
            const summary = await this.getPlannerSummary(user._id);
            const hasPlannerSummary =
                (summary.pendingTasks?.length ?? 0) > 0 ||
                (summary.upcomingMeetings?.length ?? 0) > 0 ||
                (summary.previousDayActivities?.length ?? 0) > 0;

            if (groups.length === 0 && !hasPlannerSummary) {
                skippedUsers += 1;
                continue;
            }

            const timeframeLabel = options?.timeframeLabel ?? 'today';
            const payload: CommentDigestEmailData = {
                recipientName: user.name,
                timeframeLabel,
                totalComments: entries.length,
                groups,
                pendingTasks: summary.pendingTasks,
                upcomingMeetings: summary.upcomingMeetings,
                previousDayActivities: summary.previousDayActivities,
                settingsLink: this.settingsLink(),
                title: groups.length > 0 ? 'Daily Digest' : 'Daily Update',
                intro:
                    groups.length > 0
                        ? undefined
                        : "Here are your open tasks, upcoming meetings, and yesterday's platform activity.",
                footerNote: 'You are receiving this because daily email updates are enabled in your notification settings.',
            };

            const result = await sendEmail({
                to: user.email,
                subject: groups.length > 0 ? this.subjectLine(entries.length, timeframeLabel) : 'Daily update',
                html: getCommentDigestEmailTemplate(payload),
                text: getCommentDigestEmailText(payload),
            });

            if (result.success) {
                sentEmails += 1;
                sentIds.push(...entries.map((entry) => entry._id));
            } else {
                skippedUsers += 1;
            }
        }

        await this.digestRepository.markSent(sentIds);
        return {
            processedUsers: dailyUsers.length,
            sentEmails,
            skippedUsers,
            pendingEntries: pending.length,
        };
    }

    private groupEntries(entries: PendingCommentDigestEntry[]): CommentDigestGroup[] {
        const byItem = new Map<string, PendingCommentDigestEntry[]>();
        for (const entry of entries) {
            if (!byItem.has(entry.itemId)) byItem.set(entry.itemId, []);
            byItem.get(entry.itemId)!.push(entry);
        }

        return Array.from(byItem.values()).map((itemEntries) => {
            const first = itemEntries[0];
            return {
                itemTitle: first.itemTitle,
                itemType: first.itemType === 'task' ? 'Task' : 'Bug',
                projectName: first.projectName,
                itemStatus: formatStatus(first.itemStatus as ItemStatus),
                itemPriority: this.capitalize(first.itemPriority),
                itemDueDate: first.itemDueDate ? this.formatDate(first.itemDueDate) : undefined,
                itemLink: `${this.baseUrl()}/dashboard?itemId=${encodeURIComponent(first.itemId)}`,
                comments: itemEntries.map((entry) => ({
                    commenterName: entry.commenterName,
                    content: entry.commentContent,
                    createdAt: this.formatDateTime(entry.commentCreatedAt),
                })),
            };
        });
    }

    private async getPlannerSummary(userId: string): Promise<{
        pendingTasks: CommentDigestEmailData['pendingTasks'];
        upcomingMeetings: CommentDigestEmailData['upcomingMeetings'];
        previousDayActivities: CommentDigestEmailData['previousDayActivities'];
    }> {
        const now = new Date();
        const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
        const previousDayRange = this.previousDayRange(now);
        const [pendingItems, upcomingMeetings, projects, previousDayActivities] = await Promise.all([
            this.itemRepository.findByCreator(userId, {
                excludeDone: true,
                limit: 8,
            }),
            this.meetingRepository.findInvolvingUserInDateRange(userId, now, in7Days),
            this.projectRepository.findAllByOwner(userId),
            this.activityRepository.findForUserInDateRange(userId, previousDayRange.start, previousDayRange.end, {
                limit: 12,
            }),
        ]);

        const projectMap = new Map(projects.map((project) => [project._id, project.name]));
        const actorIds = Array.from(new Set(previousDayActivities.map(activity => activity.actorUserId)));
        const actors = actorIds.length > 0
            ? await this.userRepository.findByIdsIncludingSuspended(actorIds)
            : [];
        const actorMap = new Map(actors.map(actor => [actor._id, actor.name]));
        return {
            pendingTasks: pendingItems.map((item) => ({
                title: item.title,
                projectName: projectMap.get(item.projectId),
                status: formatStatus(item.status),
                priority: this.capitalize(item.priority),
                dueDate: item.dueDate ? this.formatDate(item.dueDate) : undefined,
                itemLink: `${this.baseUrl()}/dashboard?itemId=${encodeURIComponent(item._id)}`,
            })),
            upcomingMeetings: upcomingMeetings.slice(0, 8).map((meeting) => ({
                title: meeting.title,
                scheduledAt: this.formatDateTime(meeting.scheduledAt),
                durationMinutes: meeting.duration,
                location: meeting.location,
                meetingLink: meeting.meetingLink,
            })),
            previousDayActivities: previousDayActivities.map((activity) => ({
                title: activity.title,
                body: activity.body,
                actorName: actorMap.get(activity.actorUserId),
                createdAt: this.formatDateTime(activity.createdAt),
                activityLink: this.activityLink(activity),
            })),
        };
    }

    private subjectLine(count: number, timeframeLabel: string): string {
        return count === 1
            ? `1 new comment ${timeframeLabel}`
            : `${count} new comments ${timeframeLabel}`;
    }

    private baseUrl(): string {
        return (process.env.APP_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
    }

    private settingsLink(): string {
        return `${this.baseUrl()}/settings`;
    }

    private capitalize(value: string): string {
        return value.charAt(0).toUpperCase() + value.slice(1);
    }

    private formatDate(date: Date | string): string {
        return new Date(date).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        });
    }

    private formatDateTime(date: Date | string): string {
        return new Date(date).toLocaleString(undefined, {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            timeZone: this.appTimeZone(),
        });
    }

    private activityLink(activity: { projectId?: string; itemId?: string }): string {
        if (activity.itemId) {
            return `${this.baseUrl()}/dashboard?itemId=${encodeURIComponent(activity.itemId)}`;
        }
        if (activity.projectId) {
            return `${this.baseUrl()}/projects/${encodeURIComponent(activity.projectId)}`;
        }
        return `${this.baseUrl()}/activity`;
    }

    private appTimeZone(): string {
        return process.env.APP_TIME_ZONE || 'Africa/Nairobi';
    }

    private previousDayRange(now: Date): { start: Date; end: Date } {
        const timeZone = this.appTimeZone();
        const today = this.zonedDateParts(now, timeZone);
        const yesterdayDate = new Date(Date.UTC(today.year, today.month - 1, today.day) - 24 * 60 * 60 * 1000);
        const yesterday = {
            year: yesterdayDate.getUTCFullYear(),
            month: yesterdayDate.getUTCMonth() + 1,
            day: yesterdayDate.getUTCDate(),
        };

        return {
            start: this.utcForZonedLocal(yesterday.year, yesterday.month, yesterday.day, timeZone),
            end: this.utcForZonedLocal(today.year, today.month, today.day, timeZone),
        };
    }

    private zonedDateParts(date: Date, timeZone: string): { year: number; month: number; day: number } {
        const parts = new Intl.DateTimeFormat('en-US', {
            timeZone,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        }).formatToParts(date);

        const value = (type: string) => Number(parts.find(part => part.type === type)?.value);
        return {
            year: value('year'),
            month: value('month'),
            day: value('day'),
        };
    }

    private utcForZonedLocal(year: number, month: number, day: number, timeZone: string): Date {
        const utcGuess = new Date(Date.UTC(year, month - 1, day, 0, 0, 0));
        const offset = this.timeZoneOffsetMs(utcGuess, timeZone);
        return new Date(utcGuess.getTime() - offset);
    }

    private timeZoneOffsetMs(date: Date, timeZone: string): number {
        const parts = new Intl.DateTimeFormat('en-US', {
            timeZone,
            hourCycle: 'h23',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
        }).formatToParts(date);

        const value = (type: string) => Number(parts.find(part => part.type === type)?.value);
        const asUtc = Date.UTC(
            value('year'),
            value('month') - 1,
            value('day'),
            value('hour'),
            value('minute'),
            value('second')
        );

        return asUtc - date.getTime();
    }
}
