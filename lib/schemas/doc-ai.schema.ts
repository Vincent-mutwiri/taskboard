import { z } from 'zod';

export const DOC_LIMITS = {
    title: 140,
    summary: 240,
    content: 50000,
} as const;

export const NodeRefSchema = z.union([
    z.object({ id: z.string().min(1) }).strict(),
    z.object({ ref: z.string().min(1).max(40) }).strict(),
    z.object({ root: z.literal(true) }).strict(),
]);

const OpBase = {
    opId: z.string().min(1).max(40),
    enabled: z.boolean(),
    reason: z.string().max(500).optional(),
    confidence: z.number().min(0).max(1).optional(),
};

const Title = z.string().trim().min(1).max(DOC_LIMITS.title);
const Summary = z.string().trim().max(DOC_LIMITS.summary);
const Content = z.string().max(DOC_LIMITS.content);

export const DocOpSchema = z.discriminatedUnion('op', [
    z.object({ ...OpBase, op: z.literal('create_section'), ref: z.string().min(1).max(40), title: Title, parent: NodeRefSchema, summary: Summary.optional() }),
    z.object({
        ...OpBase,
        op: z.literal('create_page'),
        ref: z.string().min(1).max(40),
        title: Title,
        parent: NodeRefSchema,
        content: Content,
        summary: Summary.optional(),
        tags: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
        nodeType: z.enum(['page', 'api', 'component']).optional(),
        sourceFile: z.object({ fileIndex: z.number().int().min(0) }).optional(),
    }),
    z.object({
        ...OpBase,
        op: z.literal('update_page'),
        nodeId: z.string().min(1),
        title: Title.optional(),
        summary: Summary.optional(),
        content: Content.optional(),
        mode: z.enum(['replace', 'append']).optional(),
    }),
    z.object({ ...OpBase, op: z.literal('move_node'), nodeId: z.string().min(1), parent: NodeRefSchema, order: z.number().int().min(0).optional() }),
    z.object({ ...OpBase, op: z.literal('rename_node'), nodeId: z.string().min(1), title: Title }),
    z.object({ ...OpBase, op: z.literal('reorder_children'), parent: NodeRefSchema, orderedIds: z.array(z.string().min(1)).min(1).max(500) }),
    z.object({ ...OpBase, op: z.literal('delete_node'), nodeId: z.string().min(1), reason: z.string().min(1).max(500) }),
]);

export const DuplicateChoiceSchema = z.enum(['keep_both', 'replace_existing', 'delete_existing', 'discard_upload']);

export const ProposalEditsSchema = z.object({
    toggles: z.array(z.object({ opId: z.string(), enabled: z.boolean() })).max(500).optional(),
    parents: z.array(z.object({ opId: z.string(), parent: NodeRefSchema })).max(500).optional(),
    titles: z.array(z.object({ opId: z.string(), title: Title })).max(500).optional(),
    duplicateChoices: z.array(z.object({ dupId: z.string(), choice: DuplicateChoiceSchema })).max(100).optional(),
});

export const PlanInstructionSchema = z.object({
    instruction: z.string().trim().min(1, 'Instruction is required').max(4000),
});

export const ApplyProposalSchema = z.object({
    /** Optional last-moment edits sent together with Approve */
    edits: ProposalEditsSchema.optional(),
});

// ---------------------------------------------------------------------------
// Planner (Gemini) raw output — flat, union-free shape that responseSchema
// supports reliably; normalised into DocOp by the planner.
// ---------------------------------------------------------------------------

export const PlannerRawOpSchema = z.object({
    op: z.enum(['create_section', 'create_page', 'update_page', 'move_node', 'rename_node', 'reorder_children', 'delete_node']),
    ref: z.string().optional(),
    nodeId: z.string().optional(),
    title: z.string().optional(),
    summary: z.string().optional(),
    content: z.string().optional(),
    mode: z.enum(['replace', 'append']).optional(),
    tags: z.array(z.string()).optional(),
    nodeType: z.enum(['page', 'api', 'component']).optional(),
    parentId: z.string().optional(),
    parentRef: z.string().optional(),
    parentIsRoot: z.boolean().optional(),
    order: z.number().optional(),
    orderedIds: z.array(z.string()).optional(),
    fileIndex: z.number().optional(),
    reason: z.string().optional(),
    confidence: z.number().optional(),
});

export const PlannerRawOutputSchema = z.object({
    summary: z.string().default(''),
    ops: z.array(PlannerRawOpSchema).default([]),
    duplicates: z
        .array(
            z.object({
                dupId: z.string(),
                label: z.enum(['duplicate', 'overlapping', 'related']),
                recommendation: DuplicateChoiceSchema,
                rationale: z.string().optional(),
            }),
        )
        .default([]),
    warnings: z.array(z.string()).default([]),
});

export type PlannerRawOp = z.infer<typeof PlannerRawOpSchema>;
export type PlannerRawOutput = z.infer<typeof PlannerRawOutputSchema>;
