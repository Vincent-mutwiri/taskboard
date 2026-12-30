import { ObjectId, Document } from 'mongodb';
import { BaseRepository } from '@/lib/mongodb';
import { ChatMessage } from '@/lib/types/chat.types';
import { sanitizeString } from '@/lib/utils/validators';

interface ChatMessageDocument extends Omit<ChatMessage, '_id'> {
    _id: ObjectId;
}

const MAX_BODY = 8000;

export class ChatMessageRepository extends BaseRepository<ChatMessageDocument> {
    constructor() {
        super('chat_messages');
    }

    private docToMessage(doc: ChatMessageDocument): ChatMessage {
        return {
            _id: doc._id.toString(),
            conversationId:
                typeof doc.conversationId === 'string'
                    ? doc.conversationId
                    : (doc.conversationId as ObjectId).toString(),
            senderId:
                typeof doc.senderId === 'string'
                    ? doc.senderId
                    : (doc.senderId as ObjectId).toString(),
            body: doc.body,
            createdAt: doc.createdAt,
        };
    }

    async create(conversationId: string, senderId: string, body: string): Promise<ChatMessage> {
        const collection = await this.ensureCollection();
        const text = sanitizeString(body).slice(0, MAX_BODY);
        if (!text.trim()) {
            throw new Error('Message body is empty');
        }
        const now = new Date();
        const doc: Omit<ChatMessageDocument, '_id'> = {
            conversationId,
            senderId,
            body: text,
            createdAt: now,
        };
        const result = await collection.insertOne(doc as ChatMessageDocument);
        return {
            _id: result.insertedId.toString(),
            ...doc,
        };
    }

    async findByConversation(
        conversationId: string,
        opts: { limit?: number; before?: Date } = {}
    ): Promise<ChatMessage[]> {
        const collection = await this.ensureCollection();
        const limit = Math.min(opts.limit ?? 50, 100);
        const filter: Record<string, unknown> = { conversationId };
        if (opts.before) {
            filter.createdAt = { $lt: opts.before };
        }
        const docs = await collection
            .find(filter as any)
            .sort({ createdAt: -1 })
            .limit(limit)
            .toArray();
        return docs.reverse().map((d) => this.docToMessage(d as ChatMessageDocument));
    }

    async findLastForConversation(conversationId: string): Promise<ChatMessage | null> {
        const collection = await this.ensureCollection();
        const doc = await collection.findOne({ conversationId } as any, {
            sort: { createdAt: -1 },
        });
        if (!doc) return null;
        return this.docToMessage(doc as ChatMessageDocument);
    }

    /**
     * Messages from others in the given conversations after `since` (for unread-style counts).
     */
    async countFromOthersInConversations(
        conversationIds: string[],
        userId: string,
        since: Date
    ): Promise<number> {
        if (conversationIds.length === 0) return 0;
        const collection = await this.ensureCollection();
        /** Messages store senderId as string; comparing only to ObjectId wrongly counts your own messages as “others”. */
        const oid = this.toObjectId(userId);
        return collection.countDocuments({
            conversationId: { $in: conversationIds },
            senderId: { $nin: [userId, oid] },
            createdAt: { $gt: since },
        } as any);
    }

    async createIndexes(): Promise<void> {
        const collection = await this.ensureCollection();
        await collection.createIndex({ conversationId: 1, createdAt: -1 });
        await collection.createIndex({ senderId: 1 });
    }
}
