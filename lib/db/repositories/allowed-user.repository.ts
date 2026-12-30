import { Document, ObjectId } from 'mongodb';
import { BaseRepository } from '@/lib/mongodb';
import { validateEmail } from '@/lib/utils/validators';

/**
 * First admins, from ADMIN_EMAILS (comma-separated). They can sign in without an
 * invitation and are seeded into the allowlist at startup.
 */
export const DEFAULT_ALLOWED_EMAILS: readonly string[] = (process.env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);

interface AllowedUserDocument extends Document {
    _id: ObjectId;
    email: string;
    createdAt: Date;
}

export class AllowedUserRepository extends BaseRepository<AllowedUserDocument> {
    constructor() {
        super('allowed_users');
    }

    /**
     * Returns true if the normalized email exists in the allowlist collection.
     */
    async isEmailAllowed(email: string): Promise<boolean> {
        const normalized = validateEmail(email);
        const collection = await this.ensureCollection();
        const doc = await collection.findOne({ email: normalized } as any);
        return doc !== null;
    }

    /**
     * Idempotent upsert for each email (preserves createdAt on existing rows).
     */
    async seedEmails(emails: readonly string[]): Promise<void> {
        const collection = await this.ensureCollection();
        const now = new Date();
        for (const raw of emails) {
            const email = validateEmail(raw);
            await collection.updateOne(
                { email } as any,
                { $setOnInsert: { email, createdAt: now } },
                { upsert: true }
            );
        }
    }

    async addEmail(email: string): Promise<void> {
        await this.seedEmails([email]);
    }

    async createIndexes(): Promise<void> {
        const collection = await this.ensureCollection();
        await collection.createIndex({ email: 1 }, { unique: true });
    }
}
