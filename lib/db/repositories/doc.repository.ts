import { SEED_TREE, SeedNode } from '../seed-data';
import { Filter, ObjectId } from 'mongodb';
import { BaseRepository } from '../../mongodb';
import { CreateDocNodeInput, DocNode, UpdateDocNodeInput } from '../../types/doc.types';
import { sanitizeString } from '../../utils/validators';
import { computeContentHash } from '../../utils/content-hash';

// ---------------------------------------------------------------------------
// Internal MongoDB document shape
// ---------------------------------------------------------------------------

interface DocNodeDocument extends Omit<DocNode, '_id' | 'createdByUserId' | 'updatedByUserId' | 'parentId'> {
    _id: ObjectId;
    parentId: ObjectId | null;
    createdByUserId: ObjectId;
    updatedByUserId: ObjectId;
}

// ---------------------------------------------------------------------------
// Seed data: top-level spaces (parentId: null) + their default child pages
// ---------------------------------------------------------------------------



// ---------------------------------------------------------------------------
// Repository
// ---------------------------------------------------------------------------

export class DocRepository extends BaseRepository<DocNodeDocument> {
    constructor() {
        super('docs');
    }

    // -----------------------------------------------------------------------
    // Write operations
    // -----------------------------------------------------------------------

    async create(input: CreateDocNodeInput, userId: string): Promise<DocNode> {
        const collection = await this.ensureCollection();
        const now = new Date();
        const parentOid = input.parentId ? this.toObjectId(input.parentId) : null;

        const slug = await this.uniqueSlugUnderParent(input.title, parentOid);

        // Default order = last sibling
        let order = input.order;
        if (order === undefined) {
            const siblingCount = await collection.countDocuments({ parentId: parentOid } as Filter<DocNodeDocument>);
            order = siblingCount;
        }
        const contentHash = computeContentHash(input.content);

        const doc: Omit<DocNodeDocument, '_id'> = {
            title: sanitizeString(input.title),
            slug,
            parentId: parentOid,
            order,
            ...(input.nodeType ? { nodeType: input.nodeType } : {}),
            ...(input.status ? { status: input.status } : {}),
            ...(input.draft !== undefined ? { draft: input.draft } : {}),
            ...(input.productArea ? { productArea: input.productArea } : {}),
            ...(input.tags?.length ? { tags: input.tags } : {}),
            summary: input.summary ? sanitizeString(input.summary) : undefined,
            content: input.content?.trim() || undefined,
            ...(input.mediaUrl ? { mediaUrl: input.mediaUrl } : {}),
            ...(input.mediaType ? { mediaType: input.mediaType } : {}),
            ...(input.fileName ? { fileName: input.fileName } : {}),
            ...(input.fileSize ? { fileSize: input.fileSize } : {}),
            ...(contentHash ? { contentHash } : {}),
            createdByUserId: this.toObjectId(userId),
            updatedByUserId: this.toObjectId(userId),
            createdAt: now,
            updatedAt: now,
        };

        const result = await collection.insertOne(doc as DocNodeDocument);
        return this.toDocNode({ ...doc, _id: result.insertedId } as DocNodeDocument);
    }

