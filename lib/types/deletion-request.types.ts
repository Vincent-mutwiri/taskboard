export type DeletionRequestStatus = 'pending' | 'approved' | 'denied' | 'auto_approved';
export type DeletionMode = 'permanent' | 'archive' | 'move_to_parent';

export interface TaskReassignmentMapping {
    itemId: string;
    targetProjectId: string;
}

export interface TaskReassignmentPlan {
    mode: 'reassign' | 'archive_all';
    mappings?: TaskReassignmentMapping[];
}

export interface DeletionRequest {
    _id: string;
    projectId: string;
    requestedByUserId: string;
    status: DeletionRequestStatus;
    deletionMode: DeletionMode;
    reason: string;
    adminResponse?: string;
    reviewedByUserId?: string;
    reviewedAt?: Date;
    executedAt?: Date;
    taskReassignmentPlan?: TaskReassignmentPlan;
    createdAt: Date;
    updatedAt: Date;
}

export interface CreateDeletionRequestInput {
    projectId: string;
    requestedByUserId: string;
    deletionMode: DeletionMode;
    reason: string;
    taskReassignmentPlan?: TaskReassignmentPlan;
}

export interface UpdateDeletionRequestInput {
    status?: DeletionRequestStatus;
    adminResponse?: string;
    reviewedByUserId?: string;
    reviewedAt?: Date;
    executedAt?: Date;
}

export interface DeletionRequestWithDetails extends DeletionRequest {
    projectName: string;
    requesterName: string;
    requesterEmail: string;
    requesterAvatarUrl?: string;
    reviewerName?: string;
    parentProjectId?: string;
    parentProjectName?: string;
    taskCount: number;
    bugCount: number;
}
