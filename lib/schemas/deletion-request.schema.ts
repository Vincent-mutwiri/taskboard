import { z } from 'zod';

export const CreateDeletionRequestSchema = z.object({
    projectId: z.string().min(1, 'Project ID is required'),
    deletionMode: z.enum(['permanent', 'archive', 'move_to_parent'], {
        message: 'Deletion mode must be permanent, archive, or move_to_parent',
    }),
    reason: z.string().min(10, 'Please provide a reason (at least 10 characters)').max(1000, 'Reason must be less than 1000 characters'),
    taskReassignmentPlan: z.object({
        mode: z.enum(['reassign', 'archive_all']),
        mappings: z.array(z.object({
            itemId: z.string(),
            targetProjectId: z.string(),
        })).optional(),
    }).optional(),
});

export const DenyDeletionRequestSchema = z.object({
    reason: z.string().min(10, 'Please provide a meaningful denial reason (at least 10 characters)').max(1000, 'Reason must be less than 1000 characters'),
});

export type CreateDeletionRequestSchemaType = z.infer<typeof CreateDeletionRequestSchema>;
export type DenyDeletionRequestSchemaType = z.infer<typeof DenyDeletionRequestSchema>;
