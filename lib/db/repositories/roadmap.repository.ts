import { ObjectId } from 'mongodb';
import { BaseRepository } from '../../mongodb';
import type {
    Roadmap,
    RoadmapDocument,
    CreateRoadmapData,
    UpdateRoadmapData,
    RoadmapStatus,
    RoadmapTask,
} from '../../types/roadmap.types';

export interface RoadmapQueryOptions {
    status?: RoadmapStatus;
    skip?: number;
    limit?: number;
}

export class RoadmapRepository extends BaseRepository<RoadmapDocument> {
    constructor() {
        super('roadmaps');
    }

    // ─── Create ──────────────────────────────────────────────────────────────────

    async create(data: CreateRoadmapData): Promise<Roadmap> {
        const collection = await this.ensureCollection();
        const now = new Date();

        const doc: Omit<RoadmapDocument, '_id'> = {
            title: data.title.trim(),
            description: data.description.trim(),
            featureDescription: data.featureDescription.trim(),
            phases: data.phases,
            createdByUserId: this.toObjectId(data.createdByUserId),
            collaboratorUserIds: (data.collaboratorUserIds ?? []).map(id =>
                this.toObjectId(id)
            ),
            status: data.status ?? 'draft',
            tags: data.tags ?? [],
            createdAt: now,
            updatedAt: now,
        };

        const result = await collection.insertOne(doc as RoadmapDocument);
        return this.documentToRoadmap({ ...doc, _id: result.insertedId } as RoadmapDocument);
    }

    // ─── Read ─────────────────────────────────────────────────────────────────────

    async findById(id: string): Promise<Roadmap | null> {
        const collection = await this.ensureCollection();
        const doc = await collection.findOne({ _id: this.toObjectId(id) } as any);
        if (!doc) return null;
        return this.documentToRoadmap(doc);
    }

    /**
     * Find roadmaps where the user is the creator OR a collaborator.
     */
    async findByCreatorOrCollaborator(
        userId: string,
        options?: RoadmapQueryOptions
    ): Promise<Roadmap[]> {
        const collection = await this.ensureCollection();
        const oid = this.toObjectId(userId);
        const query: Record<string, unknown> = {
            $or: [{ createdByUserId: oid }, { collaboratorUserIds: oid }],
        };
        if (options?.status) query.status = options.status;

        let cursor = collection.find(query as any).sort({ updatedAt: -1 });
        if (options?.skip) cursor = cursor.skip(options.skip);
        if (options?.limit) cursor = cursor.limit(options.limit);

        const docs = await cursor.toArray();
        return docs.map(d => this.documentToRoadmap(d));
    }

    async countByCreatorOrCollaborator(
        userId: string,
        options?: Omit<RoadmapQueryOptions, 'skip' | 'limit'>
    ): Promise<number> {
        const collection = await this.ensureCollection();
        const oid = this.toObjectId(userId);
        const query: Record<string, unknown> = {
            $or: [{ createdByUserId: oid }, { collaboratorUserIds: oid }],
        };
        if (options?.status) query.status = options.status;
        return collection.countDocuments(query as any);
    }

    async findAll(options?: RoadmapQueryOptions): Promise<Roadmap[]> {
        const collection = await this.ensureCollection();
        const query: Record<string, unknown> = {};
        if (options?.status) query.status = options.status;

        let cursor = collection.find(query as any).sort({ updatedAt: -1 });
        if (options?.skip) cursor = cursor.skip(options.skip);
        if (options?.limit) cursor = cursor.limit(options.limit);

        const docs = await cursor.toArray();
        return docs.map(d => this.documentToRoadmap(d));
    }

    async countAll(options?: Omit<RoadmapQueryOptions, 'skip' | 'limit'>): Promise<number> {
        const collection = await this.ensureCollection();
        const query: Record<string, unknown> = {};
        if (options?.status) query.status = options.status;
        return collection.countDocuments(query as any);
    }

    // ─── Update ───────────────────────────────────────────────────────────────────

    async update(id: string, updates: UpdateRoadmapData): Promise<Roadmap | null> {
        const collection = await this.ensureCollection();

        const setDoc: Record<string, unknown> = { updatedAt: new Date() };

        if (updates.title !== undefined) setDoc.title = updates.title.trim();
        if (updates.description !== undefined) setDoc.description = updates.description.trim();
        if (updates.featureDescription !== undefined) setDoc.featureDescription = updates.featureDescription.trim();
        if (updates.phases !== undefined) setDoc.phases = updates.phases;
        if (updates.status !== undefined) setDoc.status = updates.status;
        if (updates.tags !== undefined) setDoc.tags = updates.tags;
        if (updates.lastSyncedAt !== undefined) setDoc.lastSyncedAt = updates.lastSyncedAt;
        if (updates.collaboratorUserIds !== undefined) {
            setDoc.collaboratorUserIds = updates.collaboratorUserIds.map(id =>
                this.toObjectId(id)
            );
        }

        const result = await collection.findOneAndUpdate(
            { _id: this.toObjectId(id) } as any,
            { $set: setDoc },
            { returnDocument: 'after' }
        );

        if (!result) return null;
        return this.documentToRoadmap(result);
    }

