import { ObjectId } from 'mongodb';
import { BaseRepository } from '@/lib/mongodb';
import { Conversation } from '@/lib/types/chat.types';

interface ConversationDocument extends Omit<Conversation, '_id'> {
    _id: ObjectId;
}

function dmKeyFor(a: string, b: string): string {
    return [a, b].sort().join(':');
}

export class ConversationRepository extends BaseRepository<ConversationDocument> {
    constructor() {
        super('conversations');
    }

    documentToConversation(doc: ConversationDocument): Conversation {
        return {
            ...doc,
            _id: doc._id.toString(),
            participantIds: doc.participantIds.map((id) =>
                typeof id === 'string' ? id : (id as ObjectId).toString()
            ),
        };
    }

    /**
     * Single team-wide conversation (all members).
     */
    async ensureTeamConversation(): Promise<Conversation> {
        const collection = await this.ensureCollection();
        const existing = await collection.findOne({ type: 'team' } as any);
        if (existing) {
            return this.documentToConversation(existing as ConversationDocument);
        }
        const now = new Date();
        const doc: Omit<ConversationDocument, '_id'> = {
            type: 'team',
            participantIds: [],
            createdAt: now,
            updatedAt: now,
        };
        const result = await collection.insertOne(doc as ConversationDocument);
        return {
            _id: result.insertedId.toString(),
            ...doc,
        };
    }

    async findOrCreateDm(userIdA: string, userIdB: string): Promise<Conversation> {
        if (userIdA === userIdB) {
            throw new Error('Cannot create DM with yourself');
        }
        const collection = await this.ensureCollection();
        const key = dmKeyFor(userIdA, userIdB);
        const existing = await collection.findOne({ type: 'dm', dmKey: key } as any);
        if (existing) {
            return this.documentToConversation(existing as ConversationDocument);
        }
        const now = new Date();
        const doc: Omit<ConversationDocument, '_id'> = {
            type: 'dm',
            dmKey: key,
            participantIds: [userIdA, userIdB],
            createdAt: now,
            updatedAt: now,
        };
        const result = await collection.insertOne(doc as ConversationDocument);
        return {
            _id: result.insertedId.toString(),
            ...doc,
        };
    }

    async findById(id: string): Promise<Conversation | null> {
        const collection = await this.ensureCollection();
        const doc = await collection.findOne({ _id: this.toObjectId(id) } as any);
        if (!doc) return null;
        return this.documentToConversation(doc as ConversationDocument);
    }

    /**
     * List conversations the user participates in (team + DMs).
     */
    async listForUser(userId: string): Promise<Conversation[]> {
        const collection = await this.ensureCollection();
        const docs = await collection
            .find({
                $or: [{ type: 'team' }, { type: 'dm', participantIds: userId }],
            } as any)
            .sort({ updatedAt: -1 })
            .toArray();
        return docs.map((d) => this.documentToConversation(d as ConversationDocument));
    }

    async touchUpdatedAt(id: string): Promise<void> {
        const collection = await this.ensureCollection();
        await collection.updateOne(
            { _id: this.toObjectId(id) } as any,
            { $set: { updatedAt: new Date() } }
        );
    }

    async createIndexes(): Promise<void> {
        const collection = await this.ensureCollection();
        await collection.createIndex({ type: 1 }, { unique: false });
        await collection.createIndex({ dmKey: 1 }, { unique: true, sparse: true });
        await collection.createIndex({ participantIds: 1 });
        await collection.createIndex({ updatedAt: -1 });
    }
}
