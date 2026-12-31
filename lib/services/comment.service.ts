import { CommentRepository } from '@/lib/db/repositories/comment.repository';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import { ProjectRepository } from '@/lib/db/repositories/project.repository';
import { GamificationService } from '@/lib/services/gamification.service';
import { ActivityService } from '@/lib/services/activity.service';
import { Comment, CreateCommentInput } from '@/lib/types/comment.types';
import { Item } from '@/lib/types/item.types';
import { requireOwnedItem } from '@/lib/auth/ownership';
import { ValidationError } from '@/lib/utils/errors';

const commentRepository = new CommentRepository();
const userRepository = new UserRepository();
const projectRepository = new ProjectRepository();
const gamificationService = new GamificationService();
const activityService = new ActivityService();

export class CommentService {
    async createComment(input: CreateCommentInput, userId: string): Promise<Comment> {
        if (!input.content?.trim()) {
            throw new ValidationError('Comment content is required');
        }

        if (input.content.length > 2000) {
            throw new ValidationError('Comment is too long (max 2000 characters)');
        }

        const [item, user] = await Promise.all([
            requireOwnedItem(input.itemId, userId),
            userRepository.findById(userId),
        ]);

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

        await this.recordCommentActivity(item, comment, user.name);

        return comment;
    }

    async getCommentsByItem(itemId: string, userId: string): Promise<Comment[]> {
        await requireOwnedItem(itemId, userId);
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

    private async recordCommentActivity(item: Item, comment: Comment, commenterName: string): Promise<void> {
        try {
            const project = await projectRepository.findOwnedById(item.projectId, comment.userId);

            await activityService.record({
                type: 'comment_added',
                actorUserId: comment.userId,
                audienceUserIds: [comment.userId],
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
