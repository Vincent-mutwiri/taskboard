import { ItemRepository } from '@/lib/db/repositories/item.repository';
import { ProjectRepository } from '@/lib/db/repositories/project.repository';
import type { Item } from '@/lib/types/item.types';
import type { Project } from '@/lib/types/project.types';
import { NotFoundError } from '@/lib/utils/errors';

/**
 * Projects and tasks belong to the user in `createdByUserId`; admins get no exception.
 * Someone else's record is reported as missing (404, not 403) so ids cannot be probed.
 */
export async function requireOwnedProject(projectId: string, userId: string): Promise<Project> {
    const project = await new ProjectRepository().findOwnedById(projectId, userId);
    if (!project) throw new NotFoundError('Project');
    return project;
}

export async function requireOwnedItem(itemId: string, userId: string): Promise<Item> {
    const item = await new ItemRepository().findOwnedById(itemId, userId);
    if (!item) throw new NotFoundError('Item');
    return item;
}
