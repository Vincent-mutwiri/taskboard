import { RoadmapRepository } from '@/lib/db/repositories/roadmap.repository';
import { ItemRepository } from '@/lib/db/repositories/item.repository';
import type { ItemService } from './item.service';

/**
 * Service for bidirectional sync between roadmaps and work items.
 *
 * Design: sync is "lazy" — we only update lastSyncedAt timestamps.
 * Progress is recalculated on demand from live work item statuses.
 * Actual propagation of roadmap edits to work items requires explicit
 * user confirmation (surfaced by the UI polling sync-status).
 */
export class RoadmapSyncService {
    private roadmapRepository = new RoadmapRepository();
    private itemRepository = new ItemRepository();

    /**
     * Called after a work item is updated.
     * If the item is linked to a roadmap, touches lastSyncedAt so
     * collaborators polling sync-status see a change.
     */
    async syncTaskStatusToRoadmap(itemId: string): Promise<void> {
        const item = await this.itemRepository.findById(itemId);
        if (!item?.roadmapId) return;

        await this.roadmapRepository.touchLastSyncedAt(item.roadmapId);
    }

    /**
     * Propagates roadmap task title/description changes to linked work items.
     * This is a user-confirmed action — not called automatically.
     *
     * @param roadmapId - The roadmap being updated
     * @param updatedTaskIds - RoadmapTask IDs whose data should propagate
     * @param userId - The user confirming the propagation
     * @param itemService - Injected to avoid a circular runtime dependency
     */
    async applyRoadmapChangesToTasks(
        roadmapId: string,
        updatedTaskIds: string[],
        userId: string,
        itemService: ItemService
    ): Promise<{ updatedCount: number; errors: string[] }> {
        const roadmap = await this.roadmapRepository.findById(roadmapId);
        if (!roadmap) throw new Error('Roadmap not found');

        const errors: string[] = [];
        let updatedCount = 0;

        for (const phase of roadmap.phases) {
            for (const milestone of phase.milestones) {
                for (const roadmapTask of milestone.tasks) {
                    if (!updatedTaskIds.includes(roadmapTask.id)) continue;
                    if (roadmapTask.linkedTaskIds.length === 0) continue;

                    // Build updated description from current roadmap task
                    const description = [
                        `**Objective:** ${roadmapTask.objective}`,
                        '',
                        `**Implementation:**`,
                        roadmapTask.implementation.map((step, i) => `${i + 1}. ${step}`).join('\n'),
                        '',
                        `**Test Requirements:** ${roadmapTask.testRequirements}`,
                        '',
                        `**Demo:** ${roadmapTask.demoDescription}`,
                        '',
                        `*Generated from roadmap: ${roadmap.title}*`,
                    ].join('\n');

                    for (const linkedItemId of roadmapTask.linkedTaskIds) {
                        try {
                            await itemService.updateItem(
                                linkedItemId,
                                {
                                    title: roadmapTask.title,
                                    description,
                                    tags: roadmapTask.tags,
                                },
                                userId
                            );
                            updatedCount++;
                        } catch (err) {
                            const msg = err instanceof Error ? err.message : String(err);
                            errors.push(`Failed to update item ${linkedItemId}: ${msg}`);
                        }
                    }
                }
            }
        }

        return { updatedCount, errors };
    }
}
