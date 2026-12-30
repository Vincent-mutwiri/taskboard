import { Filter, ObjectId, UpdateFilter } from 'mongodb';
import { BaseRepository } from '../../mongodb';
import { Meeting, CreateMeetingInput, UpdateMeetingInput } from '../../types/meeting.types';

interface MeetingDocument extends Omit<Meeting, '_id' | 'organizerId' | 'attendeeIds' | 'projectId'> {
    _id: ObjectId;
    organizerId: ObjectId;
    attendeeIds: ObjectId[];
    projectId?: ObjectId;
}

export class MeetingRepository extends BaseRepository<MeetingDocument> {
    constructor() {
        super('meetings');
    }

    async create(input: CreateMeetingInput, organizerId: string): Promise<Meeting> {
        const collection = await this.ensureCollection();
        const now = new Date();

        const meetingDoc: Omit<MeetingDocument, '_id'> = {
            title: input.title,
            description: input.description,
            scheduledAt: new Date(input.scheduledAt),
            timeZone: input.timeZone,
            duration: input.duration,
            location: input.location,
            meetingLink: input.meetingLink,
            googleEventId: input.googleEventId,
            googleCalendarId: input.googleCalendarId,
            syncStatus: input.syncStatus,
            syncError: input.syncError,
            projectId: input.projectId ? this.toObjectId(input.projectId) : undefined,
            organizerId: this.toObjectId(organizerId),
            attendeeIds: input.attendeeIds.map(id => this.toObjectId(id)),
            externalAttendeeEmails: input.externalAttendeeEmails ?? [],
            status: 'scheduled',
            actionItems: [],
            createdAt: now,
            updatedAt: now,
        };

        const result = await collection.insertOne(meetingDoc as MeetingDocument);

        return {
            _id: result.insertedId.toString(),
            ...meetingDoc,
            organizerId,
            attendeeIds: input.attendeeIds,
            projectId: input.projectId,
        };
    }

    async findById(id: string): Promise<Meeting | null> {
        const collection = await this.ensureCollection();
        const doc = await collection.findOne({ _id: this.toObjectId(id) } as Filter<MeetingDocument>);

        if (!doc) return null;

        return {
            ...doc,
            _id: doc._id.toString(),
            organizerId: doc.organizerId.toString(),
            attendeeIds: doc.attendeeIds.map(id => id.toString()),
            projectId: doc.projectId?.toString(),
        };
    }

    async findAll(options?: { skip?: number; limit?: number }): Promise<Meeting[]> {
        const collection = await this.ensureCollection();
        let query = collection.find({}).sort({ scheduledAt: -1 });

        if (options?.skip) query = query.skip(options.skip);
        if (options?.limit) query = query.limit(options.limit);

        const docs = await query.toArray();
        return docs.map(doc => ({
            ...doc,
            _id: doc._id.toString(),
            organizerId: doc.organizerId.toString(),
            attendeeIds: doc.attendeeIds.map(id => id.toString()),
            projectId: doc.projectId?.toString(),
        }));
    }

    /**
     * Meetings the user organizes or attends, scheduled in [start, end], excluding cancelled.
     */
    async findInvolvingUserInDateRange(
        userId: string,
        start: Date,
        end: Date
    ): Promise<Meeting[]> {
        const collection = await this.ensureCollection();
        const userOid = this.toObjectId(userId);
        const query = {
            status: { $ne: 'cancelled' as const },
            scheduledAt: { $gte: start, $lte: end },
            $or: [{ organizerId: userOid }, { attendeeIds: userOid }],
        };
        const docs = await collection
            .find(query as Filter<MeetingDocument>)
            .sort({ scheduledAt: 1 })
            .toArray();
        return docs.map(doc => ({
            ...doc,
            _id: doc._id.toString(),
            organizerId: doc.organizerId.toString(),
            attendeeIds: doc.attendeeIds.map(id => id.toString()),
            projectId: doc.projectId?.toString(),
        }));
    }

    async countInvolvingUserInDateRange(
        userId: string,
        start: Date,
        end: Date
    ): Promise<number> {
        const collection = await this.ensureCollection();
        const userOid = this.toObjectId(userId);
        const query = {
            status: { $ne: 'cancelled' as const },
            scheduledAt: { $gte: start, $lte: end },
            $or: [{ organizerId: userOid }, { attendeeIds: userOid }],
        };
        return collection.countDocuments(query as Filter<MeetingDocument>);
    }

    async update(id: string, input: UpdateMeetingInput): Promise<Meeting | null> {
        const collection = await this.ensureCollection();
        const updateDoc: Record<string, unknown> = {
            ...input,
            updatedAt: new Date(),
        };

        if (input.scheduledAt) {
            updateDoc.scheduledAt = new Date(input.scheduledAt);
        }
        if (input.attendeeIds) {
            updateDoc.attendeeIds = input.attendeeIds.map(id => this.toObjectId(id));
        }
        if (input.projectId) {
            updateDoc.projectId = this.toObjectId(input.projectId);
        }

        const result = await collection.findOneAndUpdate(
            { _id: this.toObjectId(id) } as Filter<MeetingDocument>,
            { $set: updateDoc } as UpdateFilter<MeetingDocument>,
            { returnDocument: 'after' }
        );

        if (!result) return null;

        return {
            ...result,
            _id: result._id.toString(),
            organizerId: result.organizerId.toString(),
            attendeeIds: result.attendeeIds.map(id => id.toString()),
            projectId: result.projectId?.toString(),
        };
    }

    async delete(id: string): Promise<boolean> {
        const collection = await this.ensureCollection();
        const result = await collection.deleteOne({ _id: this.toObjectId(id) } as Filter<MeetingDocument>);
        return result.deletedCount > 0;
    }

    async createIndexes(): Promise<void> {
        const collection = await this.ensureCollection();
        await collection.createIndex({ scheduledAt: -1 });
        await collection.createIndex({ organizerId: 1 });
        await collection.createIndex({ status: 1 });
    }
}
