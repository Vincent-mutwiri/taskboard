import { CommentRepository } from '@/lib/db/repositories/comment.repository';
import { ItemRepository } from '@/lib/db/repositories/item.repository';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import { ProjectRepository } from '@/lib/db/repositories/project.repository';
import { CreatePendingCommentDigestInput } from '@/lib/db/repositories/comment-notification-digest.repository';
import { GamificationService } from '@/lib/services/gamification.service';
import { ActivityService } from '@/lib/services/activity.service';
import { CommentDigestService } from '@/lib/services/comment-digest.service';
import { Comment, CreateCommentInput } from '@/lib/types/comment.types';
import { Item } from '@/lib/types/item.types';
import { ValidationError } from '@/lib/utils/errors';

const commentRepository = new CommentRepository();
const itemRepository = new ItemRepository();
const userRepository = new UserRepository();
const projectRepository = new ProjectRepository();
const gamificationService = new GamificationService();
const activityService = new ActivityService();
const commentDigestService = new CommentDigestService();

export class CommentService {
    async createComment(input: CreateCommentInput, userId: string): Promise<Comment> {
        if (!input.content?.trim()) {
            throw new ValidationError('Comment content is required');
        }

        if (input.content.length > 2000) {
            throw new ValidationError('Comment is too long (max 2000 characters)');
        }

        const [item, user] = await Promise.all([
            itemRepository.findById(input.itemId),
            userRepository.findById(userId),
        ]);

        if (!item) {
            throw new ValidationError('Item not found');
        }

        if (!user) {
            throw new ValidationError('User not found');
        }

        const comment = await commentRepository.create(
            input,
            userId,
            user.name,
            user.avatarUrl
        );

        // Award points for commenting
        gamificationService.awardPoints(userId, 'comment_added');

        // Send email notifications
        await this.sendCommentNotifications(item, comment, user.name);
        await this.recordCommentActivity(item, comment, user.name);

        return comment;
    }

    async getCommentsByItem(itemId: string): Promise<Comment[]> {
        const comments = await commentRepository.findByItem(itemId);
        const users = await userRepository.findByIdsIncludingSuspended(
            Array.from(new Set(comments.map((comment) => comment.userId)))
        );
        const usersById = new Map(users.map((user) => [user._id, user]));

        return comments.map((comment) => ({
            ...comment,
            userSuspended: usersById.get(comment.userId)?.suspended === true,
        }));
    }

    async deleteComment(commentId: string, userId: string): Promise<boolean> {
        return commentRepository.delete(commentId, userId);
    }

    private async sendCommentNotifications(item: Item, comment: Comment, commenterName: string): Promise<void> {
        try {
            const notifyUserIds = new Set<string>();

            // Notify assignee
            if (item.assigneeId && item.assigneeId !== comment.userId) {
                notifyUserIds.add(item.assigneeId);
            }

            // Notify creator
            if (item.createdByUserId && item.createdByUserId !== comment.userId) {
                notifyUserIds.add(item.createdByUserId);
            }

            // Get all users who commented (excluding current commenter)
            const threadComments = await commentRepository.findByItem(item._id);
            threadComments.forEach(c => {
                if (c.userId !== comment.userId) {
                    notifyUserIds.add(c.userId);
                }
            });

            if (notifyUserIds.size === 0) return;

            const [users, project] = await Promise.all([
                Promise.all(Array.from(notifyUserIds).map((id) => userRepository.findById(id))),
                projectRepository.findById(item.projectId),
            ]);

            const enabledUsers = users
                .filter(u => u && !u.suspended && u.notificationEnabled)
                .map((user) => user!);

            const queueEntries: CreatePendingCommentDigestInput[] = enabledUsers.map((user) => {
                    return {
                        userId: user._id,
                        itemId: item._id,
                        commentId: comment._id,
                        recipientEmail: user.email,
                        recipientName: user.name,
                        itemTitle: item.title,
                        itemType: item.type,
                        projectName: project?.name ?? 'Unknown project',
                        itemStatus: item.status,
                        itemPriority: item.priority,
                        itemDueDate: item.dueDate ? new Date(item.dueDate) : undefined,
                        commenterName,
                        commentContent: this.truncate(comment.content, 800),
                        commentCreatedAt: new Date(comment.createdAt),
                    };
                });

            if (queueEntries.length === 0) return;

            await commentDigestService.enqueue(queueEntries);

            const instantUserIds = enabledUsers
                .filter((user) => commentDigestService.getModeForUser(user.commentDigestMode) === 'instant')
                .map((user) => user._id);

            if (instantUserIds.length > 0) {
                await commentDigestService.flushPending({
                    userIds: instantUserIds,
                    timeframeLabel: 'just now',
                    includeDailySummary: false,
                });
            }
        } catch (error) {
            console.error('Failed to send comment notifications:', error);
        }
    }

    private async recordCommentActivity(item: Item, comment: Comment, commenterName: string): Promise<void> {
        try {
            const [project, audienceUserIds] = await Promise.all([
                projectRepository.findById(item.projectId),
                activityService.audienceAllUserIds(),
            ]);

            await activityService.record({
                type: 'comment_added',
                actorUserId: comment.userId,
                audienceUserIds,
                projectId: item.projectId,
                itemId: item._id,
                title: `${commenterName} commented on: ${item.title}`,
                body: this.truncate(comment.content, 220),
                meta: {
                    ...(project?.name ? { projectName: project.name } : {}),
                    itemType: item.type,
                },
            });
        } catch (error) {
            console.error('Failed to record comment activity:', error);
        }
    }
    private truncate(value: string, max: number): string {
        const trimmed = value.trim();
        if (trimmed.length <= max) return trimmed;
        return `${trimmed.slice(0, max - 1)}…`;
    }
}
