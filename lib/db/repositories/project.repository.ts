import { Filter, ObjectId } from 'mongodb';
import { BaseRepository } from '../../mongodb';
import { Project, CreateProjectInput, UpdateProjectInput } from '../../types/project.types';
import { sanitizeString, sanitizeStringArray } from '../../utils/validators';

interface ProjectDocument extends Omit<Project, '_id' | 'createdByUserId' | 'parentProjectId' | 'archivedByUserId'> {
    _id: ObjectId;
    createdByUserId: ObjectId;
    parentProjectId?: ObjectId;
    archivedByUserId?: ObjectId;
}

export class ProjectRepository extends BaseRepository<ProjectDocument> {
    constructor() {
        super('projects');
    }

    /**
     * Create a new project
     */
    async create(input: CreateProjectInput, createdByUserId: string): Promise<Project> {
        const collection = await this.ensureCollection();
        const now = new Date();

        const projectDoc: Omit<ProjectDocument, '_id'> = {
            name: sanitizeString(input.name),
            description: sanitizeString(input.description),
            createdByUserId: this.toObjectId(createdByUserId),
            tags: sanitizeStringArray(input.tags || []),
            imageUrl: input.imageUrl,
            parentProjectId: input.parentProjectId ? this.toObjectId(input.parentProjectId) : undefined,
            createdAt: now,
            updatedAt: now,
        };

        const result = await collection.insertOne(projectDoc as ProjectDocument);

        return {
            ...projectDoc,
            _id: result.insertedId.toString(),
            createdByUserId,
            parentProjectId: input.parentProjectId,
            archivedByUserId: undefined,
        };
    }

    /**
     * Find project by ID
     */
    async findById(id: string): Promise<Project | null> {
        const collection = await this.ensureCollection();
        const projectDoc = await collection.findOne({ _id: this.toObjectId(id) });

        if (!projectDoc) return null;

        return this.documentToProject(projectDoc);
    }

    /**
     * Find a project only if it belongs to the given user. Malformed ids count as missing.
     */
    async findOwnedById(id: string, ownerId: string): Promise<Project | null> {
        if (!ObjectId.isValid(id)) return null;
        const collection = await this.ensureCollection();
        const projectDoc = await collection.findOne({
            _id: this.toObjectId(id),
            createdByUserId: this.toObjectId(ownerId),
        });
        return projectDoc ? this.documentToProject(projectDoc) : null;
    }

    /**
     * Find many of a user's projects by id (dedupe in caller if needed).
     */
    async findOwnedByIds(ids: string[], ownerId: string): Promise<Project[]> {
        if (ids.length === 0) return [];
        const collection = await this.ensureCollection();
        const unique = [...new Set(ids)];
        const projectDocs = await collection
            .find({
                _id: { $in: unique.map(id => this.toObjectId(id)) },
                createdByUserId: this.toObjectId(ownerId),
            } as Filter<ProjectDocument>)
            .toArray();
        return projectDocs.map(doc => this.documentToProject(doc));
    }

    /**
     * Find all of a user's projects
     */
    async findAllByOwner(ownerId: string, options?: { skip?: number; limit?: number; includeArchived?: boolean }): Promise<Project[]> {
        const collection = await this.ensureCollection();
        const filter: any = { createdByUserId: this.toObjectId(ownerId) };
        if (!options?.includeArchived) {
            filter.archived = { $ne: true };
        }
        let query = collection
            .find(filter)
            .sort({ createdAt: -1 });

        if (options?.skip) {
            query = query.skip(options.skip);
        }
        if (options?.limit) {
            query = query.limit(options.limit);
        }

        const projectDocs = await query.toArray();
        return projectDocs.map(doc => this.documentToProject(doc));
    }

    async countByCreator(createdByUserId: string): Promise<number> {
        const collection = await this.ensureCollection();
        return collection.countDocuments({ createdByUserId: this.toObjectId(createdByUserId) } as any);
    }