    async update(id: string, input: UpdateDocNodeInput, userId: string): Promise<DocNode | null> {
        const collection = await this.ensureCollection();
        const $set: Partial<DocNodeDocument> = {
            updatedByUserId: this.toObjectId(userId),
            updatedAt: new Date(),
        };

        if (input.title !== undefined) $set.title = sanitizeString(input.title);
        if (input.summary !== undefined) $set.summary = input.summary ? sanitizeString(input.summary) : undefined;
        const $unset: Record<string, ''> = {};
        if (input.content !== undefined) {
            $set.content = input.content;
            const hash = computeContentHash(input.content);
            if (hash) $set.contentHash = hash;
            else $unset.contentHash = '';
        }
        if (input.mediaUrl !== undefined) $set.mediaUrl = input.mediaUrl;
        if (input.mediaType !== undefined) $set.mediaType = input.mediaType;
        if (input.fileName !== undefined) $set.fileName = input.fileName;
        if (input.fileSize !== undefined) $set.fileSize = input.fileSize;
        if (input.order !== undefined) $set.order = input.order;
        if (input.nodeType !== undefined) $set.nodeType = input.nodeType;
        if (input.status !== undefined) $set.status = input.status;
        if (input.draft !== undefined) $set.draft = input.draft;
        if (input.productArea !== undefined) $set.productArea = input.productArea;
        if (input.tags !== undefined) $set.tags = input.tags;
        if ('parentId' in input) {
            const newParent = input.parentId ? this.toObjectId(input.parentId) : null;
            $set.parentId = newParent;

            // Moving under a parent that already has a sibling with this slug would
            // violate the unique {parentId, slug} index.
            const current = await collection.findOne({ _id: this.toObjectId(id) } as Filter<DocNodeDocument>);
            if (current && String(current.parentId ?? '') !== String(newParent ?? '')) {
                const clash = await collection.findOne({
                    parentId: newParent,
                    slug: current.slug,
                    _id: { $ne: current._id },
                } as Filter<DocNodeDocument>);
                if (clash) {
                    $set.slug = await this.uniqueSlugUnderParent(input.title ?? current.title, newParent);
                }
            }
        }

        const result = await collection.findOneAndUpdate(
            { _id: this.toObjectId(id) } as Filter<DocNodeDocument>,
            Object.keys($unset).length ? { $set, $unset } : { $set },
            { returnDocument: 'after' },
        );

        return result ? this.toDocNode(result) : null;
    }

    /**
     * Set sibling order to match `orderedIds` (index = order). Children of the
     * parent that are not listed keep their relative order and go after.
     */
    async reorderChildren(parentId: string | null, orderedIds: string[], userId: string): Promise<number> {
        const collection = await this.ensureCollection();
        const parentOid = parentId ? this.toObjectId(parentId) : null;
        const children = await collection
            .find({ parentId: parentOid } as Filter<DocNodeDocument>, { projection: { _id: 1, order: 1, title: 1 } })
            .sort({ order: 1, title: 1 })
            .toArray();

        const childIds = new Set(children.map(c => c._id.toString()));
        const listed = orderedIds.filter(id => childIds.has(id));
        const listedSet = new Set(listed);
        const finalOrder = [...listed, ...children.map(c => c._id.toString()).filter(id => !listedSet.has(id))];
        if (finalOrder.length === 0) return 0;

        const now = new Date();
        const userOid = this.toObjectId(userId);
        const result = await collection.bulkWrite(
            finalOrder.map((id, index) => ({
                updateOne: {
                    filter: { _id: this.toObjectId(id), parentId: parentOid } as Filter<DocNodeDocument>,
                    update: { $set: { order: index, updatedAt: now, updatedByUserId: userOid } },
                },
            })),
        );
        return result.modifiedCount;
    }

    /**
     * Re-insert a previously deleted node with its original _id (undo).
     * Re-slugs if another sibling took the slug in the meantime.
     */
    async restore(node: DocNode): Promise<DocNode> {
        const collection = await this.ensureCollection();
        const parentOid = node.parentId ? this.toObjectId(node.parentId) : null;
        const clash = await collection.findOne({ parentId: parentOid, slug: node.slug } as Filter<DocNodeDocument>);
        const slug = clash ? await this.uniqueSlugUnderParent(node.title, parentOid) : node.slug;

        const { _id, parentId: _p, createdByUserId, updatedByUserId, ...rest } = node;
        const doc: DocNodeDocument = {
            ...(rest as Omit<DocNodeDocument, '_id' | 'parentId' | 'createdByUserId' | 'updatedByUserId'>),
            _id: this.toObjectId(_id),
            slug,
            parentId: parentOid,
            createdByUserId: this.toObjectId(createdByUserId),
            updatedByUserId: this.toObjectId(updatedByUserId),
            createdAt: new Date(node.createdAt),
            updatedAt: new Date(node.updatedAt),
        };
        await collection.insertOne(doc);
        return this.toDocNode(doc);
    }

