import type { ObjectId } from 'mongodb';

// ─── Status & enums ────────────────────────────────────────────────────────────

export type RoadmapStatus = 'draft' | 'active' | 'completed' | 'archived';

// ─── App-layer types (string IDs) ──────────────────────────────────────────────

/**
 * An individual task within a roadmap milestone.
 * Has four structured sub-fields (objective, implementation, test, demo)
 * and an optional array of linked work-item IDs after conversion.
 */
export interface RoadmapTask {
    id: string;
    title: string;
    /** One-sentence goal of this task */
    objective: string;
    /** Step-by-step implementation guidance */
    implementation: string[];
    /** Acceptance / testing requirements */
    testRequirements: string;
    /** How to demo / show this task is done */
    demoDescription: string;
    estimatedHours: number;
    tags: string[];
    /** IDs of work items (Item._id) that were created from this roadmap task */
    linkedTaskIds: string[];
    /** Manually marked complete by a user (independent of linked work items) */
    completed?: boolean;
    order: number;
}

export interface RoadmapMilestone {
    id: string;
    title: string;
    description: string;
    tasks: RoadmapTask[];
    estimatedDuration: string;
    order: number;
}

export interface RoadmapPhase {
    id: string;
    title: string;
    description: string;
    milestones: RoadmapMilestone[];
    estimatedDuration: string;
    order: number;
}

export interface Roadmap {
    _id: string;
    title: string;
    description: string;
    /** The original feature description provided by the user */
    featureDescription: string;
    phases: RoadmapPhase[];
    createdByUserId: string;
    /** User IDs allowed to view and edit this roadmap */
    collaboratorUserIds: string[];
    status: RoadmapStatus;
    tags: string[];
    /** ISO string of the last time any linked task was synced */
    lastSyncedAt?: Date;
    createdAt: Date;
    updatedAt: Date;
}

// ─── MongoDB document types (ObjectId IDs) ─────────────────────────────────────

/** RoadmapTask as stored in MongoDB (tasks are embedded, no ObjectId needed) */
export type RoadmapTaskDocument = RoadmapTask;
export type RoadmapMilestoneDocument = RoadmapMilestone;
export type RoadmapPhaseDocument = RoadmapPhase;

export interface RoadmapDocument extends Omit<Roadmap, '_id' | 'createdByUserId' | 'collaboratorUserIds'> {
    _id: ObjectId;
    createdByUserId: ObjectId;
    collaboratorUserIds: ObjectId[];
}

// ─── Input / output types ──────────────────────────────────────────────────────

export interface CreateRoadmapData {
    title: string;
    description: string;
    featureDescription: string;
    phases: RoadmapPhase[];
    createdByUserId: string;
    collaboratorUserIds?: string[];
    status?: RoadmapStatus;
    tags?: string[];
}

export interface UpdateRoadmapData {
    title?: string;
    description?: string;
    featureDescription?: string;
    phases?: RoadmapPhase[];
    collaboratorUserIds?: string[];
    status?: RoadmapStatus;
    tags?: string[];
    lastSyncedAt?: Date;
}

/** Returned by getRoadmapProgressStats() */
export interface RoadmapProgressStats {
    overall: number;
    phases: { phaseId: string; title: string; progress: number }[];
    taskStats: {
        total: number;
        linked: number;
        inProgress: number;
        completed: number;
    };
}
