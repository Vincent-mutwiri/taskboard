import { Filter, ObjectId } from 'mongodb';
import { BaseRepository } from '../../mongodb';
import { Activity, CreateActivityInput } from '../../types/activity.types';

interface ActivityDocument extends Omit<Activity, '_id' | 'actorUserId' | 'audienceUserIds' | 'projectId' | 'itemId' | 'resourceId'> {
    _id: ObjectId;
    actorUserId: ObjectId;
    audienceUserIds: ObjectId[];
    projectId?: ObjectId;
    itemId?: ObjectId;
    resourceId?: ObjectId;
}

export class ActivityRepository extends BaseRepository<ActivityDocument> {
    constructor() {
        super('activities');
    }

    async create(data: CreateActivityInput): Promise<Activity> {
        const collection = await this.ensureCollection();
        const now = new Date();

        const doc: Omit<ActivityDocument, '_id'> = {
            type: data.type,
            actorUserId: this.toObjectId(data.actorUserId),
            audienceUserIds: [...new Set(data.audienceUserIds)].map(id => this.toObjectId(id)),
            projectId: data.projectId ? this.toObjectId(data.projectId) : undefined,
            itemId: data.itemId ? this.toObjectId(data.itemId) : undefined,
            resourceId: data.resourceId ? this.toObjectId(data.resourceId) : undefined,
            title: data.title,
            body: data.body,
            meta: data.meta,
            createdAt: now,
        };

        const result = await collection.insertOne(doc as ActivityDocument);

        return this.toActivity({ ...doc, _id: result.insertedId } as ActivityDocument);
    }

    async findForUser(
        userId: string,
        options?: { skip?: number; limit?: number; since?: Date }
    ): Promise<Activity[]> {
        const collection = await this.ensureCollection();
        const uid = this.toObjectId(userId);
        const query: Record<string, unknown> = {
            audienceUserIds: uid,
        };
        if (options?.since) {
            query.createdAt = { $gt: options.since };
        }

        let cursor = collection.find(query as Filter<ActivityDocument>).sort({ createdAt: -1 });

        if (options?.skip) {
            cursor = cursor.skip(options.skip);
        }
        if (options?.limit) {
            cursor = cursor.limit(options.limit);
        }

        const docs = await cursor.toArray();
        return docs.map(d => this.toActivity(d));
    }

    async findForUserInDateRange(
        userId: string,
        start: Date,
        end: Date,
        options?: { limit?: number }
    ): Promise<Activity[]> {
        const collection = await this.ensureCollection();
        const uid = this.toObjectId(userId);
        let cursor = collection
            .find({
                audienceUserIds: uid,
                createdAt: { $gte: start, $lt: end },
            } as Filter<ActivityDocument>)
            .sort({ createdAt: -1 });

        if (options?.limit) {
            cursor = cursor.limit(options.limit);
        }

        const docs = await cursor.toArray();
        return docs.map(d => this.toActivity(d));
    }

    async countUnreadForUser(userId: string, after: Date | null): Promise<number> {
        const collection = await this.ensureCollection();
        const uid = this.toObjectId(userId);
        const query: Record<string, unknown> = {
            audienceUserIds: uid,
        };
        if (after) {
            query.createdAt = { $gt: after };
        }
        return collection.countDocuments(query as Filter<ActivityDocument>);
    }

    async countForUser(userId: string): Promise<number> {
        const collection = await this.ensureCollection();
        const uid = this.toObjectId(userId);
        return collection.countDocuments({ audienceUserIds: uid } as Filter<ActivityDocument>);
    }

    async createIndexes(): Promise<void> {
        const collection = await this.ensureCollection();
        await collection.createIndex({ audienceUserIds: 1, createdAt: -1 });
        await collection.createIndex({ createdAt: -1 });
        await collection.createIndex({ actorUserId: 1 });
        // Auto-purge activities older than 7 days
        await collection.createIndex(
            { createdAt: 1 },
            { expireAfterSeconds: 7 * 24 * 60 * 60 }
        );
    }

    private toActivity(doc: ActivityDocument): Activity {
        return {
            _id: doc._id.toString(),
            type: doc.type,
            actorUserId: doc.actorUserId.toString(),
            audienceUserIds: doc.audienceUserIds.map(id => id.toString()),
            projectId: doc.projectId?.toString(),
            itemId: doc.itemId?.toString(),
            resourceId: doc.resourceId?.toString(),
            title: doc.title,
            body: doc.body,
            meta: doc.meta,
            createdAt: doc.createdAt,
        };
    }
}
