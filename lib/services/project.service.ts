import { ProjectRepository } from '../db/repositories/project.repository';
import { ItemRepository } from '../db/repositories/item.repository';
import { Project, ProjectWithStats, CreateProjectInput, UpdateProjectInput } from '../types/project.types';
import { CommentRepository } from '../db/repositories/comment.repository';
import { ResourceRepository } from '../db/repositories/resource.repository';
import { ActivityService } from './activity.service';
import { requireOwnedProject } from '../auth/ownership';

export class ProjectService {
    private projectRepository: ProjectRepository;
    private itemRepository: ItemRepository;
    private commentRepository: CommentRepository;
    private resourceRepository: ResourceRepository;
    private activityService: ActivityService;

    constructor() {
        this.projectRepository = new ProjectRepository();
        this.itemRepository = new ItemRepository();
        this.commentRepository = new CommentRepository();
        this.resourceRepository = new ResourceRepository();
        this.activityService = new ActivityService();
    }

    /**
     * Create a new project
     */
    async createProject(input: CreateProjectInput, createdByUserId: string): Promise<Project> {
        // Prevent nested subprojects (max 2 levels: parent → subproject)
        if (input.parentProjectId) {
            const parentProject = await requireOwnedProject(input.parentProjectId, createdByUserId);
            if (parentProject.parentProjectId) {
                throw new Error('Cannot create subproject within a subproject. Maximum nesting level is 2.');
            }
        }

        const project = await this.projectRepository.create(input, createdByUserId);
        try {
            const isSubproject = !!input.parentProjectId;
            await this.activityService.record({
                type: 'project_created',
                actorUserId: createdByUserId,
                audienceUserIds: [createdByUserId],
                projectId: project._id,
                title: isSubproject ? `New subproject: ${project.name}` : `New project: ${project.name}`,
            });
        } catch (e) {
            console.error('Activity log failed:', e);
        }
        return project;
    }

    /**
     * Update an existing project
     */
    async updateProject(projectId: string, input: UpdateProjectInput, actorUserId: string): Promise<Project | null> {
        await requireOwnedProject(projectId, actorUserId);
        if (input.parentProjectId) {
            await requireOwnedProject(input.parentProjectId, actorUserId);
        }

        const updated = await this.projectRepository.update(projectId, input);
        if (updated) {
            try {
                await this.activityService.record({
                    type: 'project_updated',
                    actorUserId,
                    audienceUserIds: [actorUserId],
                    projectId: updated._id,
                    title: `Project updated: ${updated.name}`,
                });
            } catch (e) {
                console.error('Activity log failed:', e);
            }
        }
        return updated;
    }

    /**
     * Permanently delete a project with its subprojects, tasks and comments
     */
    async deleteProject(projectId: string, actorUserId: string): Promise<boolean> {
        const project = await requireOwnedProject(projectId, actorUserId);
        const subprojects = await this.projectRepository.findSubprojects(projectId, actorUserId, { includeArchived: true });
        for (const subproject of subprojects) {
            await this.deleteProjectContents(subproject._id);
        }
        const ok = await this.deleteProjectContents(projectId);
        if (ok) {
            try {
                await this.activityService.record({
                    type: 'project_deleted',
                    actorUserId,
                    audienceUserIds: [actorUserId],
                    projectId,
                    title: `Project deleted: ${project.name}`,
                });
            } catch (e) {
                console.error('Activity log failed:', e);
            }
        }
        return ok;
    }

    /** The project goes last, so a failure part-way leaves it in place and the delete can be retried. */
    private async deleteProjectContents(projectId: string): Promise<boolean> {
        const itemIds = await this.itemRepository.deleteByProject(projectId);
        await this.commentRepository.deleteByItems(itemIds);

        for (const resource of await this.resourceRepository.findByProject(projectId)) {
            const projectIds = resource.projectIds.filter(id => id !== projectId);
            if (projectIds.length > 0) {
                await this.resourceRepository.update(resource._id, { projectId: projectIds[0], projectIds });
            } else {
                await this.resourceRepository.delete(resource._id);
            }
        }

        return this.projectRepository.delete(projectId);
    }

    /**
     * Get one of the user's projects by ID
     */
    async getProjectById(projectId: string, userId: string): Promise<Project | null> {
        return await this.projectRepository.findOwnedById(projectId, userId);
    }

    /**
     * Get all of the user's projects
     */
    async getAllProjects(userId: string): Promise<Project[]> {
        return await this.projectRepository.findAllByOwner(userId);
    }