    /**
     * Update the linkedTaskIds array for a specific task within a roadmap.
     * Iterates through phases → milestones → tasks to find the matching task by id.
     */
    async updateTaskLinkedItems(
        roadmapId: string,
        roadmapTaskId: string,
        linkedTaskIds: string[]
    ): Promise<void> {
        // We need to fetch the roadmap, mutate in memory, then save phases back.
        // MongoDB's nested array update with positional operators is complex for
        // 3-level nesting; a full-document phases update is simpler and correct here.
        const roadmap = await this.findById(roadmapId);
        if (!roadmap) return;

        let modified = false;
        for (const phase of roadmap.phases) {
            for (const milestone of phase.milestones) {
                for (const task of milestone.tasks) {
                    if (task.id === roadmapTaskId) {
                        task.linkedTaskIds = linkedTaskIds;
                        modified = true;
                    }
                }
            }
        }

        if (modified) {
            await this.update(roadmapId, { phases: roadmap.phases });
        }
    }

    /**
     * Apply a partial update to a single task within a roadmap (located by id).
     * Walks phases → milestones → tasks to find the matching task by id.
     * Does NOT allow mutating `id`, `linkedTaskIds`, or `order` here — those are
     * managed by dedicated methods (e.g. updateTaskLinkedItems).
     */
    async updateTask(
        roadmapId: string,
        taskId: string,
        updates: Partial<Omit<RoadmapTask, 'id' | 'linkedTaskIds' | 'order'>>
    ): Promise<Roadmap | null> {
        const roadmap = await this.findById(roadmapId);
        if (!roadmap) return null;

        let modified = false;
        for (const phase of roadmap.phases) {
            for (const milestone of phase.milestones) {
                for (const task of milestone.tasks) {
                    if (task.id === taskId) {
                        if (updates.title !== undefined) task.title = updates.title;
                        if (updates.objective !== undefined) task.objective = updates.objective;
                        if (updates.implementation !== undefined) task.implementation = updates.implementation;
                        if (updates.testRequirements !== undefined) task.testRequirements = updates.testRequirements;
                        if (updates.demoDescription !== undefined) task.demoDescription = updates.demoDescription;
                        if (updates.estimatedHours !== undefined) task.estimatedHours = updates.estimatedHours;
                        if (updates.tags !== undefined) task.tags = updates.tags;
                        if (updates.completed !== undefined) task.completed = updates.completed;
                        modified = true;
                    }
                }
            }
        }

        if (!modified) return null;
        return this.update(roadmapId, { phases: roadmap.phases });
    }

    /**
     * Touch lastSyncedAt — called when a linked work item changes status.
     */
    async touchLastSyncedAt(roadmapId: string): Promise<void> {
        const collection = await this.ensureCollection();
        await collection.updateOne(
            { _id: this.toObjectId(roadmapId) } as any,
            { $set: { lastSyncedAt: new Date(), updatedAt: new Date() } }
        );
    }

    /**
     * Returns the updatedAt date for a roadmap (used for sync polling).
     */
    async getLastModified(id: string): Promise<{ updatedAt: Date; createdByUserId: string } | null> {
        const collection = await this.ensureCollection();
        const doc = await collection.findOne(
            { _id: this.toObjectId(id) } as any,
            { projection: { updatedAt: 1, createdByUserId: 1 } }
        );
        if (!doc) return null;
        return {
            updatedAt: doc.updatedAt,
            createdByUserId: doc.createdByUserId.toString(),
        };
    }

    // ─── Delete ───────────────────────────────────────────────────────────────────

    async delete(id: string): Promise<boolean> {
        const collection = await this.ensureCollection();
        const result = await collection.deleteOne({ _id: this.toObjectId(id) } as any);
        return result.deletedCount > 0;
    }

    // ─── Indexes ──────────────────────────────────────────────────────────────────

    async createIndexes(): Promise<void> {
        const collection = await this.ensureCollection();
        await Promise.all([
            collection.createIndex({ createdByUserId: 1 }),
            collection.createIndex({ collaboratorUserIds: 1 }),
            collection.createIndex({ status: 1 }),
            collection.createIndex({ updatedAt: -1 }),
            collection.createIndex({ createdByUserId: 1, updatedAt: -1 }),
        ]);
    }

    // ─── Document conversion ──────────────────────────────────────────────────────

    private documentToRoadmap(doc: RoadmapDocument): Roadmap {
        return {
            _id: doc._id.toString(),
            title: doc.title,
            description: doc.description,
            featureDescription: doc.featureDescription,
            phases: doc.phases,
            createdByUserId: doc.createdByUserId.toString(),
            collaboratorUserIds: doc.collaboratorUserIds.map((id: ObjectId) => id.toString()),
            status: doc.status,
            tags: doc.tags,
            lastSyncedAt: doc.lastSyncedAt,
            createdAt: doc.createdAt,
            updatedAt: doc.updatedAt,
        };
    }
}
