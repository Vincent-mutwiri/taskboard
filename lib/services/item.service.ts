import { ItemRepository } from '../db/repositories/item.repository';
import { UserRepository } from '../db/repositories/user.repository';
import { ProjectRepository } from '../db/repositories/project.repository';
import { NotificationService } from './notification.service';
import { UploadService } from './upload.service';
import { ActivityService } from './activity.service';
import { Item, CreateItemInput, UpdateItemInput, ItemStatus } from '../types/item.types';
import { User } from '../types/user.types';
import { CreateItemSchema, UpdateItemSchema } from '../schemas/item.schema';
import { RoadmapSyncService } from './roadmap-sync.service';

/**
 * Service for managing work items (tasks and bugs).
 * Handles CRUD operations, validation, image uploads, and notification triggers.
 * 
 * Key responsibilities:
 * - Validates all inputs using Zod schemas
 * - Manages item lifecycle (create, update, delete)
 * - Handles bug image uploads via UploadService
 * - Triggers email notifications for assignments and status changes
 * - Ensures referential integrity (project and user existence)
 */
export class ItemService {
    private itemRepository: ItemRepository;
    private userRepository: UserRepository;
    private projectRepository: ProjectRepository;
    private notificationService: NotificationService;
    private uploadService: UploadService;
    private activityService: ActivityService;
    private roadmapSyncService: RoadmapSyncService;

    constructor() {
        this.itemRepository = new ItemRepository();
        this.userRepository = new UserRepository();
        this.projectRepository = new ProjectRepository();
        this.notificationService = new NotificationService();
        this.uploadService = new UploadService();
        this.activityService = new ActivityService();
        this.roadmapSyncService = new RoadmapSyncService();
    }

    /**
     * Creates a new work item (task or bug).
     * 
     * Process flow:
     * 1. Validates input data against schema
     * 2. Verifies project exists
     * 3. Verifies assignee exists (if provided)
     * 4. Creates item in database
     * 5. Uploads images to S3 (for bugs only)
     * 6. Sends assignment notification (if assignee is set)
     * 
     * @param input - Item creation data including title, description, type, etc.
     * @param createdByUserId - ID of the user creating the item
     * @returns The created item with all fields populated
     * @throws Error if validation fails, project not found, or assignee not found
     */
    async createItem(input: CreateItemInput, createdByUserId: string): Promise<Item> {
        // Validate input
        const validatedInput = CreateItemSchema.parse(input);
        let assigneeUser: User | null = null;

        // Verify project exists
        const project = await this.projectRepository.findById(validatedInput.projectId);
        if (!project) {
            throw new Error('Project not found');
        }

        // Verify assignee exists if provided
        if (validatedInput.assigneeId) {
            assigneeUser = await this.userRepository.findById(validatedInput.assigneeId);
            if (!assigneeUser) {
                throw new Error('Assignee not found');
            }
            if (assigneeUser.suspended) {
                throw new Error('Cannot assign work items to a suspended user');
            }
        }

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

        // Handle assignment notification
        if (item.assigneeId) {
            await this.handleAssignment(item, item.assigneeId, createdByUserId);
        }

        await this.safeActivity(async () => {
            const audienceUserIds = await this.activityService.audienceAllUserIds();
            await this.activityService.record({
                type: 'item_created',
                actorUserId: createdByUserId,
                audienceUserIds,
                projectId: item.projectId,
                itemId: item._id,
                title: `Created ${item.type}: ${item.title}`,
                meta: { projectName: project.name },
            });
        });

        if (item.assigneeId && item.assigneeId !== createdByUserId) {
            const assignedUserId = item.assigneeId;
            await this.safeActivity(async () => {
                const audienceUserIds = await this.activityService.uniqueAudience(
                    createdByUserId,
                    assignedUserId
                );
                await this.activityService.record({
                    type: 'item_assigned',
                    actorUserId: createdByUserId,
                    audienceUserIds,
                    projectId: item.projectId,
                    itemId: item._id,
                    title: `Assigned: ${item.title}`,
                    meta: {
                        projectName: project.name,
                        assigneeId: assignedUserId,
                        assigneeName: assigneeUser?.name ?? 'Teammate',
                    },
                });
            });
        }

        return item;
    }

