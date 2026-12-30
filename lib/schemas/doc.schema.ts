import { z } from 'zod';

export const DocSlugSchema = z.string().trim().min(1).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'Slug must use lowercase letters, numbers, and hyphens only',
});

export const CreateDocNodeSchema = z.object({
    title: z.string().trim().min(1, 'Title is required').max(140),
    parentId: z.string().nullable(),
    projectId: z.string().optional(),
    nodeType: z.enum(['section', 'page', 'api', 'component', 'image', 'video', 'file']).optional(),
    status: z.enum(['stable', 'beta', 'deprecated']).optional(),
    draft: z.boolean().optional(),
    productArea: z.string().trim().max(100).optional(),
    tags: z.array(z.string()).optional(),
    summary: z.string().trim().max(240).optional(),
    content: z.string().trim().max(50000).optional(),
    // Media fields
    mediaUrl: z.string().optional(),
    mediaType: z.string().optional(),
    fileName: z.string().optional(),
    fileSize: z.number().int().min(0).optional(),
    order: z.number().int().min(0).optional(),
});

export const UpdateDocNodeSchema = z.object({
    title: z.string().trim().min(1).max(140).optional(),
    nodeType: z.enum(['section', 'page', 'api', 'component', 'image', 'video', 'file']).optional(),
    status: z.enum(['stable', 'beta', 'deprecated']).optional(),
    draft: z.boolean().optional(),
    productArea: z.string().trim().max(100).optional(),
    tags: z.array(z.string()).optional(),
    summary: z.string().trim().max(240).optional(),
    content: z.string().trim().max(50000).optional(),
    // Media fields
    mediaUrl: z.string().optional(),
    mediaType: z.string().optional(),
    fileName: z.string().optional(),
    fileSize: z.number().int().min(0).optional(),
    order: z.number().int().min(0).optional(),
    parentId: z.string().nullable().optional(),
});

export type CreateDocNodeInput = z.infer<typeof CreateDocNodeSchema>;
export type UpdateDocNodeInput = z.infer<typeof UpdateDocNodeSchema>;

// ---------------------------------------------------------------------------
// Legacy exports — kept so existing imports don't break during transition
// ---------------------------------------------------------------------------

/** @deprecated */
export const DocCategorySlugSchema = DocSlugSchema;
/** @deprecated */
export const CreateDocPageSchema = CreateDocNodeSchema.extend({ category: z.string().optional() });
/** @deprecated */
export const UpdateDocPageSchema = UpdateDocNodeSchema.extend({ category: z.string().optional() });
/** @deprecated */
export const CreateDocCategorySchema = z.object({ name: z.string().trim().min(1).max(80) });
