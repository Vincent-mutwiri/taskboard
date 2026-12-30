export interface Meeting {
    _id: string;
    title: string;
    description: string;
    scheduledAt: Date;
    timeZone?: string;
    duration: number; // in minutes
    location?: string;
    meetingLink?: string;
    googleEventId?: string;
    googleCalendarId?: string;
    syncStatus?: 'synced' | 'failed';
    syncError?: string;
    projectId?: string;
    organizerId: string;
    attendeeIds: string[];
    externalAttendeeEmails?: string[];
    status: 'scheduled' | 'completed' | 'cancelled';
    notes?: string;
    actionItems: ActionItem[];
    createdAt: Date;
    updatedAt: Date;
}

export interface ActionItem {
    _id: string;
    description: string;
    assigneeId?: string;
    completed: boolean;
    dueDate?: Date;
}

/** Payload for PATCH; mirrors API/schema (new items may omit `_id`). */
export interface UpdateActionItemInput {
    _id?: string;
    description: string;
    assigneeId?: string;
    completed: boolean;
    dueDate?: Date | string;
}

export interface CreateMeetingInput {
    title: string;
    description: string;
    scheduledAt: Date | string;
    timeZone?: string;
    duration: number;
    location?: string;
    meetingLink?: string;
    googleEventId?: string;
    googleCalendarId?: string;
    syncStatus?: 'synced' | 'failed';
    syncError?: string;
    projectId?: string;
    attendeeIds: string[];
    externalAttendeeEmails?: string[];
}

export interface UpdateMeetingInput {
    title?: string;
    description?: string;
    scheduledAt?: Date | string;
    timeZone?: string;
    duration?: number;
    location?: string;
    meetingLink?: string;
    googleEventId?: string;
    googleCalendarId?: string;
    syncStatus?: 'synced' | 'failed';
    syncError?: string;
    projectId?: string;
    attendeeIds?: string[];
    externalAttendeeEmails?: string[];
    status?: 'scheduled' | 'completed' | 'cancelled';
    notes?: string;
    actionItems?: UpdateActionItemInput[];
}
