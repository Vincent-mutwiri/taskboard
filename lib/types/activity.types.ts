export type ActivityType =
    | 'item_created'
    | 'item_updated'
    | 'item_deleted'
    | 'item_assigned'
    | 'comment_added'
    | 'item_status_changed'
    | 'project_created'
    | 'project_updated'
    | 'project_deleted'
    | 'project_archived'
    | 'project_restored'
    | 'deletion_requested'
    | 'deletion_approved'
    | 'deletion_denied'
    | 'resource_uploaded'
    | 'doc_created'
    | 'doc_updated'
    | 'doc_moved'
    | 'doc_deleted'
    | 'docs_reorganized';

export interface Activity {
    _id: string;
    type: ActivityType;
    actorUserId: string;
    /** Users who should see this in their feed */
    audienceUserIds: string[];
    projectId?: string;
    itemId?: string;
    resourceId?: string;
    /** Short headline for the feed */
    title: string;
    /** Optional extra context */
    body?: string;
    meta?: Record<string, string>;
    createdAt: Date;
}

export interface CreateActivityInput {
    type: ActivityType;
    actorUserId: string;
    audienceUserIds: string[];
    projectId?: string;
    itemId?: string;
    resourceId?: string;
    title: string;
    body?: string;
    meta?: Record<string, string>;
}
