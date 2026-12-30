import { GamificationRepository, getMonthStart, getWeekStart } from '@/lib/db/repositories/gamification.repository';
import { ItemRepository, type ItemQueryFilters } from '@/lib/db/repositories/item.repository';
import { ProjectRepository } from '@/lib/db/repositories/project.repository';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import type { LeaderboardPeriod } from '@/lib/types/gamification.types';
import type { ItemStatus, ItemType } from '@/lib/types/item.types';
import type { PeopleItemsResult, PeopleItemsTab, PeopleListEntry, PersonStats } from '@/lib/types/people.types';
import { NotFoundError } from '@/lib/utils/errors';
import { calculateSkip, createPaginationResult } from '@/lib/utils/pagination';

const VALID_PERIODS: LeaderboardPeriod[] = ['weekly', 'monthly', 'allTime'];

export class PeopleService {
    private users = new UserRepository();
    private items = new ItemRepository();
    private projects = new ProjectRepository();
    private gamification = new GamificationRepository();

    async getAllPeopleStats(): Promise<PeopleListEntry[]> {
        const users = await this.users.findAll();
        const stats = await Promise.all(users.map(user => this.getUserStats(user._id)));
        return stats.map(stat => ({
            ...stat,
            pendingApproval: stat.user.role === 'pending',
        }));
    }

    async getUserStats(userId: string): Promise<PersonStats> {
        const user = await this.users.findById(userId);
        if (!user) {
            throw new NotFoundError('Person');
        }

        const [
            gamification,
            tasksCreated,
            tasksAssigned,
            tasksCompleted,
            bugsReported,
            bugsFixed,
            projectsCreated,
            createdItems,
            assignedItems,
            weeklyRank,
            monthlyRank,
            allTimeRank,
        ] = await Promise.all([
            this.gamification.getOrInit(userId),
            this.items.countByCreator(userId, { type: 'task' }),
            this.items.countByAssignee(userId, { type: 'task' }),
            this.items.countByAssignee(userId, { type: 'task', status: 'done' }),
            this.items.countByCreator(userId, { type: 'bug' }),
            this.items.countByAssignee(userId, { type: 'bug', status: 'done' }),
            this.projects.countByCreator(userId),
            this.items.findByCreator(userId),
            this.items.findByAssignee(userId),
            this.gamification.getRankForUser(userId, 'weekly'),
            this.gamification.getRankForUser(userId, 'monthly'),
            this.gamification.getRankForUser(userId, 'allTime'),
        ]);

        const projectsInvolved = new Set(
            [...createdItems, ...assignedItems].map(item => item.projectId)
        ).size;

        return {
            user: {
                _id: user._id,
                name: user.name,
                email: user.email,
                avatarUrl: user.avatarUrl,
                role: user.role,
                suspended: user.suspended,
                createdAt: user.createdAt,
            },
            tasksCreated,
            tasksAssigned,
            tasksCompleted,
            completionPercentage: tasksAssigned === 0 ? 0 : Math.round((tasksCompleted / tasksAssigned) * 100),
            bugsReported,
            bugsFixed,
            projectsCreated,
            projectsInvolved,
            points: {
                weekly: gamification.points.weekly,
                monthly: gamification.points.monthly,
                allTime: gamification.points.allTime,
            },
            badges: gamification.badges,
            streak: gamification.streak,
            counters: gamification.counters,
            leaderboardRank: {
                weekly: weeklyRank,
                monthly: monthlyRank,
                allTime: allTimeRank,
            },
        };
    }

    async getUserItems(
        userId: string,
        options: {
            tab: PeopleItemsTab;
            period: LeaderboardPeriod;
            status?: ItemStatus;
            type?: ItemType;
            projectId?: string;
            page: number;
            limit: number;
        }
    ): Promise<PeopleItemsResult> {
        const user = await this.users.findById(userId);
        if (!user) {
            throw new NotFoundError('Person');
        }

        const period = VALID_PERIODS.includes(options.period) ? options.period : 'allTime';
        const periodFilter = getPeriodFilter(period);
        const filters: ItemQueryFilters = {
            ...(options.status ? { status: options.status } : {}),
            ...(options.type ? { type: options.type } : {}),
            ...(options.projectId ? { projectId: options.projectId } : {}),
            ...periodFilter,
            skip: calculateSkip(options.page, options.limit),
            limit: options.limit,
        };
        const countFilters = { ...filters };
        delete countFilters.skip;
        delete countFilters.limit;

        const [items, total] = options.tab === 'created'
            ? await Promise.all([
                this.items.findByCreator(userId, filters),
                this.items.countByCreator(userId, countFilters),
            ])
            : options.tab === 'all'
                ? await Promise.all([
                    this.items.findByUserParticipation(userId, filters),
                    this.items.countByUserParticipation(userId, countFilters),
                ])
                : await Promise.all([
                    this.items.findByAssignee(userId, filters),
                    this.items.countByAssignee(userId, countFilters),
                ]);

        const projectIds = [...new Set(items.map(item => item.projectId))];
        const assigneeIds = [...new Set(items.flatMap(item => item.assigneeId ? [item.assigneeId] : []))];
        const [projects, assignees] = await Promise.all([
            this.projects.findByIds(projectIds),
            this.users.findByIdsIncludingSuspended(assigneeIds),
        ]);

        const pageResult = createPaginationResult(items, options.page, options.limit, total);

        return {
            data: pageResult.data,
            total: pageResult.pagination.total,
            page: pageResult.pagination.page,
            limit: pageResult.pagination.limit,
            totalPages: pageResult.pagination.totalPages,
            projectNames: Object.fromEntries(projects.map(project => [project._id, project.name])),
            assignees: Object.fromEntries(assignees.map(assignee => [
                assignee._id,
                {
                    name: assignee.name,
                    avatarUrl: assignee.avatarUrl,
                    suspended: assignee.suspended,
                },
            ])),
        };
    }
}

function getPeriodFilter(period: LeaderboardPeriod): Pick<ItemQueryFilters, 'createdAfter' | 'updatedAfter'> {
    if (period === 'weekly') {
        return { createdAfter: dateStringToUtcDate(getWeekStart()) };
    }
    if (period === 'monthly') {
        return { createdAfter: dateStringToUtcDate(getMonthStart()) };
    }
    return {};
}

function dateStringToUtcDate(value: string): Date {
    return new Date(`${value}T00:00:00.000Z`);
}
