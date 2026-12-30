import { ActivityRepository } from '../db/repositories/activity.repository';
import { UserRepository } from '../db/repositories/user.repository';
import { Activity, CreateActivityInput } from '../types/activity.types';
import { broadcastToUsers } from '../realtime/hub';

export class ActivityService {
    private activityRepository: ActivityRepository;
    private userRepository: UserRepository;

    constructor() {
        this.activityRepository = new ActivityRepository();
        this.userRepository = new UserRepository();
    }

    async record(input: CreateActivityInput): Promise<Activity> {
        const activeAudienceUsers = await this.userRepository.findByIds(input.audienceUserIds);
        const audienceUserIds = [...new Set([...activeAudienceUsers.map((user) => user._id), input.actorUserId])];
        const activity = await this.activityRepository.create({
            ...input,
            audienceUserIds,
        });
        try {
            broadcastToUsers(activity.audienceUserIds, { type: 'activity', activity });
        } catch (e) {
            console.warn('Realtime broadcast skipped:', e);
        }
        return activity;
    }

    /**
     * Audience = all users (for org-wide events like new project).
     */
    async audienceAllUserIds(): Promise<string[]> {
        const users = await this.userRepository.findAll();
        return users.map(u => u._id);
    }

    async uniqueAudience(...ids: (string | null | undefined)[]): Promise<string[]> {
        return [...new Set(ids.filter((x): x is string => !!x))];
    }

    async getFeedForUser(userId: string, limit: number = 50, skip: number = 0): Promise<Activity[]> {
        return this.activityRepository.findForUser(userId, { limit, skip });
    }

    async getUnreadCount(userId: string, lastReadAt: Date | null | undefined): Promise<number> {
        return this.activityRepository.countUnreadForUser(userId, lastReadAt ?? null);
    }

    async countFeedForUser(userId: string): Promise<number> {
        return this.activityRepository.countForUser(userId);
    }
}
