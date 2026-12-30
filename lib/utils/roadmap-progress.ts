import type { Roadmap, RoadmapPhase, RoadmapProgressStats } from '@/lib/types/roadmap.types';
import type { Item } from '@/lib/types/item.types';

/** Status weight: done=100, in_progress=50, everything else=0 */
function statusWeight(status: Item['status']): number {
    if (status === 'done') return 100;
    if (status === 'in_progress') return 50;
    return 0;
}

/**
 * Calculates progress for a single phase based on the status of its tasks'
 * linked work items.
 *
 * - If a roadmap task has no linked items → it counts as 0% complete.
 * - If it has linked items → average their status weights.
 * - Phase progress = average across all tasks in all milestones.
 */
export function calculatePhaseProgress(phase: RoadmapPhase, allLinkedItems: Item[]): number {
    const linkedById = new Map<string, Item>(allLinkedItems.map(i => [i._id, i]));

    const allTasks = phase.milestones.flatMap(m => m.tasks);
    if (allTasks.length === 0) return 0;

    let total = 0;
    for (const task of allTasks) {
        // Manually completed tasks count as fully done.
        if (task.completed) {
            total += 100;
            continue;
        }
        if (task.linkedTaskIds.length === 0) {
            total += 0;
        } else {
            const weights = task.linkedTaskIds
                .map(id => linkedById.get(id))
                .filter((item): item is Item => item !== undefined)
                .map(item => statusWeight(item.status));

            if (weights.length === 0) {
                total += 0;
            } else {
                total += weights.reduce((a, b) => a + b, 0) / weights.length;
            }
        }
    }

    return Math.round(total / allTasks.length);
}

/**
 * Calculates overall roadmap progress as a weighted average across all phases.
 */
export function calculateOverallProgress(roadmap: Roadmap, allLinkedItems: Item[]): number {
    if (roadmap.phases.length === 0) return 0;

    const phaseProgressValues = roadmap.phases.map(phase =>
        calculatePhaseProgress(phase, allLinkedItems)
    );

    const sum = phaseProgressValues.reduce((a, b) => a + b, 0);
    return Math.round(sum / roadmap.phases.length);
}

/**
 * Returns detailed progress stats for display in the roadmap UI.
 */
export function getRoadmapProgressStats(
    roadmap: Roadmap,
    linkedItems: Item[]
): RoadmapProgressStats {
    const linkedById = new Map<string, Item>(linkedItems.map(i => [i._id, i]));

    const allTasks = roadmap.phases
        .flatMap(p => p.milestones)
        .flatMap(m => m.tasks);

    let linked = 0;
    let inProgress = 0;
    let completed = 0;

    for (const task of allTasks) {
        // Manually completed tasks count as completed regardless of linked items.
        if (task.completed) {
            completed++;
            continue;
        }

        const taskLinkedItems = task.linkedTaskIds
            .map(id => linkedById.get(id))
            .filter((i): i is Item => i !== undefined);

        if (taskLinkedItems.length > 0) {
            linked++;
            const anyInProgress = taskLinkedItems.some(i => i.status === 'in_progress');
            const allDone = taskLinkedItems.every(i => i.status === 'done');
            if (allDone) completed++;
            else if (anyInProgress) inProgress++;
        }
    }

    const phases = roadmap.phases.map(phase => ({
        phaseId: phase.id,
        title: phase.title,
        progress: calculatePhaseProgress(phase, linkedItems),
    }));

    return {
        overall: calculateOverallProgress(roadmap, linkedItems),
        phases,
        taskStats: {
            total: allTasks.length,
            linked,
            inProgress,
            completed,
        },
    };
}
