import { Filter, ObjectId, UpdateFilter } from 'mongodb';
import { BaseRepository } from '@/lib/mongodb';
import { User, CreateUserInput, UpdateUserInput, UserRole } from '../../types/user.types';
import { validateEmail, sanitizeString } from '../../utils/validators';
import { DEFAULT_ALLOWED_EMAILS } from './allowed-user.repository';

interface UserDocument extends Omit<User, '_id'> {
    _id: ObjectId;
    passwordHash?: string;
}

export class UserRepository extends BaseRepository<UserDocument> {
    constructor() {
        super('users');
    }

    private documentToUser(doc: UserDocument): User {
        const { passwordHash, ...safe} = doc;
        return {
            ...safe,
            _id: doc._id.toString(),
            role: doc.role ?? 'member',
            invitedByUserId: doc.invitedByUserId?.toString(),
            invitationId: doc.invitationId?.toString(),
            approvedByUserId: doc.approvedByUserId?.toString(),
            suspended: doc.suspended === true,
        };
    }

    /**
     * Create a new user
     */
    async create(input: CreateUserInput): Promise<User> {
        const collection = await this.ensureCollection();
        const now = new Date();

        // Validate and sanitize email
        const sanitizedEmail = validateEmail(input.email);

        const userDoc: Omit<UserDocument, '_id'> = {
            name: sanitizeString(input.name),
            email: sanitizedEmail,
            ...(input.googleId && { googleId: input.googleId }),
            ...(input.passwordHash && { passwordHash: input.passwordHash }),
            avatarUrl: input.avatarUrl,
            role: input.role ?? 'member',
            invitedByUserId: input.invitedByUserId,
            invitationId: input.invitationId,
            notificationEnabled: true,
            suspended: false,
            commentDigestMode: 'instant',
            googleCalendarConnected: false,
            createdAt: now,
            updatedAt: now,
        };

        const result = await collection.insertOne(userDoc as UserDocument);

        return this.documentToUser({_id: result.insertedId, ...userDoc} as UserDocument);
    };
    

    /**
     * Find user by ID
     */
    async findById(id: string): Promise<User | null> {
        const collection = await this.ensureCollection();
        const userDoc = await collection.findOne({ _id: this.toObjectId(id) } as Filter<UserDocument>);

        if (!userDoc) return null;

        return this.documentToUser(userDoc as UserDocument);
    }

    /**
     * Find user by email
     */
    async findByEmail(email: string): Promise<User | null> {
        const collection = await this.ensureCollection();
        // Sanitize email for query
        const sanitizedEmail = email.trim().toLowerCase();
        const userDoc = await collection.findOne({ email: sanitizedEmail } as Filter<UserDocument>);

        if (!userDoc) return null;

        return this.documentToUser(userDoc as UserDocument);
    }

    async findForLogin(email: string) {
        const collection = await this.ensureCollection();
        const doc = await collection.findOne({ email: email.trim().toLowerCase() } as Filter<UserDocument>) as UserDocument | null;
        if (!doc) return null;
        return { user: this.documentToUser(doc), passwordHash: doc.passwordHash };
    }

    /**
     * Find user by Google ID
     */
    async findByGoogleId(googleId: string): Promise<User | null> {
        const collection = await this.ensureCollection();
        const userDoc = await collection.findOne({ googleId } as Filter<UserDocument>);

        if (!userDoc) return null;

        return this.documentToUser(userDoc as UserDocument);
    }

    /**
     * Find all users
     */
    async findAll(): Promise<User[]> {
        const collection = await this.ensureCollection();
        const userDocs = await collection
            .find({ suspended: { $ne: true } } as Filter<UserDocument>)
            .sort({ name: 1 })
            .toArray();

        return userDocs.map(doc => this.documentToUser(doc as UserDocument));
    }

    async findAllIncludingSuspended(): Promise<User[]> {
        const collection = await this.ensureCollection();
        const userDocs = await collection.find({}).sort({ name: 1 }).toArray();

        return userDocs.map(doc => this.documentToUser(doc as UserDocument));
    }

    async findByIds(ids: string[]): Promise<User[]> {
        if (ids.length === 0) {
            return [];
        }
        const collection = await this.ensureCollection();
        const objectIds = ids.map(id => this.toObjectId(id));
        const userDocs = await collection
            .find({ _id: { $in: objectIds }, suspended: { $ne: true } } as Filter<UserDocument>)
            .toArray();
        return userDocs.map(doc => this.documentToUser(doc as UserDocument));
    }

