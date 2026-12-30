import { z } from 'zod';

// Enum schemas
export const ItemTypeSchema = z.enum(['task', 'bug']);
export const ItemStatusSchema = z.enum(['backlog', 'todo', 'in_progress', 'blocked', 'done']);
export const ItemPrioritySchema = z.enum(['low', 'medium', 'high', 'critical']);

// Create Item Schema
export const CreateItemSchema = z.object({
    title: z.string().min(1, 'Title is required').max(200, 'Title must be less than 200 characters'),
    description: z.string().min(1, 'Description is required'),
    type: ItemTypeSchema,
    status: ItemStatusSchema.optional().default('backlog'),
    priority: ItemPrioritySchema.optional().default('medium'),
    projectId: z.string().min(1, 'Project ID is required'),
    assigneeId: z.string().optional(),
    tags: z.array(z.string()).optional().default([]),
    dueDate: z.string().datetime().optional().or(z.date().optional()),
    roadmapId: z.string().optional(),
    roadmapTaskId: z.string().optional(),
});

// Update Item Schema
export const UpdateItemSchema = z.object({
    title: z.string().min(1, 'Title is required').max(200, 'Title must be less than 200 characters').optional(),
    description: z.string().min(1, 'Description is required').optional(),
    status: ItemStatusSchema.optional(),
    priority: ItemPrioritySchema.optional(),
    projectId: z.string().min(1, 'Project ID is required').optional(),
    assigneeId: z.string().optional().nullable(),
    tags: z.array(z.string()).optional(),
    dueDate: z.string().datetime().optional().or(z.date().optional()).nullable(),
    roadmapId: z.string().optional().nullable(),
    roadmapTaskId: z.string().optional().nullable(),
});

// Type exports
export type CreateItemSchemaType = z.infer<typeof CreateItemSchema>;
export type UpdateItemSchemaType = z.infer<typeof UpdateItemSchema>;
