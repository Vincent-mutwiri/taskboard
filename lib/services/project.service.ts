import { ProjectRepository } from '../db/repositories/project.repository';
import { ItemRepository } from '../db/repositories/item.repository';
import { Project, ProjectWithStats, CreateProjectInput, UpdateProjectInput } from '../types/project.types';
import { ActivityService } from './activity.service';

export class ProjectService {
    private projectRepository: ProjectRepository;
    private itemRepository: ItemRepository;
    private activityService: ActivityService;

    constructor() {
        this.projectRepository = new ProjectRepository();
        this.itemRepository = new ItemRepository();
        this.activityService = new ActivityService();
    }

    /**
     * Create a new project
     */
    async createProject(input: CreateProjectInput, createdByUserId: string): Promise<Project> {
        // Prevent nested subprojects (max 2 levels: parent → subproject)
        if (input.parentProjectId) {
            const parentProject = await this.projectRepository.findById(input.parentProjectId);
            if (parentProject?.parentProjectId) {
                throw new Error('Cannot create subproject within a subproject. Maximum nesting level is 2.');
            }
        }

        const project = await this.projectRepository.create(input, createdByUserId);
        try {
            const audienceUserIds = await this.activityService.audienceAllUserIds();
            const isSubproject = !!input.parentProjectId;
            await this.activityService.record({
                type: 'project_created',
                actorUserId: createdByUserId,
                audienceUserIds,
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
        const updated = await this.projectRepository.update(projectId, input);
        if (updated) {
            try {
                const audienceUserIds = await this.activityService.audienceAllUserIds();
                await this.activityService.record({
                    type: 'project_updated',
                    actorUserId: actorUserId,
                    audienceUserIds,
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
     * Delete a project
     */
    async deleteProject(projectId: string, actorUserId: string): Promise<boolean> {
        const project = await this.projectRepository.findById(projectId);
        const ok = await this.projectRepository.delete(projectId);
        if (ok && project) {
            try {
                const audienceUserIds = await this.activityService.audienceAllUserIds();
                await this.activityService.record({
                    type: 'project_deleted',
                    actorUserId,
                    audienceUserIds,
                    projectId,
                    title: `Project deleted: ${project.name}`,
                });
            } catch (e) {
                console.error('Activity log failed:', e);
            }
        }
        return ok;
    }

    /**
     * Get project by ID
     */
    async getProjectById(projectId: string): Promise<Project | null> {
        return await this.projectRepository.findById(projectId);
    }

    /**
     * Get all projects
     */
    async getAllProjects(): Promise<Project[]> {
        return await this.projectRepository.findAll();
    }

    async getArchivedProjects(): Promise<Project[]> {
        return await this.projectRepository.findArchivedProjects();
    }

    async archiveProject(projectId: string, userId: string): Promise<Project | null> {
        const project = await this.projectRepository.findById(projectId);
        if (!project) return null;

        const archived = await this.projectRepository.archive(projectId, userId);
        if (archived) {
            try {
                const audienceUserIds = await this.activityService.audienceAllUserIds();
                await this.activityService.record({
                    type: 'project_archived',
                    actorUserId: userId,
                    audienceUserIds,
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
        const project = await this.projectRepository.findById(projectId);
        if (!project) return null;

        const unarchived = await this.projectRepository.unarchive(projectId);
        if (unarchived) {
            try {
                const audienceUserIds = await this.activityService.audienceAllUserIds();
                await this.activityService.record({
                    type: 'project_restored',
                    actorUserId: userId,
                    audienceUserIds,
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
    async getProjectWithStats(projectId: string): Promise<ProjectWithStats | null> {
        const project = await this.projectRepository.findById(projectId);

        if (!project) {
            return null;
        }

        const [openTasksCount, totalTasksCount, completedTasksCount, openBugsCount, totalBugsCount, backlogCount] = await Promise.all([
            this.itemRepository.countByProject(projectId, {
                type: 'task',
                excludeDone: true,
            }),
            this.itemRepository.countByProject(projectId, {
                type: 'task',
            }),
            this.itemRepository.countByProject(projectId, {
                type: 'task',
                status: 'done',
            }),
            this.itemRepository.countByProject(projectId, {
                type: 'bug',
                excludeDone: true,
            }),
            this.itemRepository.countByProject(projectId, {
                type: 'bug',
            }),
            this.itemRepository.countByProject(projectId, {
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
     * Get all projects with statistics
     */
    async getAllProjectsWithStats(): Promise<ProjectWithStats[]> {
        const projects = await this.projectRepository.findAll();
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
                type: 'task',
                excludeDone: true,
            }),
            this.itemRepository.countByProjectsGrouped(projectIds, {
                type: 'task',
            }),
            this.itemRepository.countByProjectsGrouped(projectIds, {
                type: 'task',
                status: 'done',
            }),
            this.itemRepository.countByProjectsGrouped(projectIds, {
                type: 'bug',
                excludeDone: true,
            }),
            this.itemRepository.countByProjectsGrouped(projectIds, {
                type: 'bug',
            }),
            this.itemRepository.countByProjectsGrouped(projectIds, {
                status: 'backlog',
            }),
            this.itemRepository.countTasksByStatusGrouped(projectIds),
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
        // Prevent circular references
        if (newParentId && projectId === newParentId) {
            throw new Error('Cannot move project to itself');
        }

        // Check if newParentId would create a circular reference or nested subprojects
        if (newParentId) {
            const parent = await this.projectRepository.findById(newParentId);
            if (!parent) {
                throw new Error('Parent project not found');
            }
            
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
                const audienceUserIds = await this.activityService.audienceAllUserIds();
                await this.activityService.record({
                    type: 'project_updated',
                    actorUserId,
                    audienceUserIds,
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
     * Get subprojects of a parent project
     */
    async getSubprojects(parentProjectId: string): Promise<Project[]> {
        return await this.projectRepository.findSubprojects(parentProjectId);
    }

    /**
     * Get subprojects with statistics for project detail cards.
     */
    async getSubprojectsWithStats(parentProjectId: string): Promise<ProjectWithStats[]> {
        const projectsWithStats = await this.getAllProjectsWithStats();
        return projectsWithStats.filter(project => project.parentProjectId === parentProjectId);
    }

    /**
     * Get root projects (projects without a parent)
     */
    async getRootProjects(): Promise<Project[]> {
        return await this.projectRepository.findRootProjects();
    }
}
