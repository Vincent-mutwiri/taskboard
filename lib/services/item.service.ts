import { ItemRepository } from '../db/repositories/item.repository';
import { ProjectRepository } from '../db/repositories/project.repository';
import { UploadService } from './upload.service';
import { ActivityService } from './activity.service';
import { Item, CreateItemInput, UpdateItemInput } from '../types/item.types';
import { CreateItemSchema, UpdateItemSchema } from '../schemas/item.schema';
import { RoadmapSyncService } from './roadmap-sync.service';
import { requireOwnedItem, requireOwnedProject } from '../auth/ownership';
import { ValidationError } from '../utils/errors';

/**
 * Service for managing work items (tasks and bugs).
 * Handles CRUD operations, validation and image uploads.
 * Items are private: only the user who created one can read or change it.
 * 
 * Key responsibilities:
 * - Validates all inputs using Zod schemas
 * - Manages item lifecycle (create, update, delete)
 * - Handles bug image uploads via UploadService
 * - Ensures items are only placed in projects the user owns
 */
export class ItemService {
    private itemRepository: ItemRepository;
    private projectRepository: ProjectRepository;
    private uploadService: UploadService;
    private activityService: ActivityService;
    private roadmapSyncService: RoadmapSyncService;

    constructor() {
        this.itemRepository = new ItemRepository();
        this.projectRepository = new ProjectRepository();
        this.uploadService = new UploadService();
        this.activityService = new ActivityService();
        this.roadmapSyncService = new RoadmapSyncService();
    }

    /**
     * Creates a new work item (task or bug).
     * 
     * Process flow:
     * 1. Validates input data against schema
     * 2. Verifies the user owns the project
     * 3. Verifies the item is not assigned to someone else
     * 4. Creates item in database
     * 5. Uploads images to S3 (for bugs only)
     * 
     * @param input - Item creation data including title, description, type, etc.
     * @param createdByUserId - ID of the user creating the item
     * @returns The created item with all fields populated
     * @throws Error if validation fails or the project is not the user's own
     */
    async createItem(input: CreateItemInput, createdByUserId: string): Promise<Item> {
        // Validate input
        const validatedInput = CreateItemSchema.parse(input);

        const project = await requireOwnedProject(validatedInput.projectId, createdByUserId);
        this.assertNotAssignedToOthers(validatedInput.assigneeId, createdByUserId);

        // Create the item
        const item = await this.itemRepository.create({
            title: validatedInput.title,
            description: validatedInput.description,
            type: validatedInput.type,
            status: validatedInput.status || 'backlog',
            priority: validatedInput.priority || 'medium',
            projectId: validatedInput.projectId,
            assigneeId: validatedInput.assigneeId,
            createdByUserId,
            tags: validatedInput.tags || [],
            dueDate: validatedInput.dueDate ? new Date(validatedInput.dueDate) : undefined,
            roadmapId: validatedInput.roadmapId,
            roadmapTaskId: validatedInput.roadmapTaskId,
        });

        // Handle image uploads for any item type (tasks and bugs)
        if (input.images && input.images.length > 0) {
            for (const imageFile of input.images) {
                const imageUrl = await this.uploadService.uploadItemImage(imageFile, item._id);
                await this.itemRepository.addImage(item._id, imageUrl);
            }
            // Refresh item to get updated images
            const updatedItem = await this.itemRepository.findById(item._id);
            if (updatedItem) {
                Object.assign(item, updatedItem);
            }
        }

        await this.safeActivity(async () => {
            await this.activityService.record({
                type: 'item_created',
                actorUserId: createdByUserId,
                audienceUserIds: [createdByUserId],
                projectId: item.projectId,
                itemId: item._id,
                title: `Created ${item.type}: ${item.title}`,
                meta: { projectName: project.name },
            });
        });

        return item;
    }