    async getArchivedProjects(userId: string): Promise<Project[]> {
        return await this.projectRepository.findArchivedByOwner(userId);
    }

    async archiveProject(projectId: string, userId: string): Promise<Project | null> {
        await requireOwnedProject(projectId, userId);

        const archived = await this.projectRepository.archive(projectId, userId);
        if (archived) {
            try {
                await this.activityService.record({
                    type: 'project_archived',
                    actorUserId: userId,
                    audienceUserIds: [userId],
                    projectId: archived._id,
                    title: `Project archived: ${archived.name}`,
                });
            } catch (e) {
                console.error('Activity log failed:', e);
            }
        }
        return archived;
    }

    async unarchiveProject(projectId: string, userId: string): Promise<Project | null> {
        await requireOwnedProject(projectId, userId);

        const unarchived = await this.projectRepository.unarchive(projectId);
        if (unarchived) {
            try {
                await this.activityService.record({
                    type: 'project_restored',
                    actorUserId: userId,
                    audienceUserIds: [userId],
                    projectId: unarchived._id,
                    title: `Project restored: ${unarchived.name}`,
                });
            } catch (e) {
                console.error('Activity log failed:', e);
            }
        }
        return unarchived;
    }

    /**
     * Get project with statistics (task/bug counts)
     */
    async getProjectWithStats(projectId: string, userId: string): Promise<ProjectWithStats | null> {
        const project = await this.projectRepository.findOwnedById(projectId, userId);

        if (!project) {
            return null;
        }

        const [openTasksCount, totalTasksCount, completedTasksCount, openBugsCount, totalBugsCount, backlogCount] = await Promise.all([
            this.itemRepository.countByProject(projectId, {
                createdBy: userId,
                type: 'task',
                excludeDone: true,
            }),
            this.itemRepository.countByProject(projectId, {
                createdBy: userId,
                type: 'task',
            }),
            this.itemRepository.countByProject(projectId, {
                createdBy: userId,
                type: 'task',
                status: 'done',
            }),
            this.itemRepository.countByProject(projectId, {
                createdBy: userId,
                type: 'bug',
                excludeDone: true,
            }),
            this.itemRepository.countByProject(projectId, {
                createdBy: userId,
                type: 'bug',
            }),
            this.itemRepository.countByProject(projectId, {
                createdBy: userId,
                status: 'backlog',
            }),
        ]);

        return {
            ...project,
            openTasksCount,
            totalTasksCount,
            completedTasksCount,
            openBugsCount,
            totalBugsCount,
            backlogCount,
        };
    }

