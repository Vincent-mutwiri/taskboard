export type ItemType = 'task' | 'bug';
export type ItemStatus = 'backlog' | 'todo' | 'in_progress' | 'blocked' | 'done';
export type ItemPriority = 'low' | 'medium' | 'high' | 'critical';

export interface BugImage {
    _id: string;
    itemId: string;
    imageUrl: string;
    uploadedAt: Date;
}

export interface Item {
    _id: string;
    title: string;
    description: string;
    type: ItemType;
    status: ItemStatus;
    priority: ItemPriority;
    projectId: string;
    assigneeId?: string;
    createdByUserId: string;
    tags: string[];
    dueDate?: Date;
    images: BugImage[];
    /** Set when this work item was converted from a roadmap task */
    roadmapId?: string;
    /** The specific RoadmapTask.id within the roadmap */
    roadmapTaskId?: string;
    createdAt: Date;
    updatedAt: Date;
}

export interface CreateItemInput {
    title: string;
    description: string;
    type: ItemType;
    status?: ItemStatus;
    priority?: ItemPriority;
    projectId: string;
    assigneeId?: string;
    tags?: string[];
    dueDate?: Date;
    images?: File[];
    roadmapId?: string;
    roadmapTaskId?: string;
}

export interface UpdateItemInput {
    title?: string;
    description?: string;
    status?: ItemStatus;
    priority?: ItemPriority;
    projectId?: string;
    assigneeId?: string;
    tags?: string[];
    dueDate?: Date;
    roadmapId?: string;
    roadmapTaskId?: string;
}
