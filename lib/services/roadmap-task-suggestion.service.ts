import { UserRepository } from '@/lib/db/repositories/user.repository';
import { ItemRepository } from '@/lib/db/repositories/item.repository';
import type { RoadmapTask } from '@/lib/types/roadmap.types';
import type { ItemPriority } from '@/lib/types/item.types';

export interface TaskSuggestion {
    assigneeId?: string;
    assigneeName?: string;
    priority: ItemPriority;
    estimatedDueDate?: Date;
    reasoning: string;
}

/**
 * Heuristic-based (no Gemini call) metadata suggester for roadmap task conversion.
 *
 * Strategy:
 * 1. Fetch all active (non-suspended) users
 * 2. Calculate each user's open-item workload
 * 3. Keyword-match task objective against user's recent item titles to infer skill fit
 * 4. Suggest the best-fit user with lowest workload
 * 5. Suggest priority based on estimated hours (higher hours → higher priority)
 * 6. Estimate due date based on estimated hours from today
 */
export class TaskSuggestionService {
    private userRepository = new UserRepository();
    private itemRepository = new ItemRepository();

    async suggestMetadata(roadmapTask: RoadmapTask, _projectId?: string): Promise<TaskSuggestion> {
        const allUsers = await this.userRepository.findAll();
        const activeUsers = allUsers.filter(u => !u.suspended);

        if (activeUsers.length === 0) {
            return {
                priority: this.inferPriority(roadmapTask),
                estimatedDueDate: this.inferDueDate(roadmapTask.estimatedHours),
                reasoning: 'No active users found. Priority based on estimated hours.',
            };
        }

        // Build workload + keyword profile per user
        const userProfiles = await Promise.all(
            activeUsers.map(async user => {
                const items = await this.itemRepository.findByAssignee(user._id, { limit: 30 });
                const openCount = items.filter(i => i.status !== 'done').length;
                const recentTitles = items
                    .slice(0, 15)
                    .map(i => i.title.toLowerCase())
                    .join(' ');
                const recentTags = items
                    .slice(0, 15)
                    .flatMap(i => i.tags ?? [])
                    .map(t => t.toLowerCase())
                    .join(' ');

                return { user, openCount, recentTitles, recentTags };
            })
        );

        // Extract keywords from task objective + implementation
        const taskKeywords = [
            ...roadmapTask.objective.toLowerCase().split(/\W+/),
            ...roadmapTask.implementation.join(' ').toLowerCase().split(/\W+/),
            ...roadmapTask.tags.map(t => t.toLowerCase()),
        ].filter(w => w.length > 3);

        // Score each user: skill match score + workload penalty
        const scored = userProfiles.map(profile => {
            const haystack = `${profile.recentTitles} ${profile.recentTags}`;
            const skillScore = taskKeywords.filter(kw => haystack.includes(kw)).length;
            // Normalise workload: fewer open items = higher score
            const workloadScore = Math.max(0, 10 - profile.openCount);
            const total = skillScore * 2 + workloadScore;
            return { ...profile, skillScore, total };
        });

        scored.sort((a, b) => b.total - a.total);
        const best = scored[0];

        const priority = this.inferPriority(roadmapTask);
        const estimatedDueDate = this.inferDueDate(roadmapTask.estimatedHours);

        const reasonParts: string[] = [];
        if (best.skillScore > 0) {
            reasonParts.push(`${best.user.name} matched ${best.skillScore} keyword(s) from recent work`);
        } else {
            reasonParts.push(`${best.user.name} has the lowest workload (${best.openCount} open items)`);
        }
        reasonParts.push(`Priority set to '${priority}' based on ${roadmapTask.estimatedHours}h estimate`);

        return {
            assigneeId: best.user._id,
            assigneeName: best.user.name,
            priority,
            estimatedDueDate,
            reasoning: reasonParts.join('. '),
        };
    }

    private inferPriority(task: RoadmapTask): ItemPriority {
        const hours = task.estimatedHours;
        if (task.order === 0) return 'high'; // first task in milestone is often critical path
        if (hours >= 40) return 'high';
        if (hours >= 16) return 'medium';
        if (hours >= 4) return 'low';
        return 'low';
    }

    private inferDueDate(estimatedHours: number): Date | undefined {
        if (!estimatedHours || estimatedHours <= 0) return undefined;
        const workdaysNeeded = Math.ceil(estimatedHours / 6); // ~6 productive hours/day
        const due = new Date();
        // Skip weekends naively by adding extra buffer days
        due.setDate(due.getDate() + Math.ceil(workdaysNeeded * 1.4));
        return due;
    }
}