    /**
     * Get all of the user's projects with statistics
     */
    async getAllProjectsWithStats(userId: string): Promise<ProjectWithStats[]> {
        const projects = await this.projectRepository.findAllByOwner(userId);
        const projectsById = new Map(projects.map(project => [project._id, project]));
        const projectIds = projects.map(project => project._id);
        const directSubprojectIdsByParentId = projects.reduce((map, project) => {
            if (!project.parentProjectId) {
                return map;
            }

            const subprojectIds = map.get(project.parentProjectId) ?? [];
            subprojectIds.push(project._id);
            map.set(project.parentProjectId, subprojectIds);
            return map;
        }, new Map<string, string[]>());

        const [
            openTasksByProject,
            totalTasksByProject,
            completedTasksByProject,
            openBugsByProject,
            totalBugsByProject,
            backlogByProject,
            taskStatusByProject,
        ] = await Promise.all([
            this.itemRepository.countByProjectsGrouped(projectIds, {
                createdBy: userId,
                type: 'task',
                excludeDone: true,
            }),
            this.itemRepository.countByProjectsGrouped(projectIds, {
                createdBy: userId,
                type: 'task',
            }),
            this.itemRepository.countByProjectsGrouped(projectIds, {
                createdBy: userId,
                type: 'task',
                status: 'done',
            }),
            this.itemRepository.countByProjectsGrouped(projectIds, {
                createdBy: userId,
                type: 'bug',
                excludeDone: true,
            }),
            this.itemRepository.countByProjectsGrouped(projectIds, {
                createdBy: userId,
                type: 'bug',
            }),
            this.itemRepository.countByProjectsGrouped(projectIds, {
                createdBy: userId,
                status: 'backlog',
            }),
            this.itemRepository.countTasksByStatusGrouped(projectIds, userId),
        ]);

        const readCount = (counts: Map<string, number>, projectId: string): number => counts.get(projectId) ?? 0;
        const sumCounts = (counts: Map<string, number>, ids: string[]): number => (
            ids.reduce((total, id) => total + readCount(counts, id), 0)
        );
        const getProjectIdsForStats = (project: Project): string[] => {
            if (project.parentProjectId) {
                return [project._id];
            }

            return [project._id, ...(directSubprojectIdsByParentId.get(project._id) ?? [])];
        };

        return projects.map(project => {
            const directSubprojectIds = project.parentProjectId
                ? []
                : directSubprojectIdsByParentId.get(project._id) ?? [];
            const projectIdsForStats = getProjectIdsForStats(project);
            const parentProject = project.parentProjectId ? projectsById.get(project.parentProjectId) : undefined;
            const parentProjectIdsForStats = parentProject ? getProjectIdsForStats(parentProject) : [];
            const subprojectsBreakdown = directSubprojectIds.length > 0
                ? directSubprojectIds.map(subprojectId => {
                    const subproject = projectsById.get(subprojectId);
                    return {
                        projectId: subprojectId,
                        projectName: subproject?.name ?? 'Subproject',
                        totalTasksCount: readCount(totalTasksByProject, subprojectId),
                        completedTasksCount: readCount(completedTasksByProject, subprojectId),
                    };
                })
                : undefined;

            return {
                ...project,
                openTasksCount: sumCounts(openTasksByProject, projectIdsForStats),
                totalTasksCount: sumCounts(totalTasksByProject, projectIdsForStats),
                completedTasksCount: sumCounts(completedTasksByProject, projectIdsForStats),
                openBugsCount: sumCounts(openBugsByProject, projectIdsForStats),
                totalBugsCount: sumCounts(totalBugsByProject, projectIdsForStats),
                backlogCount: sumCounts(backlogByProject, projectIdsForStats),
                subprojectsBreakdown,
                directTasksCount: directSubprojectIds.length > 0 ? readCount(totalTasksByProject, project._id) : undefined,
                directCompletedTasksCount: directSubprojectIds.length > 0 ? readCount(completedTasksByProject, project._id) : undefined,
                parentProjectName: parentProject?.name,
                parentTotalTasks: parentProject ? sumCounts(totalTasksByProject, parentProjectIdsForStats) : undefined,
                parentCompletedTasks: parentProject ? sumCounts(completedTasksByProject, parentProjectIdsForStats) : undefined,
                taskStatusBreakdown: taskStatusByProject.get(project._id),
            };
        });
    }

    /**
     * Move project to a new parent (or make it root)
     */
    async moveProject(projectId: string, newParentId: string | null, actorUserId: string): Promise<Project | null> {
        await requireOwnedProject(projectId, actorUserId);

        // Prevent circular references
        if (newParentId && projectId === newParentId) {
            throw new Error('Cannot move project to itself');
        }

        // Check if newParentId would create a circular reference or nested subprojects
        if (newParentId) {
            const parent = await requireOwnedProject(newParentId, actorUserId);

            // Prevent nested subprojects (max 2 levels)
            if (parent.parentProjectId) {
                throw new Error('Cannot move project to a subproject. Maximum nesting level is 2.');
            }
            
            // Check if the new parent is a descendant of the project being moved
            let currentParent = parent;
            while (currentParent.parentProjectId) {
                if (currentParent.parentProjectId === projectId) {
                    throw new Error('Cannot move project to its own descendant');
                }
                const nextParent = await this.projectRepository.findById(currentParent.parentProjectId);
                if (!nextParent) break;
                currentParent = nextParent;
            }
        }

        const updated = await this.projectRepository.update(projectId, { 
            parentProjectId: newParentId 
        });

        if (updated) {
            try {
                await this.activityService.record({
                    type: 'project_updated',
                    actorUserId,
                    audienceUserIds: [actorUserId],
                    projectId: updated._id,
                    title: `Project moved: ${updated.name}`,
                });
            } catch (e) {
                console.error('Activity log failed:', e);
            }
        }

        return updated;
    }

    /**
     * Get subprojects with statistics for project detail cards.
     */
    async getSubprojectsWithStats(parentProjectId: string, userId: string): Promise<ProjectWithStats[]> {
        const projectsWithStats = await this.getAllProjectsWithStats(userId);
        return projectsWithStats.filter(project => project.parentProjectId === parentProjectId);
    }
}