    /**
     * Update project
     */
    async update(id: string, input: UpdateProjectInput): Promise<Project | null> {
        const collection = await this.ensureCollection();
        const updateDoc: any = {
            ...input,
            updatedAt: new Date(),
        };

        // Sanitize string fields
        if (input.name) {
            updateDoc.name = sanitizeString(input.name);
        }
        if (input.description) {
            updateDoc.description = sanitizeString(input.description);
        }
        if (input.tags) {
            updateDoc.tags = sanitizeStringArray(input.tags);
        }
        if (input.imageUrl !== undefined) {
            updateDoc.imageUrl = input.imageUrl;
        }
        if (input.parentProjectId !== undefined) {
            updateDoc.parentProjectId = input.parentProjectId ? this.toObjectId(input.parentProjectId) : null;
        }
        if (input.archived !== undefined) {
            updateDoc.archived = input.archived;
        }
        if (input.archivedAt !== undefined) {
            updateDoc.archivedAt = input.archivedAt;
        }
        if (input.archivedByUserId !== undefined) {
            updateDoc.archivedByUserId = this.toObjectId(input.archivedByUserId);
        }

        const result = await collection.findOneAndUpdate(
            { _id: this.toObjectId(id) } as any,
            { $set: updateDoc },
            { returnDocument: 'after' }
        );

        if (!result) return null;

        return this.documentToProject(result);
    }

    /**
     * Delete project
     */
    async delete(id: string): Promise<boolean> {
        const collection = await this.ensureCollection();
        const result = await collection.deleteOne({ _id: this.toObjectId(id) } as any);
        return result.deletedCount > 0;
    }

    /**
     * Create indexes for the projects collection
     */
    async createIndexes(): Promise<void> {
        const collection = await this.ensureCollection();
        await collection.createIndex({ createdAt: -1 });
        await collection.createIndex({ createdByUserId: 1 });
        await collection.createIndex({ parentProjectId: 1 });
        await collection.createIndex({ archived: 1 });
    }

    /**
     * Find a user's subprojects of a parent project
     */
    async findSubprojects(
        parentProjectId: string,
        ownerId: string,
        options?: { includeArchived?: boolean }
    ): Promise<Project[]> {
        const collection = await this.ensureCollection();
        const projectDocs = await collection
            .find({
                parentProjectId: this.toObjectId(parentProjectId),
                createdByUserId: this.toObjectId(ownerId),
                ...(options?.includeArchived ? {} : { archived: { $ne: true } }),
            } as any)
            .sort({ createdAt: -1 })
            .toArray();
        return projectDocs.map(doc => this.documentToProject(doc));
    }

    /**
     * Find direct subproject ids of a parent project.
     */
    async findSubprojectIds(parentProjectId: string): Promise<string[]> {
        const collection = await this.ensureCollection();
        const projectDocs = await collection
            .find({ parentProjectId: this.toObjectId(parentProjectId) })
            .project<{ _id: ObjectId }>({ _id: 1 })
            .toArray();

        return projectDocs.map(doc => doc._id.toString());
    }

    async findArchivedByOwner(ownerId: string): Promise<Project[]> {
        const collection = await this.ensureCollection();
        const projectDocs = await collection
            .find({ archived: true, createdByUserId: this.toObjectId(ownerId) } as any)
            .sort({ archivedAt: -1 })
            .toArray();
        return projectDocs.map(doc => this.documentToProject(doc));
    }

    async archive(projectId: string, userId: string): Promise<Project | null> {
        return this.update(projectId, {
            archived: true,
            archivedAt: new Date(),
            archivedByUserId: userId,
        });
    }

    async unarchive(projectId: string): Promise<Project | null> {
        const collection = await this.ensureCollection();
        const result = await collection.findOneAndUpdate(
            { _id: this.toObjectId(projectId) } as any,
            {
                $set: { archived: false, updatedAt: new Date() },
                $unset: { archivedAt: '', archivedByUserId: '' },
            },
            { returnDocument: 'after' }
        );

        if (!result) return null;
        return this.documentToProject(result);
    }

    private documentToProject(doc: any): Project {
        return {
            ...doc,
            _id: doc._id.toString(),
            createdByUserId: doc.createdByUserId.toString(),
            parentProjectId: doc.parentProjectId?.toString(),
            archivedByUserId: doc.archivedByUserId?.toString(),
        };
    }
}
