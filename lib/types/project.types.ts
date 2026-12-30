export interface Project {
    _id: string;
    name: string;
    description: string;
    createdByUserId: string;
    tags: string[];
    imageUrl?: string;
    parentProjectId?: string;
    archived?: boolean;
    archivedAt?: Date;
    archivedByUserId?: string;
    createdAt: Date;
    updatedAt: Date;
}

export interface ProjectStatsBreakdown {
    projectId: string;
    projectName: string;
    totalTasksCount: number;
    completedTasksCount: number;
}

export interface TaskStatusBreakdown {
    todo: number;
    in_progress: number;
    blocked: number;
    done: number;
}

export interface ProjectWithStats extends Project {
    openTasksCount: number;
    totalTasksCount: number;
    completedTasksCount: number;
    openBugsCount: number;
    totalBugsCount: number;
    backlogCount: number;
    subprojectsBreakdown?: ProjectStatsBreakdown[];
    directTasksCount?: number;
    directCompletedTasksCount?: number;
    parentProjectName?: string;
    parentTotalTasks?: number;
    parentCompletedTasks?: number;
    taskStatusBreakdown?: TaskStatusBreakdown;
}

export interface CreateProjectInput {
    name: string;
    description: string;
    tags?: string[];
    imageUrl?: string;
    parentProjectId?: string;
}

export interface UpdateProjectInput {
    name?: string;
    description?: string;
    tags?: string[];
    imageUrl?: string;
    parentProjectId?: string | null;
    archived?: boolean;
    archivedAt?: Date;
    archivedByUserId?: string;
}
