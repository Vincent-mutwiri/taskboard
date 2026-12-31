import { Filter, ObjectId } from 'mongodb';
import { BaseRepository } from '../../mongodb';
import { Resource, ResourceKind } from '../../types/resource.types';

interface ResourceDocument extends Omit<Resource, '_id' | 'projectId' | 'projectIds' | 'uploadedByUserId'> {
    _id: ObjectId;
    projectId?: ObjectId;
    projectIds?: ObjectId[];
    uploadedByUserId: ObjectId;
}

export interface CreateResourceData {
    title?: string;
    description?: string;
    kind?: ResourceKind;
    fileName: string;
    fileType: string;
    fileSize: number;
    s3Url: string;
    externalUrl?: string;
    projectId?: string;
    projectIds?: string[];
    uploadedByUserId: string;
}

export class ResourceRepository extends BaseRepository<ResourceDocument> {
    constructor() {
        super('resources');
    }

    /**
     * Create a new resource
     */
    async create(data: CreateResourceData): Promise<Resource> {
        const collection = await this.ensureCollection();
        const projectIds = this.normalizeProjectIds(data.projectIds, data.projectId);
        const primaryProjectId = projectIds[0];

        const resourceDoc: Omit<ResourceDocument, '_id'> = {
            title: data.title || data.fileName,
            description: data.description,
            kind: data.kind || this.inferKind(data.fileType),
            fileName: data.fileName,
            fileType: data.fileType,
            fileSize: data.fileSize,
            s3Url: data.s3Url,
            externalUrl: data.externalUrl,
            projectId: primaryProjectId ? this.toObjectId(primaryProjectId) : undefined,
            projectIds: projectIds.map(id => this.toObjectId(id)),
            uploadedByUserId: this.toObjectId(data.uploadedByUserId),
            uploadedAt: new Date(),
        };

        const result = await collection.insertOne(resourceDoc as ResourceDocument);

        return {
            _id: result.insertedId.toString(),
            title: resourceDoc.title,
            description: resourceDoc.description,
            kind: resourceDoc.kind,
            fileName: resourceDoc.fileName,
            fileType: resourceDoc.fileType,
            fileSize: resourceDoc.fileSize,
            s3Url: resourceDoc.s3Url,
            externalUrl: resourceDoc.externalUrl,
            projectId: primaryProjectId,
            projectIds,
            uploadedByUserId: data.uploadedByUserId,
            uploadedAt: resourceDoc.uploadedAt,
        };
    }

    /**
     * Find resource by ID
     */
    async findById(id: string): Promise<Resource | null> {
        const collection = await this.ensureCollection();
        const resourceDoc = await collection.findOne({ _id: this.toObjectId(id) } as Filter<ResourceDocument>);

        if (!resourceDoc) return null;

        return this.toResource(resourceDoc);
    }

    /**
     * Find the resources a user uploaded
     */
    async findByUploader(userId: string, options?: { skip?: number; limit?: number }): Promise<Resource[]> {
        const collection = await this.ensureCollection();
        let query = collection
            .find({ uploadedByUserId: this.toObjectId(userId) } as Filter<ResourceDocument>)
            .sort({ uploadedAt: -1 });

        if (options?.skip) {
            query = query.skip(options.skip);
        }
        if (options?.limit) {
            query = query.limit(options.limit);
        }

        const resourceDocs = await query.toArray();
        return resourceDocs.map(doc => this.toResource(doc));
    }

    /**
     * Find resources by project
     */
    async findByProject(
        projectId: string,
        options?: { skip?: number; limit?: number }
    ): Promise<Resource[]> {
        const collection = await this.ensureCollection();
        let query = collection
            .find({
                $or: [
                    { projectId: this.toObjectId(projectId) },
                    { projectIds: this.toObjectId(projectId) },
                ],
            } as Filter<ResourceDocument>)
            .sort({ uploadedAt: -1 });

        if (options?.skip) {
            query = query.skip(options.skip);
        }
        if (options?.limit) {
            query = query.limit(options.limit);
        }

        const resourceDocs = await query.toArray();
        return resourceDocs.map(doc => this.toResource(doc));
    }

    /**
     * Delete resource
     */
    async delete(id: string): Promise<boolean> {
        const collection = await this.ensureCollection();
        const result = await collection.deleteOne({ _id: this.toObjectId(id) } as Filter<ResourceDocument>);
        return result.deletedCount > 0;
    }

    async update(id: string, updates: { projectId?: string; projectIds?: string[]; [key: string]: unknown }): Promise<Resource | null> {
        const collection = await this.ensureCollection();
        const updateDoc: any = { updatedAt: new Date() };

        if (updates.projectId) {
            updateDoc.projectId = this.toObjectId(updates.projectId);
        }
        if (updates.projectIds) {
            updateDoc.projectIds = updates.projectIds.map(id => this.toObjectId(id));
        }

        const result = await collection.findOneAndUpdate(
            { _id: this.toObjectId(id) } as Filter<ResourceDocument>,
            { $set: updateDoc },
            { returnDocument: 'after' }
        );

        if (!result) return null;
        return this.toResource(result);
    }

    /**
     * Create indexes for the resources collection
     */
    async createIndexes(): Promise<void> {
        const collection = await this.ensureCollection();
        await collection.createIndex({ uploadedAt: -1 });
        await collection.createIndex({ projectId: 1 });
        await collection.createIndex({ projectIds: 1 });
        await collection.createIndex({ kind: 1 });
    }

    private normalizeProjectIds(projectIds?: string[], projectId?: string): string[] {
        return [...new Set([...(projectIds || []), projectId].filter((id): id is string => Boolean(id)))];
    }

    private inferKind(fileType: string): ResourceKind {
        if (fileType === 'application/pdf') return 'pdf';
        if (fileType.startsWith('video/')) return 'video';
        return 'file';
    }

    private toResource(doc: ResourceDocument): Resource {
        const projectIds = doc.projectIds?.map(id => id.toString()) || (doc.projectId ? [doc.projectId.toString()] : []);
        return {
            ...doc,
            _id: doc._id.toString(),
            title: doc.title || doc.fileName,
            kind: doc.kind || this.inferKind(doc.fileType),
            projectId: doc.projectId?.toString() || projectIds[0],
            projectIds,
            uploadedByUserId: doc.uploadedByUserId.toString(),
        };
    }
}