    /** Overwrite every mutable field with a snapshot (undo of update/move/rename). */
    async replaceWithSnapshot(node: DocNode): Promise<DocNode | null> {
        const collection = await this.ensureCollection();
        const oid = this.toObjectId(node._id);
        const parentOid = node.parentId ? this.toObjectId(node.parentId) : null;
        const clash = await collection.findOne({
            parentId: parentOid,
            slug: node.slug,
            _id: { $ne: oid },
        } as Filter<DocNodeDocument>);
        const slug = clash ? await this.uniqueSlugUnderParent(node.title, parentOid) : node.slug;

        const { _id, parentId: _p, createdByUserId, updatedByUserId, ...rest } = node;
        const replacement: Omit<DocNodeDocument, '_id'> = {
            ...(rest as Omit<DocNodeDocument, '_id' | 'parentId' | 'createdByUserId' | 'updatedByUserId'>),
            slug,
            parentId: parentOid,
            createdByUserId: this.toObjectId(createdByUserId),
            updatedByUserId: this.toObjectId(updatedByUserId),
            createdAt: new Date(node.createdAt),
            updatedAt: new Date(node.updatedAt),
        };
        const result = await collection.findOneAndReplace(
            { _id: oid } as Filter<DocNodeDocument>,
            replacement as DocNodeDocument,
            { returnDocument: 'after' },
        );
        return result ? this.toDocNode(result) : null;
    }

    async delete(id: string): Promise<boolean> {
        const collection = await this.ensureCollection();
        const result = await collection.deleteOne({ _id: this.toObjectId(id) } as Filter<DocNodeDocument>);
        return result.deletedCount === 1;
    }

    // -----------------------------------------------------------------------
    // Read operations
    // -----------------------------------------------------------------------

    async findById(id: string): Promise<DocNode | null> {
        const collection = await this.ensureCollection();
        const doc = await collection.findOne({ _id: this.toObjectId(id) } as Filter<DocNodeDocument>);
        return doc ? this.toDocNode(doc) : null;
    }

    async findManyByIds(ids: string[]): Promise<DocNode[]> {
        const valid = [...new Set(ids)].filter(id => ObjectId.isValid(id));
        if (valid.length === 0) return [];
        const collection = await this.ensureCollection();
        const docs = await collection
            .find({ _id: { $in: valid.map(id => this.toObjectId(id)) } } as Filter<DocNodeDocument>)
            .toArray();
        return docs.map(d => this.toDocNode(d));
    }

    async findByContentHash(hash: string): Promise<DocNode[]> {
        const collection = await this.ensureCollection();
        const docs = await collection.find({ contentHash: hash } as Filter<DocNodeDocument>).limit(10).toArray();
        return docs.map(d => this.toDocNode(d));
    }

    /** Slug a new node with this title would get under the parent. */
    async previewSlug(title: string, parentId: string | null): Promise<string> {
        return this.uniqueSlugUnderParent(title, parentId ? this.toObjectId(parentId) : null);
    }

    /**
     * Every node with the light fields the AI outline needs (no content).
     */
    async fetchOutlineNodes(): Promise<Array<Pick<DocNode, '_id' | 'title' | 'slug' | 'parentId' | 'order' | 'summary' | 'nodeType' | 'updatedAt' | 'fileName' | 'tags'>>> {
        const collection = await this.ensureCollection();
        const docs = await collection
            .find({}, {
                projection: {
                    title: 1, slug: 1, parentId: 1, order: 1, summary: 1,
                    nodeType: 1, updatedAt: 1, fileName: 1, tags: 1,
                },
            })
            .sort({ parentId: 1, order: 1, title: 1 })
            .toArray();

        return docs.map(d => ({
            _id: d._id.toString(),
            title: d.title,
            slug: d.slug,
            parentId: d.parentId ? d.parentId.toString() : null,
            order: d.order,
            summary: d.summary,
            nodeType: d.nodeType,
            updatedAt: d.updatedAt,
            fileName: d.fileName,
            tags: d.tags,
        }));
    }

