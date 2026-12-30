import { z } from 'zod';

// ─── Enum schemas ──────────────────────────────────────────────────────────────

export const RoadmapStatusSchema = z.enum(['draft', 'active', 'completed', 'archived']);

// ─── Nested structure schemas ──────────────────────────────────────────────────

export const RoadmapTaskSchema = z.object({
    id: z.string().min(1),
    title: z.string().min(1, 'Task title is required').max(300),
    objective: z.string().min(1, 'Objective is required'),
    implementation: z.array(z.string()).min(1, 'At least one implementation step is required'),
    testRequirements: z.string().min(1, 'Test requirements are required'),
    demoDescription: z.string().min(1, 'Demo description is required'),
    estimatedHours: z.number().nonnegative().default(0),
    tags: z.array(z.string()).default([]),
    linkedTaskIds: z.array(z.string()).default([]),
    completed: z.boolean().default(false),
    order: z.number().int().nonnegative().default(0),
});

export const RoadmapMilestoneSchema = z.object({
    id: z.string().min(1),
    title: z.string().min(1, 'Milestone title is required').max(300),
    description: z.string().default(''),
    tasks: z.array(RoadmapTaskSchema).default([]),
    estimatedDuration: z.string().default(''),
    order: z.number().int().nonnegative().default(0),
});

export const RoadmapPhaseSchema = z.object({
    id: z.string().min(1),
    title: z.string().min(1, 'Phase title is required').max(300),
    description: z.string().default(''),
    milestones: z.array(RoadmapMilestoneSchema).default([]),
    estimatedDuration: z.string().default(''),
    order: z.number().int().nonnegative().default(0),
});

// ─── CRUD operation schemas ────────────────────────────────────────────────────

export const CreateRoadmapSchema = z.object({
    title: z.string().min(1, 'Title is required').max(300, 'Title must be under 300 characters'),
    description: z.string().default(''),
    featureDescription: z
        .string()
        .min(10, 'Feature description must be at least 10 characters')
        .max(10000, 'Feature description must be under 10 000 characters'),
    /** Optional phases — normally set by AI generation, not user input */
    phases: z.array(RoadmapPhaseSchema).default([]),
    collaboratorUserIds: z.array(z.string()).default([]),
    status: RoadmapStatusSchema.default('draft'),
    tags: z.array(z.string()).default([]),
});

export const UpdateRoadmapSchema = z.object({
    title: z.string().min(1).max(300).optional(),
    description: z.string().optional(),
    featureDescription: z.string().min(10).max(10000).optional(),
    phases: z.array(RoadmapPhaseSchema).optional(),
    collaboratorUserIds: z.array(z.string()).optional(),
    status: RoadmapStatusSchema.optional(),
    tags: z.array(z.string()).optional(),
}).strict();

// ─── Generation schemas ────────────────────────────────────────────────────────

export const GenerateRoadmapSchema = z.object({
    featureDescription: z
        .string()
        .min(10, 'Feature description must be at least 10 characters')
        .max(10000),
    title: z.string().max(300).optional(),
    additionalContext: z.string().max(5000).optional(),
});

export const RegenerateRoadmapSchema = z.object({
    feedback: z
        .string()
        .min(5, 'Feedback must be at least 5 characters')
        .max(5000, 'Feedback must be under 5 000 characters'),
});

// ─── Task conversion schema ────────────────────────────────────────────────────

export const ConvertTaskToItemSchema = z.object({
    /** The `id` field of the RoadmapTask to convert */
    roadmapTaskId: z.string().min(1, 'roadmapTaskId is required'),
    /** Needed to build the nested path to the task (phase → milestone → task) */
    phaseId: z.string().min(1, 'phaseId is required'),
    milestoneId: z.string().min(1, 'milestoneId is required'),
    /** Target project for the new work item */
    projectId: z.string().min(1, 'projectId is required'),
    /** User overrides — if absent, AI suggestions will be used */
    overrides: z
        .object({
            assigneeId: z.string().optional(),
            priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
            dueDate: z.string().datetime().optional(),
        })
        .optional(),
});

// ─── Task update schema ────────────────────────────────────────────────────────

/** Partial update for a single roadmap task (located by taskId in the URL). */
export const UpdateRoadmapTaskSchema = z
    .object({
        title: z.string().min(1, 'Task title is required').max(300).optional(),
        objective: z.string().min(1, 'Objective is required').optional(),
        implementation: z.array(z.string().min(1)).min(1, 'At least one implementation step is required').optional(),
        testRequirements: z.string().min(1, 'Test requirements are required').optional(),
        demoDescription: z.string().min(1, 'Demo description is required').optional(),
        estimatedHours: z.number().nonnegative().optional(),
        tags: z.array(z.string()).optional(),
        completed: z.boolean().optional(),
    })
    .strict();

// ─── Query schemas ─────────────────────────────────────────────────────────────

export const RoadmapQuerySchema = z.object({
    status: RoadmapStatusSchema.optional(),
    /** 'me' = created by current user; 'all' = any accessible roadmap */
    createdBy: z.enum(['me', 'all']).default('me'),
    q: z.string().max(200).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(50),
});

// ─── Type exports ──────────────────────────────────────────────────────────────

export type CreateRoadmapSchemaType = z.infer<typeof CreateRoadmapSchema>;
export type UpdateRoadmapSchemaType = z.infer<typeof UpdateRoadmapSchema>;
export type GenerateRoadmapSchemaType = z.infer<typeof GenerateRoadmapSchema>;
export type RegenerateRoadmapSchemaType = z.infer<typeof RegenerateRoadmapSchema>;
export type ConvertTaskToItemSchemaType = z.infer<typeof ConvertTaskToItemSchema>;
export type UpdateRoadmapTaskSchemaType = z.infer<typeof UpdateRoadmapTaskSchema>;
export type RoadmapQuerySchemaType = z.infer<typeof RoadmapQuerySchema>;
export type RoadmapTaskSchemaType = z.infer<typeof RoadmapTaskSchema>;
export type RoadmapPhaseSchemaType = z.infer<typeof RoadmapPhaseSchema>;
