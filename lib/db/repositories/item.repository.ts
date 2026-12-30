import { Filter, ObjectId } from 'mongodb';
import { BaseRepository } from '../../mongodb';
import { Item, ItemType, ItemStatus, ItemPriority, BugImage } from '../../types/item.types';
import type { TaskStatusBreakdown } from '../../types/project.types';
import { sanitizeString, sanitizeStringArray } from '../../utils/validators';

/** Filters for listing items (search, tags, dates, etc.) */
export interface ItemQueryFilters {
    type?: ItemType;
    status?: ItemStatus;
    /** Exclude completed items (status=done) */
    excludeDone?: boolean;
    priority?: ItemPriority;
    /** Case-insensitive substring match on title or description */
    q?: string;
    /** All of these tags must be present on the item */
    tags?: string[];
    dueAfter?: Date;
    dueBefore?: Date;
    createdAfter?: Date;
    createdBefore?: Date;
    updatedAfter?: Date;
    updatedBefore?: Date;
    createdByNot?: string;
    projectId?: string;
    skip?: number;
    limit?: number;
}

function escapeRegex(s: string): string {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

interface BugImageDocument extends Omit<BugImage, '_id' | 'itemId'> {
    _id: ObjectId;
    itemId: ObjectId;
}

interface ItemDocument extends Omit<Item, '_id' | 'projectId' | 'assigneeId' | 'createdByUserId' | 'images' | 'roadmapId' | 'roadmapTaskId'> {
    _id: ObjectId;
    projectId: ObjectId;
    assigneeId?: ObjectId;
    createdByUserId: ObjectId;
    images: BugImageDocument[];
    roadmapId?: ObjectId;
    // roadmapTaskId is a plain string (AI-generated ID, not a MongoDB ObjectId)
    roadmapTaskId?: string;
}

export interface CreateItemData {
    title: string;
    description: string;
    type: ItemType;
    status: ItemStatus;
    priority: ItemPriority;
    projectId: string;
    assigneeId?: string;
    createdByUserId: string;
    tags: string[];
    dueDate?: Date;
    roadmapId?: string;
    roadmapTaskId?: string;
}

export class ItemRepository extends BaseRepository<ItemDocument> {
    constructor() {
        super('items');
    }

    private applyItemFilters(
        query: Record<string, unknown>,
        filters: Omit<ItemQueryFilters, 'skip' | 'limit'>
    ): void {
        if (filters.type) {
            query.type = filters.type;
        }
        if (filters.status) {
            query.status = filters.status;
        } else if (filters.excludeDone) {
            query.status = { $ne: 'done' as const };
        }
        if (filters.priority) {
            query.priority = filters.priority;
        }
        if (filters.tags && filters.tags.length > 0) {
            query.tags = { $all: filters.tags };
        }
        if (filters.dueAfter || filters.dueBefore) {
            const range: Record<string, Date> = {};
            if (filters.dueAfter) {
                range.$gte = filters.dueAfter;
            }
            if (filters.dueBefore) {
                range.$lte = filters.dueBefore;
            }
            query.dueDate = range;
        }
        if (filters.createdAfter || filters.createdBefore) {
            const range: Record<string, Date> = {};
            if (filters.createdAfter) range.$gte = filters.createdAfter;
            if (filters.createdBefore) range.$lte = filters.createdBefore;
            query.createdAt = range;
        }
        if (filters.updatedAfter || filters.updatedBefore) {
            const range: Record<string, Date> = {};
            if (filters.updatedAfter) range.$gte = filters.updatedAfter;
            if (filters.updatedBefore) range.$lte = filters.updatedBefore;
            query.updatedAt = range;
        }
        if (filters.createdByNot) {
            query.createdByUserId = { $ne: this.toObjectId(filters.createdByNot) };
        }
        if (filters.projectId) {
            query.projectId = this.toObjectId(filters.projectId);
        }
        this.applySearchFilter(query, filters.q);
    }

    private applySearchFilter(query: Record<string, unknown>, q?: string): void {
        const search = q?.trim();
        if (!search) {
            return;
        }

        const rx = new RegExp(escapeRegex(search), 'i');
        const searchCondition = { $or: [{ title: rx }, { description: rx }] };

        if ('$or' in query) {
            const existingOr = query.$or;
            delete query.$or;
            query.$and = [
                { $or: existingOr as Record<string, unknown>[] },
                searchCondition,
            ];
            return;
        }

        if ('$and' in query) {
            const existingAnd = Array.isArray(query.$and) ? query.$and : [];
            query.$and = [...existingAnd, searchCondition];
            return;
        }

        query.$or = searchCondition.$or;
    }

    /**
     * Create a new item
     */
    async create(data: CreateItemData): Promise<Item> {
        const collection = await this.ensureCollection();
        const now = new Date();

        const itemDoc: Omit<ItemDocument, '_id'> = {
            title: sanitizeString(data.title),
            description: sanitizeString(data.description),
            type: data.type,
            status: data.status,
            priority: data.priority,
            projectId: this.toObjectId(data.projectId),
            assigneeId: data.assigneeId ? this.toObjectId(data.assigneeId) : undefined,
            createdByUserId: this.toObjectId(data.createdByUserId),
            tags: sanitizeStringArray(data.tags),
            dueDate: data.dueDate,
            images: [],
            createdAt: now,
            updatedAt: now,
            ...(data.roadmapId ? { roadmapId: this.toObjectId(data.roadmapId) } : {}),
            ...(data.roadmapTaskId ? { roadmapTaskId: data.roadmapTaskId } : {}),
        };

        const result = await collection.insertOne(itemDoc as ItemDocument);

        return this.documentToItem({ ...itemDoc, _id: result.insertedId } as ItemDocument);
    }

    /**
     * Find item by ID
     */
    async findById(id: string): Promise<Item | null> {
        const collection = await this.ensureCollection();
        const itemDoc = await collection.findOne({ _id: this.toObjectId(id) } as any);

        if (!itemDoc) return null;

        return this.documentToItem(itemDoc);
    }

    /**
     * Assigned items with a due date in [start, end] (inclusive), excluding done.
     */
    async findAssignedDueInRange(
        assigneeId: string,
        start: Date,
        end: Date
    ): Promise<Item[]> {
        const collection = await this.ensureCollection();
        const query: Record<string, unknown> = {
            assigneeId: this.toObjectId(assigneeId),
            dueDate: { $gte: start, $lte: end },
            status: { $ne: 'done' as const },
        };
        const itemDocs = await collection
            .find(query as any)
            .sort({ dueDate: 1 })
            .toArray();
        return itemDocs.map(doc => this.documentToItem(doc));
    }

    /**
     * Assigned items created in [start, end] (inclusive), any status.
     */
    async findAssignedCreatedInRange(
        assigneeId: string,
        start: Date,
        end: Date
    ): Promise<Item[]> {
        const collection = await this.ensureCollection();
        const query: Record<string, unknown> = {
            assigneeId: this.toObjectId(assigneeId),
            createdAt: { $gte: start, $lte: end },
        };
        const itemDocs = await collection
            .find(query as any)
            .sort({ createdAt: 1 })
            .toArray();
        return itemDocs.map(doc => this.documentToItem(doc));
    }

    /**
     * Assigned items marked done whose updatedAt falls in [start, end] (used as completion day).
     */
    async findAssignedCompletedInRange(
        assigneeId: string,
        start: Date,
        end: Date
    ): Promise<Item[]> {
        const collection = await this.ensureCollection();
        const query: Record<string, unknown> = {
            assigneeId: this.toObjectId(assigneeId),
            status: 'done' as const,
            updatedAt: { $gte: start, $lte: end },
        };
        const itemDocs = await collection
            .find(query as any)
            .sort({ updatedAt: 1 })
            .toArray();
        return itemDocs.map(doc => this.documentToItem(doc));
    }

    /**
     * Find items by assignee
     */
    async findByAssignee(
        assigneeId: string,
        options?: ItemQueryFilters
    ): Promise<Item[]> {
        const collection = await this.ensureCollection();
        const query: Record<string, unknown> = {
            assigneeId: this.toObjectId(assigneeId),
        };
        if (options) {
            const { skip, limit, ...rest } = options;
            this.applyItemFilters(query, rest);
        }

        let cursor = collection.find(query as any).sort({ updatedAt: -1 });

        if (options?.skip) {
            cursor = cursor.skip(options.skip);
        }
        if (options?.limit) {
            cursor = cursor.limit(options.limit);
        }

        const itemDocs = await cursor.toArray();
        return itemDocs.map(doc => this.documentToItem(doc));
    }

    /**
     * Count items assigned to a user with optional filters (no pagination).
     */
    async countByAssignee(
        assigneeId: string,
        filters?: Omit<ItemQueryFilters, 'skip' | 'limit'>
    ): Promise<number> {
        const collection = await this.ensureCollection();
        const query: Record<string, unknown> = {
            assigneeId: this.toObjectId(assigneeId),
        };
        if (filters) {
            this.applyItemFilters(query, filters);
        }
        return await collection.countDocuments(query as any);
    }

    async findByCreator(
        createdByUserId: string,
        options?: ItemQueryFilters
    ): Promise<Item[]> {
        const collection = await this.ensureCollection();
        const query: Record<string, unknown> = {
            createdByUserId: this.toObjectId(createdByUserId),
        };
        if (options) {
            const { skip, limit, ...rest } = options;
            this.applyItemFilters(query, rest);
        }

        let cursor = collection.find(query as any).sort({ updatedAt: -1 });
        if (options?.skip) cursor = cursor.skip(options.skip);
        if (options?.limit) cursor = cursor.limit(options.limit);

        const itemDocs = await cursor.toArray();
        return itemDocs.map(doc => this.documentToItem(doc));
    }

    async countByCreator(
        createdByUserId: string,
        filters?: Omit<ItemQueryFilters, 'skip' | 'limit'>
    ): Promise<number> {
        const collection = await this.ensureCollection();
        const query: Record<string, unknown> = {
            createdByUserId: this.toObjectId(createdByUserId),
        };
        if (filters) {
            this.applyItemFilters(query, filters);
        }
        return collection.countDocuments(query as any);
    }

    async findByUserParticipation(
        userId: string,
        options?: ItemQueryFilters
    ): Promise<Item[]> {
        const collection = await this.ensureCollection();
        const query: Record<string, unknown> = {
            $or: [
                { createdByUserId: this.toObjectId(userId) },
                { assigneeId: this.toObjectId(userId) },
            ],
        };
        if (options) {
            const { skip, limit, q, ...rest } = options;
            this.applyItemFilters(query, rest);
            this.applySearchFilter(query, q);
        }

        let cursor = collection.find(query as any).sort({ updatedAt: -1 });
        if (options?.skip) cursor = cursor.skip(options.skip);
        if (options?.limit) cursor = cursor.limit(options.limit);

        const itemDocs = await cursor.toArray();
        return itemDocs.map(doc => this.documentToItem(doc));
    }

    async countByUserParticipation(
        userId: string,
        filters?: Omit<ItemQueryFilters, 'skip' | 'limit'>
    ): Promise<number> {
        const collection = await this.ensureCollection();
        const query: Record<string, unknown> = {
            $or: [
                { createdByUserId: this.toObjectId(userId) },
                { assigneeId: this.toObjectId(userId) },
            ],
        };
        if (filters) {
            const { q, ...rest } = filters;
            this.applyItemFilters(query, rest);
            this.applySearchFilter(query, q);
        }
        return collection.countDocuments(query as any);
    }

    /**
     * Find items by project with optional filters
     */
    async findByProject(projectId: string, filters?: ItemQueryFilters): Promise<Item[]> {
        const collection = await this.ensureCollection();
        const query: Record<string, unknown> = {
            projectId: this.toObjectId(projectId),
        };
        if (filters) {
            const { skip, limit, ...rest } = filters;
            this.applyItemFilters(query, rest);
        }

        let cursor = collection.find(query as any).sort({ updatedAt: -1 });

        if (filters?.skip) {
            cursor = cursor.skip(filters.skip);
        }
        if (filters?.limit) {
            cursor = cursor.limit(filters.limit);
        }

        const itemDocs = await cursor.toArray();
        return itemDocs.map(doc => this.documentToItem(doc));
    }

    /**
     * Update item
     */
    async update(id: string, updates: Partial<Omit<Item, '_id' | 'createdAt' | 'updatedAt'>>): Promise<Item | null> {
        const collection = await this.ensureCollection();

        const updateDoc: any = {
            ...updates,
            updatedAt: new Date(),
        };

        // Sanitize string fields
        if (updates.title) {
            updateDoc.title = sanitizeString(updates.title);
        }
        if (updates.description) {
            updateDoc.description = sanitizeString(updates.description);
        }
        if (updates.tags) {
            updateDoc.tags = sanitizeStringArray(updates.tags);
        }

        // Convert string IDs to ObjectIds
        if (updates.projectId) {
            updateDoc.projectId = this.toObjectId(updates.projectId);
        }
        if (updates.assigneeId) {
            updateDoc.assigneeId = this.toObjectId(updates.assigneeId);
        }
        if (updates.createdByUserId) {
            updateDoc.createdByUserId = this.toObjectId(updates.createdByUserId);
        }
        // Handle roadmap reference updates. Clearing a field requires $unset
        // (BSON omits undefined values from $set, so $set: undefined is a no-op).
        const unsetDoc: Record<string, ''> = {};
        if ('roadmapId' in updates) {
            if (updates.roadmapId) {
                updateDoc.roadmapId = this.toObjectId(updates.roadmapId);
            } else {
                delete updateDoc.roadmapId;
                unsetDoc.roadmapId = '';
            }
        }
        if ('roadmapTaskId' in updates) {
            if (updates.roadmapTaskId) {
                updateDoc.roadmapTaskId = updates.roadmapTaskId;
            } else {
                delete updateDoc.roadmapTaskId;
                unsetDoc.roadmapTaskId = '';
            }
        }

        const updateFilter = Object.keys(unsetDoc).length > 0
            ? { $set: updateDoc, $unset: unsetDoc }
            : { $set: updateDoc };

        const result = await collection.findOneAndUpdate(
            { _id: this.toObjectId(id) } as any,
            updateFilter,
            { returnDocument: 'after' }
        );

        if (!result) return null;

        return this.documentToItem(result);
    }

    /**
     * Delete item
     */
    async delete(id: string): Promise<boolean> {
        const collection = await this.ensureCollection();
        const result = await collection.deleteOne({ _id: this.toObjectId(id) } as any);
        return result.deletedCount > 0;
    }

    /**
     * Find all items across all assignees with optional filters (team-wide view)
     */
    async findAll(filters?: ItemQueryFilters): Promise<Item[]> {
        const collection = await this.ensureCollection();
        const query: Record<string, unknown> = {};
        if (filters) {
            const { skip, limit, ...rest } = filters;
            this.applyItemFilters(query, rest);
        }

        let cursor = collection.find(query as any).sort({ updatedAt: -1 });
        if (filters?.skip) cursor = cursor.skip(filters.skip);
        if (filters?.limit) cursor = cursor.limit(filters.limit);

        const docs = await cursor.toArray();
        return docs.map(doc => this.documentToItem(doc));
    }

    /**
     * Count all items across all assignees with optional filters
     */
    async countAll(filters?: Omit<ItemQueryFilters, 'skip' | 'limit'>): Promise<number> {
        const collection = await this.ensureCollection();
        const query: Record<string, unknown> = {};
        if (filters) this.applyItemFilters(query, filters);
        return collection.countDocuments(query as any);
    }

    /**
     * Count items by project with optional filters
     */
    async countByProject(
        projectId: string,
        filters?: Omit<ItemQueryFilters, 'skip' | 'limit'>
    ): Promise<number> {
        const collection = await this.ensureCollection();
        const query: Record<string, unknown> = {
            projectId: this.toObjectId(projectId),
        };
        if (filters) {
            this.applyItemFilters(query, filters);
        }

        return await collection.countDocuments(query as any);
    }

    /**
     * Count items across multiple projects with optional filters.
     */
    async countByProjects(
        projectIds: string[],
        filters?: Omit<ItemQueryFilters, 'skip' | 'limit'>
    ): Promise<number> {
        const uniqueProjectIds = [...new Set(projectIds)];
        if (uniqueProjectIds.length === 0) {
            return 0;
        }

        const collection = await this.ensureCollection();
        const query: Record<string, unknown> = {
            projectId: { $in: uniqueProjectIds.map(projectId => this.toObjectId(projectId)) },
        };
        if (filters) {
            this.applyItemFilters(query, filters);
        }

        return await collection.countDocuments(query as Filter<ItemDocument>);
    }

    /**
     * Count items per project across multiple projects with optional filters.
     */
    async countByProjectsGrouped(
        projectIds: string[],
        filters?: Omit<ItemQueryFilters, 'skip' | 'limit'>
    ): Promise<Map<string, number>> {
        const uniqueProjectIds = [...new Set(projectIds)];
        const counts = new Map(uniqueProjectIds.map(projectId => [projectId, 0]));
        if (uniqueProjectIds.length === 0) {
            return counts;
        }

        const collection = await this.ensureCollection();
        const query: Record<string, unknown> = {
            projectId: { $in: uniqueProjectIds.map(projectId => this.toObjectId(projectId)) },
        };
        if (filters) {
            this.applyItemFilters(query, filters);
        }

        const groupedCounts = await collection.aggregate<{ _id: ObjectId; count: number }>([
            { $match: query as Filter<ItemDocument> },
            { $group: { _id: '$projectId', count: { $sum: 1 } } },
        ]).toArray();

        for (const groupedCount of groupedCounts) {
            counts.set(groupedCount._id.toString(), groupedCount.count);
        }

        return counts;
    }

    /**
     * Count task statuses per project across multiple projects.
     */
    async countTasksByStatusGrouped(projectIds: string[]): Promise<Map<string, TaskStatusBreakdown>> {
        const uniqueProjectIds = [...new Set(projectIds)];
        const createEmptyBreakdown = (): TaskStatusBreakdown => ({
            todo: 0,
            in_progress: 0,
            blocked: 0,
            done: 0,
        });
        const counts = new Map(uniqueProjectIds.map(projectId => [projectId, createEmptyBreakdown()]));
        if (uniqueProjectIds.length === 0) {
            return counts;
        }

        const collection = await this.ensureCollection();
        const groupedCounts = await collection.aggregate<{ _id: { projectId: ObjectId; status: keyof TaskStatusBreakdown }; count: number }>([
            {
                $match: {
                    projectId: { $in: uniqueProjectIds.map(projectId => this.toObjectId(projectId)) },
                    type: 'task',
                    status: { $in: ['todo', 'in_progress', 'blocked', 'done'] },
                },
            },
            { $group: { _id: { projectId: '$projectId', status: '$status' }, count: { $sum: 1 } } },
        ]).toArray();

        for (const groupedCount of groupedCounts) {
            const projectId = groupedCount._id.projectId.toString();
            const breakdown = counts.get(projectId) ?? createEmptyBreakdown();
            breakdown[groupedCount._id.status] = groupedCount.count;
            counts.set(projectId, breakdown);
        }

        return counts;
    }

    /**
     * Add image to bug item
     */
    async addImage(itemId: string, imageUrl: string): Promise<void> {
        const collection = await this.ensureCollection();
        const bugImage: BugImageDocument = {
            _id: new ObjectId(),
            itemId: this.toObjectId(itemId),
            imageUrl,
            uploadedAt: new Date(),
        };

        await collection.updateOne(
            { _id: this.toObjectId(itemId) } as any,
            { $push: { images: bugImage } as any }
        );
    }

    /**
     * Create indexes for the items collection
     */
    async createIndexes(): Promise<void> {
        const collection = await this.ensureCollection();
        await collection.createIndex({ assigneeId: 1 });
        await collection.createIndex({ projectId: 1 });
        await collection.createIndex({ status: 1 });
        await collection.createIndex({ createdAt: -1 });
        await collection.createIndex({ tags: 1 });
        await collection.createIndex({ priority: 1 });
        await collection.createIndex({ dueDate: 1 });
        await collection.createIndex({ roadmapId: 1 });
        await collection.createIndex({ assigneeId: 1, createdAt: -1 });
        await collection.createIndex({ assigneeId: 1, updatedAt: -1 });
        await collection.createIndex({ createdByUserId: 1, createdAt: -1 });
        await collection.createIndex({ createdByUserId: 1, updatedAt: -1 });
    }

    /**
     * Find all items linked to a specific roadmap
     */
    async findByRoadmap(roadmapId: string): Promise<Item[]> {
        const collection = await this.ensureCollection();
        const docs = await collection
            .find({ roadmapId: this.toObjectId(roadmapId) } as any)
            .sort({ createdAt: -1 })
            .toArray();
        return docs.map(doc => this.documentToItem(doc));
    }

    /**
     * Convert ItemDocument to Item
     */
    private documentToItem(doc: ItemDocument): Item {
        return {
            _id: doc._id.toString(),
            title: doc.title,
            description: doc.description,
            type: doc.type,
            status: doc.status,
            priority: doc.priority,
            projectId: doc.projectId.toString(),
            assigneeId: doc.assigneeId?.toString(),
            createdByUserId: doc.createdByUserId.toString(),
            tags: doc.tags,
            dueDate: doc.dueDate,
            images: doc.images.map(img => ({
                _id: img._id.toString(),
                itemId: img.itemId.toString(),
                imageUrl: img.imageUrl,
                uploadedAt: img.uploadedAt,
            })),
            roadmapId: doc.roadmapId?.toString(),
            roadmapTaskId: doc.roadmapTaskId,
            createdAt: doc.createdAt,
            updatedAt: doc.updatedAt,
        };
    }
}
