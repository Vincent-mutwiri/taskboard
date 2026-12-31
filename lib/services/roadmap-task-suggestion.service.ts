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
 * Tasks are private, so the only possible assignee is the user converting the task.
 * Priority and due date come from the estimated hours.
 */
export class TaskSuggestionService {
    async suggestMetadata(
        roadmapTask: RoadmapTask,
        user: { userId: string; name: string }
    ): Promise<TaskSuggestion> {
        const priority = this.inferPriority(roadmapTask);
        return {
            assigneeId: user.userId,
            assigneeName: user.name,
            priority,
            estimatedDueDate: this.inferDueDate(roadmapTask.estimatedHours),
            reasoning: `Priority set to '${priority}' based on ${roadmapTask.estimatedHours}h estimate`,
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