    async findByIdsIncludingSuspended(ids: string[]): Promise<User[]> {
        if (ids.length === 0) {
            return [];
        }
        const collection = await this.ensureCollection();
        const objectIds = ids.map(id => this.toObjectId(id));
        const userDocs = await collection
            .find({ _id: { $in: objectIds } } as Filter<UserDocument>)
            .toArray();
        return userDocs.map(doc => this.documentToUser(doc as UserDocument));
    }

    /**
     * Update user
     */
    async update(id: string, input: UpdateUserInput): Promise<User | null> {
        const collection = await this.ensureCollection();
        const { avatarUrl, ...restInput } = input;
        const updateDoc: Partial<Omit<UserDocument, '_id'>> = {
            ...restInput,
            ...(typeof avatarUrl === 'string' ? { avatarUrl } : {}),
            updatedAt: new Date(),
        };
        const shouldUnsetAvatarUrl = avatarUrl === null;

        // Sanitize name if provided
        if (input.name) {
            updateDoc.name = sanitizeString(input.name);
        }

        if (input.invitedByUserId) {
            updateDoc.invitedByUserId = input.invitedByUserId;
        }
        if (input.invitationId) {
            updateDoc.invitationId = input.invitationId;
        }
        if (input.approvedByUserId) {
            updateDoc.approvedByUserId = input.approvedByUserId;
        }

        const update: UpdateFilter<UserDocument> = shouldUnsetAvatarUrl
            ? { $set: updateDoc, $unset: { avatarUrl: '' } }
            : { $set: updateDoc };

        const result = await collection.findOneAndUpdate(
            { _id: this.toObjectId(id) } as Filter<UserDocument>,
            update,
            { returnDocument: 'after' }
        );

        if (!result) return null;

        return this.documentToUser(result as UserDocument);
    }

    async disconnectGoogleCalendar(id: string): Promise<User | null> {
        const collection = await this.ensureCollection();
        const result = await collection.findOneAndUpdate(
            { _id: this.toObjectId(id) } as Filter<UserDocument>,
            {
                $set: {
                    googleCalendarConnected: false,
                    updatedAt: new Date(),
                },
                $unset: {
                    googleCalendarRefreshToken: '',
                    googleCalendarScope: '',
                    googleCalendarConnectedAt: '',
                },
            },
            { returnDocument: 'after' }
        );

        if (!result) return null;

        return this.documentToUser(result as UserDocument);
    }

    /**
     * Create indexes for the users collection
     */
    async createIndexes(): Promise<void> {
        const collection = await this.ensureCollection();
        await collection.createIndex({ email: 1 }, { unique: true });
        await collection.createIndex({ googleId: 1 }, { unique: true, sparse: true });
        await collection.createIndex({ suspended: 1 });
        await collection.createIndex({ role: 1 });
    }

    async ensureSuspendedDefault(): Promise<void> {
        const collection = await this.ensureCollection();
        await collection.updateMany(
            { suspended: { $exists: false } } as Filter<UserDocument>,
            { $set: { suspended: false } }
        );
    }

    async ensureRoleDefault(): Promise<void> {
        const collection = await this.ensureCollection();
        await collection.updateMany(
            { role: { $exists: false }, email: { $in: [...DEFAULT_ALLOWED_EMAILS] } } as Filter<UserDocument>,
            { $set: { role: 'admin', updatedAt: new Date() } }
        );
        await collection.updateMany(
            { role: { $exists: false } } as Filter<UserDocument>,
            { $set: { role: 'member', updatedAt: new Date() } }
        );
    }

    async updateRole(
        id: string,
        role: UserRole,
        metadata: { approvedByUserId?: string; approvedAt?: Date } = {}
    ): Promise<User | null> {
        return this.update(id, {
            role,
            approvedByUserId: metadata.approvedByUserId,
            approvedAt: metadata.approvedAt,
        });
    }

    async findPendingUsers(): Promise<User[]> {
        const collection = await this.ensureCollection();
        const docs = await collection
            .find({ role: 'pending', suspended: { $ne: true } } as Filter<UserDocument>)
            .sort({ createdAt: -1 })
            .toArray();
        return docs.map(doc => this.documentToUser(doc as UserDocument));
    }
}