    /**
     * Updates an existing work item.
     * 
     * Process flow:
     * 1. Validates input data against schema
     * 2. Retrieves existing item
     * 3. Verifies new assignee exists (if changing assignee)
     * 4. Updates item in database
     * 5. Sends status change notification (if status changed)
     * 6. Sends assignment notification (if assignee changed)
     * 
     * Note: Only provided fields are updated; undefined fields are left unchanged.
     * 
     * @param itemId - ID of the item to update
     * @param input - Partial item data to update
     * @param userId - ID of the user making the update
     * @returns The updated item
     * @throws Error if validation fails, item not found, or assignee not found
     */
    async updateItem(itemId: string, input: UpdateItemInput, userId: string): Promise<Item> {
        // Validate input
        const validatedInput = UpdateItemSchema.parse(input);
        let assigneeUser: User | null = null;

        // Get existing item
        const existingItem = await this.itemRepository.findById(itemId);
        if (!existingItem) {
            throw new Error('Item not found');
        }

        // Verify assignee exists if provided
        if (validatedInput.assigneeId) {
            assigneeUser = await this.userRepository.findById(validatedInput.assigneeId);
            if (!assigneeUser) {
                throw new Error('Assignee not found');
            }
            if (assigneeUser.suspended) {
                throw new Error('Cannot assign work items to a suspended user');
            }
        }

        if (validatedInput.projectId) {
            const targetProject = await this.projectRepository.findById(validatedInput.projectId);
            if (!targetProject) {
                throw new Error('Project not found');
            }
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

        // Handle status change notification
        if (validatedInput.status && validatedInput.status !== existingItem.status) {
            await this.handleStatusChange(updatedItem, existingItem.status, validatedInput.status, userId);
        }

        // Handle assignment change notification
        if (validatedInput.assigneeId !== undefined && validatedInput.assigneeId !== existingItem.assigneeId) {
            if (validatedInput.assigneeId) {
                await this.handleAssignment(updatedItem, validatedInput.assigneeId, userId);
            }
        }

        const project = await this.projectRepository.findById(updatedItem.projectId);

        const newStatus = validatedInput.status;
        const statusLabel: Record<string, string> = {
            backlog: 'Backlog', todo: 'To Do', in_progress: 'In Progress',
            blocked: 'Blocked', done: 'Done',
        };

        if (newStatus && newStatus !== existingItem.status) {
            await this.safeActivity(async () => {
                const audienceUserIds = await this.activityService.audienceAllUserIds();
                await this.activityService.record({
                    type: 'item_status_changed',
                    actorUserId: userId,
                    audienceUserIds,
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
            validatedInput.assigneeId !== undefined &&
            validatedInput.assigneeId !== existingItem.assigneeId &&
            validatedInput.assigneeId
        ) {
            const assignedUserId = validatedInput.assigneeId;
            await this.safeActivity(async () => {
                const audienceUserIds = await this.activityService.uniqueAudience(
                    userId,
                    assignedUserId
                );
                await this.activityService.record({
                    type: 'item_assigned',
                    actorUserId: userId,
                    audienceUserIds,
                    projectId: updatedItem.projectId,
                    itemId: updatedItem._id,
                    title: `Assigned: ${updatedItem.title}`,
                    meta: {
                        ...(project?.name ? { projectName: project.name } : {}),
                        assigneeId: assignedUserId,
                        assigneeName: assigneeUser?.name ?? 'Teammate',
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
                const audienceUserIds = await this.activityService.audienceAllUserIds();
                await this.activityService.record({
                    type: 'item_updated',
                    actorUserId: userId,
                    audienceUserIds,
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
     * @returns The item if found, null otherwise
     */
    async getItemById(itemId: string): Promise<Item | null> {
        return await this.itemRepository.findById(itemId);
    }

    /**
     * Retrieves all items assigned to a specific user.
     * 
     * @param assigneeId - ID of the user whose assigned items to retrieve
     * @returns Array of items assigned to the user
     */
    async getItemsByAssignee(assigneeId: string): Promise<Item[]> {
        return await this.itemRepository.findByAssignee(assigneeId);
    }

    /**
     * Retrieves all items for a project, optionally filtered by type.
     * 
     * @param projectId - ID of the project
     * @param type - Optional filter for item type ('task' or 'bug')
     * @returns Array of items matching the criteria
     */
    async getItemsByProject(projectId: string, type?: 'task' | 'bug'): Promise<Item[]> {
        return await this.itemRepository.findByProject(projectId, { type });
    }

    /**
     * Retrieves all backlog items for a project.
     * Backlog items are those with status 'backlog'.
     * 
     * @param projectId - ID of the project
     * @returns Array of backlog items
     */
    async getBacklogItems(projectId: string): Promise<Item[]> {
        return await this.itemRepository.findByProject(projectId, { status: 'backlog' });
    }

    /**
     * Deletes an item permanently.
     * 
     * @param itemId - ID of the item to delete
     * @param userId - ID of the user performing the deletion
     * @throws Error if item not found or deletion fails
     */
    async deleteItem(itemId: string, userId: string): Promise<void> {
        const item = await this.itemRepository.findById(itemId);
        if (!item) {
            throw new Error('Item not found');
        }

        const project = await this.projectRepository.findById(item.projectId);

        await this.safeActivity(async () => {
            const audienceUserIds = await this.activityService.audienceAllUserIds();
            await this.activityService.record({
                type: 'item_deleted',
                actorUserId: userId,
                audienceUserIds,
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

    /**
     * Handles sending assignment notification when an item is assigned to a user.
     * 
     * Business rules:
     * - No notification sent if user assigns item to themselves
     * - Notification respects user's notification_enabled preference
     * - Failures are logged but don't fail the operation
     * 
     * @param item - The item being assigned
     * @param assigneeId - ID of the user being assigned
     * @param assignedByUserId - ID of the user making the assignment
     * @private
     */
    private async handleAssignment(
        item: Item,
        assigneeId: string,
        assignedByUserId: string
    ): Promise<void> {
        // Don't send notification if user assigns to themselves
        if (assigneeId === assignedByUserId) {
            return;
        }

        try {
            const assignee = await this.userRepository.findById(assigneeId);
            const assignedBy = await this.userRepository.findById(assignedByUserId);
            const project = await this.projectRepository.findById(item.projectId);

            if (assignee && assignedBy && project) {
                await this.notificationService.sendAssignmentNotification(
                    item,
                    assignee,
                    assignedBy,
                    project
                );
            }
        } catch (error) {
            // Log error but don't fail the operation
            console.error('Failed to send assignment notification:', error);
        }
    }

    /**
     * Handles sending status change notification when an item's status is updated.
     * 
     * Business rules:
     * - Only sends if item has an assignee
     * - No notification sent if assignee is the one making the change
     * - Notification respects user's notification_enabled preference
     * - Failures are logged but don't fail the operation
     * 
     * @param item - The item whose status changed
     * @param oldStatus - Previous status value
     * @param newStatus - New status value
     * @param changedByUserId - ID of the user making the change
     * @private
     */
    private async handleStatusChange(
        item: Item,
        oldStatus: ItemStatus,
        newStatus: ItemStatus,
        changedByUserId: string
    ): Promise<void> {
        // Only send notification if item has an assignee
        if (!item.assigneeId) {
            return;
        }

        try {
            const assignee = await this.userRepository.findById(item.assigneeId);
            const changedBy = await this.userRepository.findById(changedByUserId);
            const project = await this.projectRepository.findById(item.projectId);

            if (assignee && changedBy && project) {
                await this.notificationService.sendStatusChangeNotification(
                    item,
                    assignee,
                    oldStatus,
                    newStatus,
                    changedBy,
                    project
                );
            }
        } catch (error) {
            // Log error but don't fail the operation
            console.error('Failed to send status change notification:', error);
        }
    }
}
