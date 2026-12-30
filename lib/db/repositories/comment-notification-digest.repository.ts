import { Filter, ObjectId } from 'mongodb';
import { BaseRepository } from '@/lib/mongodb';

interface PendingCommentDigestDocument {
    _id: ObjectId;
    userId: ObjectId;
    itemId: ObjectId;
    commentId: ObjectId;
    recipientEmail: string;
    recipientName: string;
    itemTitle: string;
    itemType: 'task' | 'bug';
    projectName: string;
    itemStatus: string;
    itemPriority: string;
    itemDueDate?: Date;
    commenterName: string;
    commentContent: string;
    commentCreatedAt: Date;
    createdAt: Date;
    sentAt?: Date;
}

export interface PendingCommentDigestEntry {
    _id: string;
    userId: string;
    itemId: string;
    commentId: string;
    recipientEmail: string;
    recipientName: string;
    itemTitle: string;
    itemType: 'task' | 'bug';
    projectName: string;
    itemStatus: string;
    itemPriority: string;
    itemDueDate?: Date;
    commenterName: string;
    commentContent: string;
    commentCreatedAt: Date;
    createdAt: Date;
    sentAt?: Date;
}

export interface CreatePendingCommentDigestInput {
    userId: string;
    itemId: string;
    commentId: string;
    recipientEmail: string;
    recipientName: string;
    itemTitle: string;
    itemType: 'task' | 'bug';
    projectName: string;
    itemStatus: string;
    itemPriority: string;
    itemDueDate?: Date;
    commenterName: string;
    commentContent: string;
    commentCreatedAt: Date;
}

export class CommentNotificationDigestRepository extends BaseRepository<PendingCommentDigestDocument> {
    constructor() {
        super('comment_notification_digest');
    }

    async enqueueMany(entries: CreatePendingCommentDigestInput[]): Promise<void> {
        if (entries.length === 0) return;
        const collection = await this.ensureCollection();
        const now = new Date();
        await collection.insertMany(
            entries.map((entry) => ({
                userId: this.toObjectId(entry.userId),
                itemId: this.toObjectId(entry.itemId),
                commentId: this.toObjectId(entry.commentId),
                recipientEmail: entry.recipientEmail,
                recipientName: entry.recipientName,
                itemTitle: entry.itemTitle,
                itemType: entry.itemType,
                projectName: entry.projectName,
                itemStatus: entry.itemStatus,
                itemPriority: entry.itemPriority,
                itemDueDate: entry.itemDueDate,
                commenterName: entry.commenterName,
                commentContent: entry.commentContent,
                commentCreatedAt: entry.commentCreatedAt,
                createdAt: now,
            })) as PendingCommentDigestDocument[]
        );
    }

    async findPendingByUsers(userIds?: string[]): Promise<PendingCommentDigestEntry[]> {
        const collection = await this.ensureCollection();
        const query: Record<string, unknown> = {
            sentAt: { $exists: false },
        };
        if (userIds && userIds.length > 0) {
            query.userId = {
                $in: userIds.map((id) => this.toObjectId(id)),
            };
        }

        const docs = await collection
            .find(query as Filter<PendingCommentDigestDocument>)
            .sort({ userId: 1, createdAt: 1, commentCreatedAt: 1 })
            .toArray();

        return docs.map((doc) => ({
            _id: doc._id.toString(),
            userId: doc.userId.toString(),
            itemId: doc.itemId.toString(),
            commentId: doc.commentId.toString(),
            recipientEmail: doc.recipientEmail,
            recipientName: doc.recipientName,
            itemTitle: doc.itemTitle,
            itemType: doc.itemType,
            projectName: doc.projectName,
            itemStatus: doc.itemStatus,
            itemPriority: doc.itemPriority,
            itemDueDate: doc.itemDueDate,
            commenterName: doc.commenterName,
            commentContent: doc.commentContent,
            commentCreatedAt: doc.commentCreatedAt,
            createdAt: doc.createdAt,
            sentAt: doc.sentAt,
        }));
    }

    async markSent(ids: string[]): Promise<void> {
        if (ids.length === 0) return;
        const collection = await this.ensureCollection();
        await collection.updateMany(
            { _id: { $in: ids.map((id) => this.toObjectId(id)) } } as Filter<PendingCommentDigestDocument>,
            { $set: { sentAt: new Date() } }
        );
    }

    async createIndexes(): Promise<void> {
        const collection = await this.ensureCollection();
        await collection.createIndex({ userId: 1, sentAt: 1, createdAt: 1 });
        await collection.createIndex({ sentAt: 1, createdAt: 1 });
        await collection.createIndex({ createdAt: 1 }, { expireAfterSeconds: 14 * 24 * 60 * 60 });
        await collection.createIndex({ userId: 1, commentId: 1, sentAt: 1 }, { unique: false });
    }
}

