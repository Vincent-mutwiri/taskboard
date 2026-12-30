import { Filter, ObjectId } from 'mongodb';
import { BaseRepository } from '@/lib/mongodb';
import type {
    DeletionRequest,
    CreateDeletionRequestInput,
    DeletionRequestStatus,
} from '@/lib/types/deletion-request.types';
import { sanitizeString } from '@/lib/utils/validators';

interface DeletionRequestDocument extends Omit<DeletionRequest, '_id' | 'projectId' | 'requestedByUserId' | 'reviewedByUserId'> {
    _id: ObjectId;
    projectId: ObjectId;
    requestedByUserId: ObjectId;
    reviewedByUserId?: ObjectId;
}

export class DeletionRequestRepository extends BaseRepository<DeletionRequestDocument> {
    constructor() {
        super('deletion_requests');
    }

    private documentToDeletionRequest(doc: DeletionRequestDocument): DeletionRequest {
        return {
            ...doc,
            _id: doc._id.toString(),
            projectId: doc.projectId.toString(),
            requestedByUserId: doc.requestedByUserId.toString(),
            reviewedByUserId: doc.reviewedByUserId?.toString(),
        };
    }

    async create(input: CreateDeletionRequestInput): Promise<DeletionRequest> {
        const collection = await this.ensureCollection();
        const now = new Date();

        const doc: Omit<DeletionRequestDocument, '_id'> = {
            projectId: this.toObjectId(input.projectId),
            requestedByUserId: this.toObjectId(input.requestedByUserId),
            status: 'pending',
            deletionMode: input.deletionMode,
            reason: sanitizeString(input.reason),
            taskReassignmentPlan: input.taskReassignmentPlan,
            createdAt: now,
            updatedAt: now,
        };

        const result = await collection.insertOne(doc as DeletionRequestDocument);
        return this.documentToDeletionRequest({ ...doc, _id: result.insertedId } as DeletionRequestDocument);
    }

    async findById(id: string): Promise<DeletionRequest | null> {
        const collection = await this.ensureCollection();
        const doc = await collection.findOne({ _id: this.toObjectId(id) } as Filter<DeletionRequestDocument>);
        return doc ? this.documentToDeletionRequest(doc as DeletionRequestDocument) : null;
    }

    async findByProjectId(projectId: string): Promise<DeletionRequest[]> {
        const collection = await this.ensureCollection();
        const docs = await collection
            .find({ projectId: this.toObjectId(projectId) } as Filter<DeletionRequestDocument>)
            .sort({ createdAt: -1 })
            .toArray();
        return docs.map(doc => this.documentToDeletionRequest(doc as DeletionRequestDocument));
    }

    async findPendingByProjectId(projectId: string): Promise<DeletionRequest | null> {
        const collection = await this.ensureCollection();
        const doc = await collection
            .find({
                projectId: this.toObjectId(projectId),
                status: { $in: ['pending', 'auto_approved'] },
            } as Filter<DeletionRequestDocument>)
            .sort({ createdAt: -1 })
            .limit(1)
            .next();
        return doc ? this.documentToDeletionRequest(doc as DeletionRequestDocument) : null;
    }

    async findPending(): Promise<DeletionRequest[]> {
        const collection = await this.ensureCollection();
        const docs = await collection
            .find({ status: 'pending' } as Filter<DeletionRequestDocument>)
            .sort({ createdAt: -1 })
            .toArray();
        return docs.map(doc => this.documentToDeletionRequest(doc as DeletionRequestDocument));
    }

    async findByStatus(status: DeletionRequestStatus, options?: { skip?: number; limit?: number }): Promise<DeletionRequest[]> {
        const collection = await this.ensureCollection();
        let query = collection
            .find({ status } as Filter<DeletionRequestDocument>)
            .sort({ createdAt: -1 });

        if (options?.skip) query = query.skip(options.skip);
        if (options?.limit) query = query.limit(options.limit);

        const docs = await query.toArray();
        return docs.map(doc => this.documentToDeletionRequest(doc as DeletionRequestDocument));
    }

    async findAll(options?: { skip?: number; limit?: number }): Promise<DeletionRequest[]> {
        const collection = await this.ensureCollection();
        let query = collection
            .find({})
            .sort({ createdAt: -1 });

        if (options?.skip) query = query.skip(options.skip);
        if (options?.limit) query = query.limit(options.limit);

        const docs = await query.toArray();
        return docs.map(doc => this.documentToDeletionRequest(doc as DeletionRequestDocument));
    }

    async countByStatus(status: DeletionRequestStatus): Promise<number> {
        const collection = await this.ensureCollection();
        return collection.countDocuments({ status } as Filter<DeletionRequestDocument>);
    }

    async countAll(): Promise<number> {
        const collection = await this.ensureCollection();
        return collection.countDocuments({});
    }

    async countPending(): Promise<number> {
        return this.countByStatus('pending');
    }

    async updateStatus(
        id: string,
        status: DeletionRequestStatus,
        metadata: {
            adminResponse?: string;
            reviewedByUserId?: string;
            executedAt?: Date;
        } = {}
    ): Promise<DeletionRequest | null> {
        const collection = await this.ensureCollection();
        const now = new Date();
        const $set: Partial<DeletionRequestDocument> & { reviewedAt?: Date } = {
            status,
            updatedAt: now,
        };

        if (status === 'approved' || status === 'denied' || status === 'auto_approved') {
            $set.reviewedAt = now;
        }
        if (metadata.adminResponse) {
            $set.adminResponse = sanitizeString(metadata.adminResponse);
        }
        if (metadata.reviewedByUserId) {
            $set.reviewedByUserId = this.toObjectId(metadata.reviewedByUserId);
        }
        if (metadata.executedAt) {
            $set.executedAt = metadata.executedAt;
        }

        const result = await collection.findOneAndUpdate(
            { _id: this.toObjectId(id) } as Filter<DeletionRequestDocument>,
            { $set } as Record<string, unknown>,
            { returnDocument: 'after' }
        );

        return result ? this.documentToDeletionRequest(result as DeletionRequestDocument) : null;
    }

    async markExecuted(id: string): Promise<DeletionRequest | null> {
        return this.updateStatus(id, 'approved', { executedAt: new Date() });
    }

    async delete(id: string): Promise<boolean> {
        const collection = await this.ensureCollection();
        const result = await collection.deleteOne({ _id: this.toObjectId(id) } as Filter<DeletionRequestDocument>);
        return result.deletedCount > 0;
    }

    async createIndexes(): Promise<void> {
        const collection = await this.ensureCollection();
        await collection.createIndex({ projectId: 1, status: 1 });
        await collection.createIndex({ status: 1, createdAt: -1 });
        await collection.createIndex({ requestedByUserId: 1 });
    }
}