    /**
     * Updates an existing work item.
     * 
     * Process flow:
     * 1. Validates input data against schema
     * 2. Verifies the user owns the item
     * 3. Verifies the new project and assignee (if changing them)
     * 4. Updates item in database
     * 
     * Note: Only provided fields are updated; undefined fields are left unchanged.
     * 
     * @param itemId - ID of the item to update
     * @param input - Partial item data to update
     * @param userId - ID of the user making the update
     * @returns The updated item
     * @throws Error if validation fails or the item or project is not the user's own
     */
    async updateItem(itemId: string, input: UpdateItemInput, userId: string): Promise<Item> {
        // Validate input
        const validatedInput = UpdateItemSchema.parse(input);

        const existingItem = await requireOwnedItem(itemId, userId);
        this.assertNotAssignedToOthers(validatedInput.assigneeId, userId);

        if (validatedInput.projectId) {
            await requireOwnedProject(validatedInput.projectId, userId);
        }

        // Prepare update data
        const updateData: Partial<Item> = {};
        if (validatedInput.title !== undefined) updateData.title = validatedInput.title;
        if (validatedInput.description !== undefined) updateData.description = validatedInput.description;
        if (validatedInput.status !== undefined) updateData.status = validatedInput.status;
        if (validatedInput.priority !== undefined) updateData.priority = validatedInput.priority;
        if (validatedInput.projectId !== undefined) updateData.projectId = validatedInput.projectId;
        if (validatedInput.assigneeId !== undefined) updateData.assigneeId = validatedInput.assigneeId || undefined;
        if (validatedInput.tags !== undefined) updateData.tags = validatedInput.tags;
        if (validatedInput.dueDate !== undefined) {
            updateData.dueDate = validatedInput.dueDate ? new Date(validatedInput.dueDate) : undefined;
        }

        // Update the item
        const updatedItem = await this.itemRepository.update(itemId, updateData);
        if (!updatedItem) {
            throw new Error('Failed to update item');
        }

        const project = await this.projectRepository.findOwnedById(updatedItem.projectId, userId);

        const newStatus = validatedInput.status;
        const statusLabel: Record<string, string> = {
            backlog: 'Backlog', todo: 'To Do', in_progress: 'In Progress',
            blocked: 'Blocked', done: 'Done',
        };

        if (newStatus && newStatus !== existingItem.status) {
            await this.safeActivity(async () => {
                await this.activityService.record({
                    type: 'item_status_changed',
                    actorUserId: userId,
                    audienceUserIds: [userId],
                    projectId: updatedItem.projectId,
                    itemId: updatedItem._id,
                    title: newStatus === 'done'
                        ? `Completed: ${updatedItem.title}`
                        : `Moved to ${statusLabel[newStatus] ?? newStatus}: ${updatedItem.title}`,
                    meta: {
                        from: existingItem.status,
                        to: newStatus,
                        ...(project?.name ? { projectName: project.name } : {}),
                    },
                });
            });
        } else if (
            validatedInput.title !== undefined ||
            validatedInput.description !== undefined ||
            validatedInput.priority !== undefined ||
            validatedInput.tags !== undefined ||
            validatedInput.dueDate !== undefined ||
            (validatedInput.projectId !== undefined && validatedInput.projectId !== existingItem.projectId)
        ) {
            await this.safeActivity(async () => {
                await this.activityService.record({
                    type: 'item_updated',
                    actorUserId: userId,
                    audienceUserIds: [userId],
                    projectId: updatedItem.projectId,
                    itemId: updatedItem._id,
                    title: `Updated: ${updatedItem.title}`,
                    meta: project?.name != null ? { projectName: project.name } : undefined,
                });
            });
        }

        // Non-blocking roadmap sync: if this item is linked to a roadmap,
        // touch its lastSyncedAt so collaborators see the change via polling.
        void this.triggerRoadmapSync(updatedItem._id);

        return updatedItem;
    }

    // ─── Private: roadmap sync hook ─────────────────────────────────────────────

    /**
     * Non-blocking hook: if the updated item is linked to a roadmap,
     * touches the roadmap's lastSyncedAt so collaborators polling sync-status
     * see a change. Failures are logged, not thrown.
     */
    private async triggerRoadmapSync(itemId: string): Promise<void> {
        try {
            await this.roadmapSyncService.syncTaskStatusToRoadmap(itemId);
        } catch (e) {
            console.error('[ItemService] Roadmap sync failed:', e);
        }
    }

    /**
     * Retrieves a single item by its ID.
     * 
     * @param itemId - ID of the item to retrieve
     * @param userId - ID of the user asking for it
     * @returns The item if the user created it, null otherwise
     */
    async getItemById(itemId: string, userId: string): Promise<Item | null> {
        return await this.itemRepository.findOwnedById(itemId, userId);
    }

    /**
     * Deletes an item permanently.
     * 
     * @param itemId - ID of the item to delete
     * @param userId - ID of the user performing the deletion
     * @throws Error if item not found or deletion fails
     */
    async deleteItem(itemId: string, userId: string): Promise<void> {
        const item = await requireOwnedItem(itemId, userId);

        const project = await this.projectRepository.findOwnedById(item.projectId, userId);

        await this.safeActivity(async () => {
            await this.activityService.record({
                type: 'item_deleted',
                actorUserId: userId,
                audienceUserIds: [userId],
                projectId: item.projectId,
                itemId: item._id,
                title: `Deleted ${item.type}: ${item.title}`,
                meta: project?.name != null ? { projectName: project.name } : undefined,
            });
        });

        const deleted = await this.itemRepository.delete(itemId);
        if (!deleted) {
            throw new Error('Failed to delete item');
        }
    }

    private async safeActivity(fn: () => Promise<unknown>): Promise<void> {
        try {
            await fn();
        } catch (e) {
            console.error('Activity log failed:', e);
        }
    }

    /** Assigning a task to someone else would expose it to them. */
    private assertNotAssignedToOthers(assigneeId: string | null | undefined, userId: string): void {
        if (assigneeId && assigneeId !== userId) {
            throw new ValidationError('Tasks are private, so they can only be assigned to yourself');
        }
    }
}
