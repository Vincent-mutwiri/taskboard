import { DocRepository } from '../db/repositories/doc.repository';
import { CreateDocNodeInput, DocNode, UpdateDocNodeInput } from '../types/doc.types';
import { AppError } from '../utils/errors';

export class DocService {
    private repo: DocRepository;

    constructor() {
        this.repo = new DocRepository();
    }

    async ensureDefaults(userId: string): Promise<void> {
        await this.repo.ensureDefaults(userId);
    }

    // -----------------------------------------------------------------------
    // Read
    // -----------------------------------------------------------------------

    async getNode(id: string): Promise<DocNode | null> {
        return this.repo.findById(id);
    }

    async getNodeById(id: string): Promise<DocNode | null> {
        return this.repo.findById(id);
    }

    async getChildren(parentId: string | null): Promise<DocNode[]> {
        return this.repo.findChildren(parentId);
    }

    async countChildren(parentId: string | null): Promise<number> {
        return this.repo.countChildren(parentId);
    }

    async resolveSlugPath(slugs: string[]): Promise<DocNode | null> {
        return this.repo.resolveSlugPath(slugs);
    }

    async getAncestors(node: DocNode): Promise<DocNode[]> {
        return this.repo.getAncestors(node);
    }

    async findDescendantsOf(nodeId: string): Promise<DocNode[]> {
        return this.repo.findDescendantsOf(nodeId);
    }

    async countChildrenBatch(parentIds: string[]): Promise<Map<string, number>> {
        return this.repo.countChildrenBatch(parentIds);
    }

    async fetchAllNodesShallow(): Promise<Array<Pick<DocNode, '_id' | 'title' | 'slug' | 'parentId' | 'order'>>> {
        return this.repo.fetchAllNodesShallow();
    }

    async searchDocs(query: string): Promise<DocNode[]> {
        return this.repo.searchDocs(query);
    }

    // -----------------------------------------------------------------------
    // Write
    // -----------------------------------------------------------------------

    async createNode(input: CreateDocNodeInput, userId: string): Promise<DocNode> {
        if (input.parentId) {
            const parent = await this.repo.findById(input.parentId);
            if (!parent) {
                throw new AppError('Parent node not found', 404, 'NOT_FOUND');
            }
        }
        return this.repo.create(input, userId);
    }

    async updateNode(id: string, input: UpdateDocNodeInput, userId: string): Promise<DocNode | null> {
        if (input.parentId !== undefined && input.parentId !== null) {
            const parent = await this.repo.findById(input.parentId);
            if (!parent) {
                throw new AppError('Parent node not found', 404, 'NOT_FOUND');
            }
            if (input.parentId === id) {
                throw new AppError('A node cannot be its own parent', 400, 'INVALID_INPUT');
            }
            const descendants = await this.repo.findDescendantsOf(id);
            if (descendants.some(d => d._id === input.parentId)) {
                throw new AppError('Cannot move a node inside its own descendant', 400, 'INVALID_INPUT');
            }
        }
        return this.repo.update(id, input, userId);
    }

    async findManyByIds(ids: string[]): Promise<DocNode[]> {
        return this.repo.findManyByIds(ids);
    }

    async findByContentHash(hash: string): Promise<DocNode[]> {
        return this.repo.findByContentHash(hash);
    }

    async fetchOutlineNodes() {
        return this.repo.fetchOutlineNodes();
    }

    async fetchAllWithContent() {
        return this.repo.fetchAllWithContent();
    }

    async previewSlug(title: string, parentId: string | null): Promise<string> {
        return this.repo.previewSlug(title, parentId);
    }

    async reorderChildren(parentId: string | null, orderedIds: string[], userId: string): Promise<number> {
        if (parentId) {
            const parent = await this.repo.findById(parentId);
            if (!parent) throw new AppError('Parent node not found', 404, 'NOT_FOUND');
        }
        return this.repo.reorderChildren(parentId, orderedIds, userId);
    }

    async restoreNode(node: DocNode): Promise<DocNode> {
        if (node.parentId) {
            const parent = await this.repo.findById(node.parentId);
            if (!parent) throw new AppError('Cannot restore — its parent no longer exists', 409, 'CONFLICT');
        }
        return this.repo.restore(node);
    }

    async replaceWithSnapshot(node: DocNode): Promise<DocNode | null> {
        return this.repo.replaceWithSnapshot(node);
    }

    async backfillContentHashes(): Promise<number> {
        return this.repo.backfillContentHashes();
    }

    async deleteNode(id: string): Promise<void> {
        const childCount = await this.repo.countChildren(id);
        if (childCount > 0) {
            const itemType = childCount === 1 ? 'item' : 'items';
            throw new AppError(
                `Cannot delete — remove its ${childCount} ${itemType} first`,
                409,
                'CONFLICT_HAS_CHILDREN',
            );
        }
        const deleted = await this.repo.delete(id);
        if (!deleted) {
            throw new AppError('Doc node not found', 404, 'NOT_FOUND');
        }
    }
}
