import { ObjectId } from 'mongodb';
import { BaseRepository } from '@/lib/mongodb';
import { Comment, CreateCommentInput } from '@/lib/types/comment.types';

interface CommentDocument extends Omit<Comment, '_id' | 'itemId' | 'userId'> {
    _id: ObjectId;
    itemId: ObjectId;
    userId: ObjectId;
}

export class CommentRepository extends BaseRepository<CommentDocument> {
    constructor() {
        super('comments');
    }

    async create(input: CreateCommentInput, userId: string, userName: string, userAvatar?: string): Promise<Comment> {
        const collection = await this.ensureCollection();
        const now = new Date();

        const commentDoc: Omit<CommentDocument, '_id'> = {
            itemId: this.toObjectId(input.itemId),
            userId: this.toObjectId(userId),
            userName,
            userAvatar,
            content: input.content.trim(),
            createdAt: now,
            updatedAt: now,
        };

        const result = await collection.insertOne(commentDoc as CommentDocument);

        return {
            _id: result.insertedId.toString(),
            itemId: input.itemId,
            userId,
            userName,
            userAvatar,
            content: commentDoc.content,
            createdAt: now,
            updatedAt: now,
        };
    }

    async findByItem(itemId: string): Promise<Comment[]> {
        const collection = await this.ensureCollection();
        const docs = await collection
            .find({ itemId: this.toObjectId(itemId) } as any)
            .sort({ createdAt: 1 })
            .toArray();

        return docs.map(doc => ({
            _id: doc._id.toString(),
            itemId: doc.itemId.toString(),
            userId: doc.userId.toString(),
            userName: doc.userName,
            userAvatar: doc.userAvatar,
            content: doc.content,
            createdAt: doc.createdAt,
            updatedAt: doc.updatedAt,
        }));
    }

    async delete(commentId: string, userId: string): Promise<boolean> {
        const collection = await this.ensureCollection();
        const result = await collection.deleteOne({
            _id: this.toObjectId(commentId),
            userId: this.toObjectId(userId),
        } as any);

        return result.deletedCount > 0;
    }

    async deleteByItems(itemIds: string[]): Promise<void> {
        if (itemIds.length === 0) return;
        const collection = await this.ensureCollection();
        await collection.deleteMany({ itemId: { $in: itemIds.map(id => this.toObjectId(id)) } } as any);
    }

    async createIndexes(): Promise<void> {
        const collection = await this.ensureCollection();
        await collection.createIndex({ itemId: 1, createdAt: 1 });
        await collection.createIndex({ userId: 1 });
    }
}
