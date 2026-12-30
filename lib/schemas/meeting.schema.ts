import { z } from 'zod';

export const MEETING_NOTES_MAX_LENGTH = 50000;

export const ActionItemSchema = z.object({
    _id: z.string().optional(),
    description: z.string().min(1, 'Action item description is required'),
    assigneeId: z.string().optional(),
    completed: z.boolean().default(false),
    dueDate: z.string().or(z.date()).optional(),
});

export const CreateMeetingSchema = z.object({
    title: z.string().min(1, 'Meeting title is required').max(200),
    description: z.string().min(1, 'Meeting description is required').max(2000),
    scheduledAt: z.string().or(z.date()),
    timeZone: z.string().min(1).max(100).optional(),
    duration: z.number().min(15).max(480),
    location: z.string().max(200).optional(),
    meetingLink: z.string().url().optional().or(z.literal('')),
    projectId: z.string().optional(),
    attendeeIds: z.array(z.string()).default([]),
    externalAttendeeEmails: z.array(z.string().email()).default([]),
    sendEmailInvites: z.boolean().default(false),
});

export const UpdateMeetingSchema = z.object({
    title: z.string().min(1).max(200).optional(),
    description: z.string().min(1).max(2000).optional(),
    scheduledAt: z.string().or(z.date()).optional(),
    timeZone: z.string().min(1).max(100).optional(),
    duration: z.number().min(15).max(480).optional(),
    location: z.string().max(200).optional(),
    meetingLink: z.string().url().optional().or(z.literal('')),
    projectId: z.string().optional(),
    attendeeIds: z.array(z.string()).optional(),
    externalAttendeeEmails: z.array(z.string().email()).optional(),
    sendEmailInvites: z.boolean().optional(),
    status: z.enum(['scheduled', 'completed', 'cancelled']).optional(),
    notes: z.string().max(MEETING_NOTES_MAX_LENGTH).optional(),
    actionItems: z.array(ActionItemSchema).optional(),
});
