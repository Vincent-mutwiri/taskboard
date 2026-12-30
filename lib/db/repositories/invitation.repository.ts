import { Filter, ObjectId, UpdateFilter } from 'mongodb';
import { BaseRepository } from '@/lib/mongodb';
import type { CreateInvitationInput, Invitation, InvitationStatus } from '@/lib/types/invitation.types';
import { sanitizeString, validateEmail } from '@/lib/utils/validators';

interface InvitationDocument extends Omit<Invitation, '_id' | 'invitedByUserId' | 'invitedUserId' | 'approvedByUserId' | 'rejectedByUserId'> {
    _id: ObjectId;
    invitedByUserId: ObjectId;
    invitedUserId?: ObjectId;
    approvedByUserId?: ObjectId;
    rejectedByUserId?: ObjectId;
}

export class InvitationRepository extends BaseRepository<InvitationDocument> {
    constructor() {
        super('invitations');
    }

    private documentToInvitation(doc: InvitationDocument): Invitation {
        return {
            ...doc,
            _id: doc._id.toString(),
            invitedByUserId: doc.invitedByUserId.toString(),
            invitedUserId: doc.invitedUserId?.toString(),
            approvedByUserId: doc.approvedByUserId?.toString(),
            rejectedByUserId: doc.rejectedByUserId?.toString(),
        };
    }

    async create(input: CreateInvitationInput): Promise<Invitation> {
        const collection = await this.ensureCollection();
        const now = new Date();
        const doc: Omit<InvitationDocument, '_id'> = {
            email: validateEmail(input.email),
            name: sanitizeString(input.name),
            tokenHash: input.tokenHash,
            status: 'pending',
            invitedByUserId: this.toObjectId(input.invitedByUserId),
            expiresAt: input.expiresAt,
            createdAt: now,
            updatedAt: now,
        };

        const result = await collection.insertOne(doc as InvitationDocument);
        return this.documentToInvitation({ ...doc, _id: result.insertedId } as InvitationDocument);
    }

    async findById(id: string): Promise<Invitation | null> {
        const collection = await this.ensureCollection();
        const doc = await collection.findOne({ _id: this.toObjectId(id) } as Filter<InvitationDocument>);
        return doc ? this.documentToInvitation(doc as InvitationDocument) : null;
    }

    async findByTokenHash(tokenHash: string): Promise<Invitation | null> {
        const collection = await this.ensureCollection();
        const doc = await collection.findOne({ tokenHash } as Filter<InvitationDocument>);
        return doc ? this.documentToInvitation(doc as InvitationDocument) : null;
    }

    async findLatestForEmail(email: string): Promise<Invitation | null> {
        const collection = await this.ensureCollection();
        const doc = await collection
            .find({ email: validateEmail(email) } as Filter<InvitationDocument>)
            .sort({ createdAt: -1 })
            .limit(1)
            .next();
        return doc ? this.documentToInvitation(doc as InvitationDocument) : null;
    }

    async findPendingForEmail(email: string): Promise<Invitation | null> {
        const collection = await this.ensureCollection();
        const now = new Date();
        const doc = await collection
            .find({
                email: validateEmail(email),
                status: { $in: ['pending', 'accepted'] },
                expiresAt: { $gt: now },
            } as Filter<InvitationDocument>)
            .sort({ createdAt: -1 })
            .limit(1)
            .next();
        return doc ? this.documentToInvitation(doc as InvitationDocument) : null;
    }

    async findPending(): Promise<Invitation[]> {
        const collection = await this.ensureCollection();
        const docs = await collection
            .find({ status: { $in: ['pending', 'accepted'] } } as Filter<InvitationDocument>)
            .sort({ createdAt: -1 })
            .toArray();
        return docs.map(doc => this.documentToInvitation(doc as InvitationDocument));
    }

    async updateStatus(
        id: string,
        status: InvitationStatus,
        metadata: {
            invitedUserId?: string;
            approvedByUserId?: string;
            rejectedByUserId?: string;
        } = {}
    ): Promise<Invitation | null> {
        const collection = await this.ensureCollection();
        const now = new Date();
        const $set: Partial<InvitationDocument> = {
            status,
            updatedAt: now,
        };

        if (status === 'accepted') $set.acceptedAt = now;
        if (status === 'approved') $set.approvedAt = now;
        if (status === 'rejected') $set.rejectedAt = now;
        if (metadata.invitedUserId) $set.invitedUserId = this.toObjectId(metadata.invitedUserId);
        if (metadata.approvedByUserId) $set.approvedByUserId = this.toObjectId(metadata.approvedByUserId);
        if (metadata.rejectedByUserId) $set.rejectedByUserId = this.toObjectId(metadata.rejectedByUserId);

        const result = await collection.findOneAndUpdate(
            { _id: this.toObjectId(id) } as Filter<InvitationDocument>,
            { $set } as UpdateFilter<InvitationDocument>,
            { returnDocument: 'after' }
        );

        return result ? this.documentToInvitation(result as InvitationDocument) : null;
    }

    async createIndexes(): Promise<void> {
        const collection = await this.ensureCollection();
        await collection.createIndex({ email: 1, status: 1 });
        await collection.createIndex({ tokenHash: 1 }, { unique: true });
        await collection.createIndex({ status: 1, createdAt: -1 });
        await collection.createIndex({ expiresAt: 1 });
    }
}
