import { ObjectId } from 'mongodb';
import { BaseRepository } from '../../mongodb';
import { NotificationLog, NotificationEventType, NotificationStatus } from '../../types/notification.types';

interface NotificationLogDocument extends Omit<NotificationLog, '_id' | 'userId' | 'itemId'> {
    _id: ObjectId;
    userId: ObjectId;
    itemId: ObjectId;
}

export interface CreateNotificationLogData {
    userId: string;
    itemId: string;
    eventType: NotificationEventType;
    status: NotificationStatus;
    errorMessage?: string;
}

export class NotificationRepository extends BaseRepository<NotificationLogDocument> {
    constructor() {
        super('notification_logs');
    }

    /**
     * Create a new notification log entry
     */
    async create(data: CreateNotificationLogData): Promise<NotificationLog> {
        const collection = await this.ensureCollection();

        const notificationDoc: Omit<NotificationLogDocument, '_id'> = {
            userId: this.toObjectId(data.userId),
            itemId: this.toObjectId(data.itemId),
            eventType: data.eventType,
            sentAt: new Date(),
            status: data.status,
            errorMessage: data.errorMessage,
        };

        const result = await collection.insertOne(notificationDoc as NotificationLogDocument);

        return {
            _id: result.insertedId.toString(),
            userId: data.userId,
            itemId: data.itemId,
            eventType: notificationDoc.eventType,
            sentAt: notificationDoc.sentAt,
            status: notificationDoc.status,
            errorMessage: notificationDoc.errorMessage,
        };
    }

    /**
     * Find notification logs by user
     */
    async findByUser(userId: string): Promise<NotificationLog[]> {
        const collection = await this.ensureCollection();
        const notificationDocs = await collection
            .find({ userId: this.toObjectId(userId) } as any)
            .sort({ sentAt: -1 })
            .toArray();

        return notificationDocs.map(doc => ({
            ...doc,
            _id: doc._id.toString(),
            userId: doc.userId.toString(),
            itemId: doc.itemId.toString(),
        }));
    }

    /**
     * Find notification logs by item
     */
    async findByItem(itemId: string): Promise<NotificationLog[]> {
        const collection = await this.ensureCollection();
        const notificationDocs = await collection
            .find({ itemId: this.toObjectId(itemId) } as any)
            .sort({ sentAt: -1 })
            .toArray();

        return notificationDocs.map(doc => ({
            ...doc,
            _id: doc._id.toString(),
            userId: doc.userId.toString(),
            itemId: doc.itemId.toString(),
        }));
    }

    /**
     * Create indexes for the notification_logs collection
     */
    async createIndexes(): Promise<void> {
        const collection = await this.ensureCollection();
        await collection.createIndex({ userId: 1 });
        await collection.createIndex({ sentAt: -1 });
        await collection.createIndex({ itemId: 1 });
    }
}