    /** Every node that has content — for whole-library duplicate scans. */
    async fetchAllWithContent(limit = 2000): Promise<Array<Pick<DocNode, '_id' | 'title' | 'parentId' | 'content' | 'contentHash' | 'updatedAt'>>> {
        const collection = await this.ensureCollection();
        const docs = await collection
            .find({ content: { $exists: true, $ne: '' } } as Filter<DocNodeDocument>, {
                projection: { title: 1, parentId: 1, content: 1, contentHash: 1, updatedAt: 1 },
            })
            .limit(limit)
            .toArray();
        return docs.map(d => ({
            _id: d._id.toString(),
            title: d.title,
            parentId: d.parentId ? d.parentId.toString() : null,
            content: d.content,
            contentHash: d.contentHash,
            updatedAt: d.updatedAt,
        }));
    }

    /** Nodes that have content but no contentHash yet (created before hashing existed). */
    async backfillContentHashes(): Promise<number> {
        const collection = await this.ensureCollection();
        const docs = await collection
            .find({ content: { $exists: true, $ne: '' }, contentHash: { $exists: false } } as Filter<DocNodeDocument>, {
                projection: { content: 1 },
            })
            .toArray();
        const ops = docs
            .map(d => ({ id: d._id, hash: computeContentHash(d.content) }))
            .filter((x): x is { id: ObjectId; hash: string } => !!x.hash)
            .map(x => ({
                updateOne: {
                    filter: { _id: x.id } as Filter<DocNodeDocument>,
                    update: { $set: { contentHash: x.hash } },
                },
            }));
        if (ops.length === 0) return 0;
        const result = await collection.bulkWrite(ops);
        return result.modifiedCount;
    }

    /** Direct children of a given parent, sorted by order then title. */
    async findChildren(parentId: string | null): Promise<DocNode[]> {
        const collection = await this.ensureCollection();
        const filter = { parentId: parentId ? this.toObjectId(parentId) : null } as Filter<DocNodeDocument>;
        const docs = await collection.find(filter).sort({ order: 1, title: 1 }).toArray();
        return docs.map(d => this.toDocNode(d));
    }

    /** Count direct children of a parent without loading them. */
    async countChildren(parentId: string | null): Promise<number> {
        const collection = await this.ensureCollection();
        const filter = { parentId: parentId ? this.toObjectId(parentId) : null } as Filter<DocNodeDocument>;
        return collection.countDocuments(filter);
    }

    /**
     * Walk the slug path array (each element is a slug segment) starting from
     * the top level, resolving one segment per parent.
     * Returns null if any segment doesn't resolve.
     */
    async resolveSlugPath(slugs: string[]): Promise<DocNode | null> {
        const collection = await this.ensureCollection();
        let parentId: ObjectId | null = null;

        for (let i = 0; i < slugs.length; i++) {
            const doc: DocNodeDocument | null = await collection.findOne({
                slug: slugs[i],
                parentId,
            } as Filter<DocNodeDocument>);
            if (!doc) return null;
            if (i === slugs.length - 1) return this.toDocNode(doc);
            parentId = doc._id;
        }
        return null;
    }

