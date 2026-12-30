import { z } from 'zod';

/**
 * Schema for creating a new project
 */
export const CreateProjectSchema = z.object({
    name: z.string()
        .min(1, 'Project name is required')
        .max(100, 'Project name must be less than 100 characters'),
    description: z.string()
        .min(1, 'Project description is required')
        .max(1000, 'Project description must be less than 1000 characters'),
    tags: z.array(z.string()).optional().default([]),
    imageUrl: z.string().url().optional(),
    parentProjectId: z.string().optional(),
});

/**
 * Schema for updating an existing project
 */
export const UpdateProjectSchema = z.object({
    name: z.string()
        .min(1, 'Project name is required')
        .max(100, 'Project name must be less than 100 characters')
        .optional(),
    description: z.string()
        .min(1, 'Project description is required')
        .max(1000, 'Project description must be less than 1000 characters')
        .optional(),
    tags: z.array(z.string()).optional(),
    imageUrl: z.string().url().optional(),
    parentProjectId: z.string().nullable().optional(),
});

export type CreateProjectInput = z.infer<typeof CreateProjectSchema>;
export type UpdateProjectInput = z.infer<typeof UpdateProjectSchema>;
