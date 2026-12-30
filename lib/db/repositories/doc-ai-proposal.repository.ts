import { Filter, ObjectId } from 'mongodb';
import { BaseRepository } from '@/lib/mongodb';
import type { DocProposal, DocProposalStatus } from '@/lib/types/doc-ai.types';

interface DocProposalDocument extends Omit<DocProposal, '_id' | 'userId'> {
    _id: ObjectId;
    userId: ObjectId;
    /** TTL — unapplied proposals are cleaned up; applied ones keep their undo log */
    expiresAt?: Date;
}

const PENDING_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const DISCARDED_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type CreateDocProposalInput = Omit<
    DocProposal,
    '_id' | 'status' | 'undoLog' | 'refMap' | 'results' | 'createdAt' | 'updatedAt' | 'appliedAt' | 'undoneAt' | 'error'
>;

export class DocAiProposalRepository extends BaseRepository<DocProposalDocument> {
    constructor() {
        super('doc_ai_proposals');
    }

    private toProposal(doc: DocProposalDocument): DocProposal {
        const { expiresAt: _e, ...rest } = doc;
        return {
            ...rest,
            _id: doc._id.toString(),
            userId: doc.userId.toString(),
        };
    }

    async create(input: CreateDocProposalInput): Promise<DocProposal> {
        const collection = await this.ensureCollection();
        const now = new Date();
        const doc: Omit<DocProposalDocument, '_id'> = {
            ...input,
            userId: this.toObjectId(input.userId),
            status: 'pending',
            undoLog: [],
            refMap: {},
            results: [],
            createdAt: now,
            updatedAt: now,
            expiresAt: new Date(now.getTime() + PENDING_TTL_MS),
        };
        const result = await collection.insertOne(doc as DocProposalDocument);
        return this.toProposal({ ...doc, _id: result.insertedId } as DocProposalDocument);
    }

    async findById(id: string): Promise<DocProposal | null> {
        if (!ObjectId.isValid(id)) return null;
        const collection = await this.ensureCollection();
        const doc = await collection.findOne({ _id: this.toObjectId(id) } as Filter<DocProposalDocument>);
        return doc ? this.toProposal(doc) : null;
    }

    async findRecentForUser(userId: string, limit = 20): Promise<DocProposal[]> {
        const collection = await this.ensureCollection();
        const docs = await collection
            .find({ userId: this.toObjectId(userId) } as Filter<DocProposalDocument>)
            .sort({ createdAt: -1 })
            .limit(limit)
            .toArray();
        return docs.map(d => this.toProposal(d));
    }

    /** Replace editable fields while the proposal is still pending. */
    async updatePending(
        id: string,
        patch: Partial<Pick<DocProposal, 'ops' | 'duplicates' | 'warnings' | 'touchedVersions' | 'summary'>>,
    ): Promise<DocProposal | null> {
        const collection = await this.ensureCollection();
        const result = await collection.findOneAndUpdate(
            { _id: this.toObjectId(id), status: 'pending' } as Filter<DocProposalDocument>,
            { $set: { ...patch, updatedAt: new Date() } },
            { returnDocument: 'after' },
        );
        return result ? this.toProposal(result) : null;
    }

    /**
     * Atomically move from one status to another — the compare-and-set stops
     * double-apply from two quick clicks or two tabs.
     */
    async transition(
        id: string,
        from: DocProposalStatus,
        to: DocProposalStatus,
        extra: Partial<Pick<DocProposal, 'undoLog' | 'refMap' | 'results' | 'error' | 'appliedAt' | 'undoneAt'>> = {},
    ): Promise<DocProposal | null> {
        const collection = await this.ensureCollection();
        const now = new Date();
        const $set: Record<string, unknown> = { ...extra, status: to, updatedAt: now };
        const $unset: Record<string, ''> = {};
        if (to === 'applied') $unset.expiresAt = '';
        else if (to === 'discarded' || to === 'failed') $set.expiresAt = new Date(now.getTime() + DISCARDED_TTL_MS);

        const result = await collection.findOneAndUpdate(
            { _id: this.toObjectId(id), status: from } as Filter<DocProposalDocument>,
            Object.keys($unset).length ? { $set, $unset } : { $set },
            { returnDocument: 'after' },
        );
        return result ? this.toProposal(result) : null;
    }

    /** Intermediate status used while ops are being written. */
    async claimForApply(id: string): Promise<DocProposal | null> {
        const collection = await this.ensureCollection();
        const result = await collection.findOneAndUpdate(
            { _id: this.toObjectId(id), status: 'pending', applying: { $ne: true } } as Filter<DocProposalDocument>,
            { $set: { applying: true, updatedAt: new Date() } as Record<string, unknown> },
            { returnDocument: 'after' },
        );
        return result ? this.toProposal(result) : null;
    }

    async releaseApplyClaim(id: string): Promise<void> {
        const collection = await this.ensureCollection();
        await collection.updateOne(
            { _id: this.toObjectId(id) } as Filter<DocProposalDocument>,
            { $unset: { applying: '' } as Record<string, ''> },
        );
    }

    async createIndexes(): Promise<void> {
        const collection = await this.ensureCollection();
        await collection.createIndex({ userId: 1, createdAt: -1 });
        await collection.createIndex({ status: 1, createdAt: -1 });
        await collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    }
}