    /**
     * Build the ancestor chain for a node (from root to direct parent).
     * Uses $graphLookup — single round trip regardless of tree depth.
     */
    async getAncestors(node: DocNode): Promise<DocNode[]> {
        if (!node.parentId) return [];
        const db = await this.ensureCollection();

        // $graphLookup walks parentId → _id upward from the starting node
        const result = await db.aggregate<DocNodeDocument & { depth: number }>([
            { $match: { _id: this.toObjectId(node._id) } },
            {
                $graphLookup: {
                    from: this.collectionName,
                    startWith: '$parentId',
                    connectFromField: 'parentId',
                    connectToField: '_id',
                    as: 'ancestors',
                    maxDepth: 20,
                    depthField: 'depth',
                },
            },
            { $unwind: '$ancestors' },
            { $replaceRoot: { newRoot: { $mergeObjects: ['$ancestors', { depth: '$ancestors.depth' }] } } },
            { $sort: { depth: -1 } }, // depth 0 = direct parent → reverse so root comes first
        ]).toArray();

        return result.map(d => this.toDocNode(d as unknown as DocNodeDocument));
    }

    /**
     * Fetch ALL descendants of a node in a single $graphLookup query.
     * Much faster than iterative BFS for trees with 2+ levels.
     * Returns nodes in an unspecified order — callers sort as needed.
     */
    async findDescendantsOf(nodeId: string): Promise<DocNode[]> {
        const db = await this.ensureCollection();

        const result = await db.aggregate<DocNodeDocument>([
            { $match: { _id: this.toObjectId(nodeId) } },
            {
                $graphLookup: {
                    from: this.collectionName,
                    startWith: '$_id',
                    connectFromField: '_id',
                    connectToField: 'parentId',
                    as: 'descendants',
                    maxDepth: 20,
                },
            },
            { $unwind: '$descendants' },
            { $replaceRoot: { newRoot: '$descendants' } },
        ]).toArray();

        return result.map(d => this.toDocNode(d));
    }

    /**
     * Batch-count children for multiple parent IDs in a single aggregation.
     * Used to enrich node lists with childCount without N individual queries.
     */
    async countChildrenBatch(parentIds: string[]): Promise<Map<string, number>> {
        const db = await this.ensureCollection();
        const oids = parentIds.map(id => this.toObjectId(id));

        const rows = await db.aggregate<{ _id: ObjectId; count: number }>([
            { $match: { parentId: { $in: oids } } },
            { $group: { _id: '$parentId', count: { $sum: 1 } } },
        ]).toArray();

        const map = new Map<string, number>();
        for (const row of rows) map.set(row._id.toString(), row.count);
        return map;
    }

    /**
     * Fetch every node in the collection with only the fields needed for
     * building the parent-picker options list (title, slug, parentId, order).
     * Single query, no aggregation fanout.
     */
    async fetchAllNodesShallow(): Promise<Pick<DocNode, '_id' | 'title' | 'slug' | 'parentId' | 'order'>[]> {
        const collection = await this.ensureCollection();
        const docs = await collection
            .find({}, { projection: { title: 1, slug: 1, parentId: 1, order: 1 } })
            .sort({ parentId: 1, order: 1, title: 1 })
            .toArray();

        return docs.map(d => ({
            _id: d._id.toString(),
            title: d.title,
            slug: d.slug,
            parentId: d.parentId ? d.parentId.toString() : null,
            order: d.order,
        }));
    }

    /**
     * Find the top-level doc space node linked to a project.
     * @deprecated Projects are no longer linked to docs
     */
    async findByProjectId(_projectId: string): Promise<DocNode | null> {
        return null;
    }

    /**
     * @deprecated Projects are no longer linked to docs
     */
    async findOrCreateProjectSpace(
        _projectId: string,
        _projectName: string,
        _userId: string,
    ): Promise<DocNode> {
        throw new Error('findOrCreateProjectSpace is deprecated — docs are no longer linked to projects');
    }

    // -----------------------------------------------------------------------
    // Search
    // -----------------------------------------------------------------------

    /**
     * Search docs by text query across title, summary, and content
     */
    async searchDocs(query: string): Promise<DocNode[]> {
        const collection = await this.ensureCollection();
        
        const filter: Filter<DocNodeDocument> = {
            $text: { $search: query }
        };
        
        const docs = await collection
            .find(filter, {
                projection: { score: { $meta: 'textScore' } }
            })
            .sort({ score: { $meta: 'textScore' } })
            .limit(100)
            .toArray();
        
        return docs.map(d => this.toDocNode(d));
    }

