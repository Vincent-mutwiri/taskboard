import { ObjectId, Document } from 'mongodb';
import { BaseRepository } from '@/lib/mongodb';
import type { UserGamification, EarnedBadge, LeaderboardPeriod, GamificationCounters } from '@/lib/types/gamification.types';

interface GamificationDocument extends Omit<UserGamification, '_id'> {
    _id: ObjectId;
}

const DEFAULT_COUNTERS: GamificationCounters = {
    tasksCompleted: 0,
    projectsCreated: 0,
    resourcesUploaded: 0,
    chatMessagesSent: 0,
    meetingsOrganized: 0,
    commentsAdded: 0,
    chatPointsToday: 0,
    chatPointsTodayDate: '',
    commentPointsToday: 0,
    commentPointsTodayDate: '',
};

export class GamificationRepository extends BaseRepository<GamificationDocument> {
    constructor() {
        super('user_gamification');
    }

    private toApp(doc: GamificationDocument): UserGamification {
        return { ...doc, _id: doc._id.toString() };
    }

    async findByUserId(userId: string): Promise<UserGamification | null> {
        const collection = await this.ensureCollection();
        const doc = await collection.findOne({ userId } as any);
        return doc ? this.toApp(doc) : null;
    }

    /**
     * Return or create a zeroed-out gamification record for a user.
     */
    async getOrInit(userId: string): Promise<UserGamification> {
        const existing = await this.findByUserId(userId);
        if (existing) return existing;

        const collection = await this.ensureCollection();
        const now = new Date();
        const initial: Omit<GamificationDocument, '_id'> = {
            userId,
            points: {
                allTime: 0,
                weekly: 0,
                monthly: 0,
                weekStart: getWeekStart(),
                monthStart: getMonthStart(),
            },
            streak: { current: 0, longest: 0, lastActiveDate: '' },
            counters: { ...DEFAULT_COUNTERS },
            badges: [],
            updatedAt: now,
        };

        try {
            const result = await collection.insertOne(initial as GamificationDocument);
            return { _id: result.insertedId.toString(), ...initial };
        } catch (err: any) {
            // Duplicate key — another request raced us; return the existing doc.
            if (err.code === 11000) {
                const doc = await collection.findOne({ userId } as any);
                return this.toApp(doc!);
            }
            throw err;
        }
    }

    /**
     * Atomically increments points + counters, optionally resets period buckets,
     * updates streak, and pushes newly earned badges.
     */
    async applyUpdate(
        userId: string,
        opts: {
            pointsDelta: number;
            weeklyReset?: { value: number; weekStart: string };
            monthlyReset?: { value: number; monthStart: string };
            streakSet?: { current: number; longest: number; lastActiveDate: string };
            counterInc?: Partial<Record<keyof GamificationCounters, number>>;
            counterSet?: Partial<Record<keyof GamificationCounters, number | string>>;
            newBadges?: EarnedBadge[];
        }
    ): Promise<UserGamification> {
        const collection = await this.ensureCollection();
        const now = new Date();

        const $inc: Record<string, number> = { 'points.allTime': opts.pointsDelta };
        const $set: Record<string, unknown> = { updatedAt: now };

        if (opts.weeklyReset) {
            $set['points.weekly'] = opts.weeklyReset.value;
            $set['points.weekStart'] = opts.weeklyReset.weekStart;
        } else {
            $inc['points.weekly'] = opts.pointsDelta;
        }

        if (opts.monthlyReset) {
            $set['points.monthly'] = opts.monthlyReset.value;
            $set['points.monthStart'] = opts.monthlyReset.monthStart;
        } else {
            $inc['points.monthly'] = opts.pointsDelta;
        }

        if (opts.streakSet) {
            $set['streak.current'] = opts.streakSet.current;
            $set['streak.longest'] = opts.streakSet.longest;
            $set['streak.lastActiveDate'] = opts.streakSet.lastActiveDate;
        }

        for (const [k, v] of Object.entries(opts.counterInc ?? {})) {
            if (typeof v === 'number' && v !== 0) $inc[`counters.${k}`] = v;
        }
        for (const [k, v] of Object.entries(opts.counterSet ?? {})) {
            $set[`counters.${k}`] = v;
        }

        const updateOp: Record<string, unknown> = { $inc, $set };
        if (opts.newBadges?.length) {
            updateOp['$push'] = { badges: { $each: opts.newBadges } };
        }

        const result = await collection.findOneAndUpdate(
            { userId } as any,
            updateOp as any,
            { returnDocument: 'after' }
        );

        return this.toApp(result!);
    }

    /** Leaderboard: top N users sorted by the given period's points. */
    async getLeaderboard(period: LeaderboardPeriod, limit = 50): Promise<Array<{
        userId: string;
        points: number;
        badges: EarnedBadge[];
        streak: number;
    }>> {
        const collection = await this.ensureCollection();
        const field = pointsField(period);
        const docs = await collection.find({}).sort({ [field]: -1 } as any).limit(limit).toArray();
        return docs.map(doc => ({
            userId: doc.userId,
            points: fieldValue(doc, period),
            badges: doc.badges,
            streak: doc.streak.current,
        }));
    }

    /** 1-based rank for a user in the given period. */
    async getRankForUser(userId: string, period: LeaderboardPeriod): Promise<number> {
        const collection = await this.ensureCollection();
        const doc = await collection.findOne({ userId } as any);
        if (!doc) return 0;
        const field = pointsField(period);
        const userPts = fieldValue(doc, period);
        const ahead = await collection.countDocuments({ [field]: { $gt: userPts } } as any);
        return ahead + 1;
    }

    async createIndexes(): Promise<void> {
        const collection = await this.ensureCollection();
        await collection.createIndex({ userId: 1 }, { unique: true });
        await collection.createIndex({ 'points.allTime': -1 });
        await collection.createIndex({ 'points.weekly': -1 });
        await collection.createIndex({ 'points.monthly': -1 });
    }
}

// ── Date helpers ─────────────────────────────────────────────────────────────

export function toUtcDateString(date: Date): string {
    return date.toISOString().slice(0, 10);
}

export function getWeekStart(date: Date = new Date()): string {
    const d = new Date(date);
    const day = d.getUTCDay();
    const diff = day === 0 ? -6 : 1 - day;
    d.setUTCDate(d.getUTCDate() + diff);
    return toUtcDateString(d);
}

export function getMonthStart(date: Date = new Date()): string {
    const y = date.getUTCFullYear();
    const m = String(date.getUTCMonth() + 1).padStart(2, '0');
    return `${y}-${m}-01`;
}

function pointsField(period: LeaderboardPeriod): string {
    if (period === 'weekly') return 'points.weekly';
    if (period === 'monthly') return 'points.monthly';
    return 'points.allTime';
}

function fieldValue(doc: any, period: LeaderboardPeriod): number {
    if (period === 'weekly') return doc.points.weekly;
    if (period === 'monthly') return doc.points.monthly;
    return doc.points.allTime;
}