    // -----------------------------------------------------------------------
    // Index management
    // -----------------------------------------------------------------------

    async createIndexes(): Promise<void> {
        const collection = await this.ensureCollection();
        // Compound unique: sibling slugs must be unique under the same parent
        // Name must match scripts/migrate-docs-tree.ts, or Mongo rejects it as a duplicate index
        await collection.createIndex({ parentId: 1, slug: 1 }, { unique: true, name: 'parentId_slug_unique' });
        // Fast children lookup
        await collection.createIndex({ parentId: 1, order: 1, title: 1 });
        await collection.createIndex({ updatedAt: -1 });
        // Optimize slug path resolution - compound index for slug + parentId lookups
        await collection.createIndex({ slug: 1, parentId: 1 });
        // Optimize ancestor queries
        await collection.createIndex({ _id: 1, parentId: 1 });
        // Exact-duplicate detection
        await collection.createIndex({ contentHash: 1 }, { sparse: true });
    }

    // -----------------------------------------------------------------------
    // Seed — guarded by a module-level flag so the countDocuments round trip
    // only happens once per process lifetime, not on every request.
    // -----------------------------------------------------------------------

    /** Module-level guard: set to true once we've confirmed defaults exist. */
    private static defaultsEnsured = false;

    async ensureDefaults(userId: string): Promise<void> {
        if (DocRepository.defaultsEnsured) return;
        const collection = await this.ensureCollection();
        
        // Create text index for search (title, summary, content)
        try {
            await collection.createIndex(
                { title: 'text', summary: 'text', content: 'text' },
                { 
                    name: 'doc_text_search',
                    weights: { title: 10, summary: 5, content: 1 },
                    background: true 
                }
            );
        } catch (err) {
            // Index might already exist, ignore error
            console.log('Text index creation note:', err instanceof Error ? err.message : 'unknown');
        }

        const count = await collection.countDocuments({ parentId: null } as Filter<DocNodeDocument>);
        if (count > 0) {
            DocRepository.defaultsEnsured = true;
            return;
        }
        await this.seedTree(SEED_TREE, null, userId);
        DocRepository.defaultsEnsured = true;
    }

    private async seedTree(nodes: SeedNode[], parentId: ObjectId | null, userId: string): Promise<void> {
        for (const node of nodes) {
            const existing = await (await this.ensureCollection()).findOne({
                slug: node.slug,
                parentId,
            } as Filter<DocNodeDocument>);
            let oid: ObjectId;
            if (existing) {
                oid = existing._id;
            } else {
                const created = await this.create(
                    {
                        title: node.title,
                        parentId: parentId ? parentId.toString() : null,
                        nodeType: (node.nodeType as any) ?? 'section',
                        status: (node.status as any) ?? 'stable',
                        productArea: node.productArea,
                        summary: node.summary,
                        content: node.content,
                        order: node.order,
                    },
                    userId,
                );
                oid = this.toObjectId(created._id);
            }

            if (node.children?.length) {
                await this.seedTree(node.children, oid, userId);
            }
        }
    }

    // -----------------------------------------------------------------------
    // Private helpers
    // -----------------------------------------------------------------------

    private async uniqueSlugUnderParent(title: string, parentId: ObjectId | null): Promise<string> {
        const collection = await this.ensureCollection();
        const base = sanitizeString(title)
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '') || 'doc';

        let slug = base;
        let suffix = 2;
        while (await collection.findOne({ slug, parentId } as Filter<DocNodeDocument>)) {
            slug = `${base}-${suffix}`;
            suffix++;
        }
        return slug;
    }

    private toDocNode(doc: DocNodeDocument): DocNode {
        return {
            ...doc,
            _id: doc._id.toString(),
            parentId: doc.parentId ? doc.parentId.toString() : null,
            createdByUserId: doc.createdByUserId.toString(),
            updatedByUserId: doc.updatedByUserId.toString(),
        };
    }
}
