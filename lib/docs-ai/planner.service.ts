import { Type, createUserContent, type Schema } from '@google/genai';
import { DOC_LIMITS, PlannerRawOutputSchema, type PlannerRawOp, type PlannerRawOutput } from '@/lib/schemas/doc-ai.schema';
import type { DocOp, DuplicateChoice, DuplicateMatch, NodeRef } from '@/lib/types/doc-ai.types';
import { DocService } from '@/lib/services/doc.service';
import { thinkingConfigFor } from '@/lib/services/gemini-assistant.service';
import { docsModel, getDocsGemini } from './gemini';
import { buildOutlineText, type TreeIndex } from './tree-context';
import type { DuplicateCandidate, ScanPair } from './duplicates';
import { snippetOf } from './duplicates';
import { splitMarkdown } from './split';
import { AppError } from '@/lib/utils/errors';

// ---------------------------------------------------------------------------
// Inputs / outputs
// ---------------------------------------------------------------------------

export interface PlanFile {
    fileIndex: number;
    fileName: string;
    title: string;
    markdown: string;
    mediaUrl?: string;
    duplicates: DuplicateCandidate[];
}

export interface PlanResult {
    summary: string;
    ops: DocOp[];
    duplicates: DuplicateMatch[];
    warnings: string[];
    /** fileIndex → whether it was split into child pages */
    splitFiles: Set<number>;
}

// ---------------------------------------------------------------------------
// Gemini response schema (flat op shape — unions are unreliable in responseSchema)
// ---------------------------------------------------------------------------

const OP_KINDS = ['create_section', 'create_page', 'update_page', 'move_node', 'rename_node', 'reorder_children', 'delete_node'];

const RESPONSE_SCHEMA: Schema = {
    type: Type.OBJECT,
    properties: {
        summary: { type: Type.STRING, description: 'One plain sentence telling the user what this proposal does.' },
        ops: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    op: { type: Type.STRING, enum: OP_KINDS },
                    ref: { type: Type.STRING, description: 'Temp ref for a NEW node (create_section/create_page), e.g. "n1".' },
                    nodeId: { type: Type.STRING, description: 'Existing node id from the outline (update/move/rename/delete).' },
                    title: { type: Type.STRING },
                    summary: { type: Type.STRING },
                    content: { type: Type.STRING, description: 'Markdown. Omit for pages created from an uploaded file.' },
                    mode: { type: Type.STRING, enum: ['replace', 'append'] },
                    tags: { type: Type.ARRAY, items: { type: Type.STRING } },
                    nodeType: { type: Type.STRING, enum: ['page', 'api', 'component'] },
                    parentId: { type: Type.STRING, description: 'Existing parent id from the outline.' },
                    parentRef: { type: Type.STRING, description: 'Temp ref of a parent created earlier in this list.' },
                    parentIsRoot: { type: Type.BOOLEAN, description: 'true to place at the top level.' },
                    order: { type: Type.INTEGER },
                    orderedIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                    fileIndex: { type: Type.INTEGER, description: 'Which uploaded file this page/update is built from.' },
                    reason: { type: Type.STRING, description: 'Short reason shown to the user.' },
                    confidence: { type: Type.NUMBER, description: '0..1' },
                },
                required: ['op', 'reason'],
            },
        },
        duplicates: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    dupId: { type: Type.STRING },
                    label: { type: Type.STRING, enum: ['duplicate', 'overlapping', 'related'] },
                    recommendation: { type: Type.STRING, enum: ['keep_both', 'replace_existing', 'delete_existing', 'discard_upload'] },
                    rationale: { type: Type.STRING },
                },
                required: ['dupId', 'label', 'recommendation'],
            },
        },
        warnings: { type: Type.ARRAY, items: { type: Type.STRING } },
    },
    required: ['summary', 'ops'],
};

const LIBRARIAN_RULES = [
    'You are the librarian for a software team\'s internal Docs hub. You never write to the database — you return a list of operations that the user will review and approve.',
    '',
    'THE TREE',
    '- The outline lists every node as: id | path | title [kind] (n children) | summary. "hint:" lines describe what a top-level section is for.',
    '- Sections group pages. Pages can also have child pages. Keep the tree at most 4 levels deep.',
    '- Only use ids that appear in the outline. Never invent ids.',
    '- A NEW node gets a temp ref ("n1", "n2", …). A later op can use it via parentRef. A ref must be created earlier in the list than it is used.',
    '',
    'PLACEMENT',
    '- Prefer the most specific existing section/parent whose purpose matches the topic. Read titles, summaries and hints, not just keywords.',
    '- Create a new section ONLY if nothing existing is a reasonable fit. New section titles: 1–3 words, Title Case, consistent with sibling naming. Give it a one-sentence summary.',
    '- If several uploads share a topic that has no home, create one section for all of them rather than one per file.',
    '- If the user says where something should go, follow that exactly (create the missing levels if needed).',
    '',
    'WRITING FIELDS',
    '- title: clean, descriptive, ≤ 80 characters, no file extensions, no "final_v2" noise. Use the document\'s own heading when it is good.',
    `- summary: one sentence, ≤ ${DOC_LIMITS.summary - 40} characters, says what the reader will find.`,
    '- tags: 2–5 short lowercase tags.',
    '- nodeType: "api" for endpoint/API references, "component" for UI component docs, otherwise "page".',
    '- reason: ≤ 20 words, why this op / why this location. confidence: 0..1, honest.',
    '',
    'SAFETY',
    '- delete_node only when the user explicitly asks for removal, or when resolving duplicates the user asked you to clean up. Always give a reason.',
    '- A node with children can only be deleted if this list first moves or deletes those children.',
    '- reorder_children.orderedIds must list the existing child ids of that parent in the new order.',
    '- If the request is ambiguous or impossible, return no ops and put a clarifying question in warnings.',
    '- summary (top level) is one plain sentence for the user, e.g. "File \'Release checklist\' under Operations > Deployment."',
].join('\n');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function clamp(s: string | undefined, max: number): string | undefined {
    if (s === undefined) return undefined;
    const t = s.trim();
    if (!t) return undefined;
    return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

function headingsOutline(md: string, max = 40): string {
    return [...md.matchAll(/^(#{1,4})\s+(.+)$/gm)]
        .slice(0, max)
        .map(m => `${'  '.repeat(m[1].length - 1)}- ${m[2].trim()}`)
        .join('\n');
}

function excerpt(md: string, max: number): string {
    return md.length > max ? `${md.slice(0, max)}\n…[${md.length - max} more characters]` : md;
}

/** Uncapped, flash spends 4k+ thinking tokens (~20s) on a tidy-up without better plans. */
const PLANNER_THINKING_BUDGET = 1024;
/** A normal plan is a few thousand tokens; the cap stops a looping response running for minutes. */
const PLANNER_MAX_OUTPUT_TOKENS = 16_384;
const PLANNER_TIMEOUT_MS = 90_000;

async function callPlanner(prompt: string): Promise<PlannerRawOutput> {
    const ai = getDocsGemini();
    const model = docsModel();
    let response: Awaited<ReturnType<typeof ai.models.generateContent>>;
    try {
        response = await ai.models.generateContent({
            model,
            contents: [createUserContent(prompt)],
            config: {
                systemInstruction: LIBRARIAN_RULES,
                responseMimeType: 'application/json',
                responseSchema: RESPONSE_SCHEMA,
                temperature: 0.2,
                maxOutputTokens: PLANNER_MAX_OUTPUT_TOKENS,
                abortSignal: AbortSignal.timeout(PLANNER_TIMEOUT_MS),
                ...thinkingConfigFor(model, PLANNER_THINKING_BUDGET),
            },
        });
    } catch (e) {
        if (e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')) {
            throw new AppError('The AI took too long to plan this — try again, or ask about one section at a time', 504, 'PLANNER_TIMEOUT');
        }
        throw e;
    }
    const text = response.text?.trim();
    if (!text) throw new AppError('The AI returned an empty plan — try again', 502, 'PLANNER_EMPTY');
    let json: unknown;
    try {
        json = JSON.parse(text);
    } catch {
        if (response.candidates?.[0]?.finishReason === 'MAX_TOKENS') {
            throw new AppError('The AI\'s plan ran too long — try again, or ask about one section at a time', 502, 'PLANNER_TOO_LONG');
        }
        throw new AppError('The AI returned an unreadable plan — try again', 502, 'PLANNER_BAD_JSON');
    }
    const parsed = PlannerRawOutputSchema.safeParse(json);
    if (!parsed.success) throw new AppError('The AI returned an invalid plan — try again', 502, 'PLANNER_BAD_SHAPE');
    return parsed.data;
}

function toParent(raw: PlannerRawOp): NodeRef | null {
    if (raw.parentRef) return { ref: raw.parentRef };
    if (raw.parentId) return { id: raw.parentId };
    if (raw.parentIsRoot) return { root: true };
    return null;
}

function sourceFooter(file: PlanFile): string {
    return file.mediaUrl ? `\n\n---\n\n_Source file: [${file.fileName}](${file.mediaUrl})_` : '';
}

/**
 * Turn the model's flat ops into typed DocOps. Fills page content from the
 * uploaded files (the model never echoes document bodies) and expands
 * oversized files into a parent page + child pages.
 */
class OpNormalizer {
    readonly ops: DocOp[] = [];
    readonly usedFiles = new Set<number>();
    readonly splitFiles = new Set<number>();
    private usedRefs = new Set<string>();
    private n = 0;

    constructor(private files: PlanFile[], private warnings: string[]) {}

    add(raw: PlannerRawOp[]): void {
        normalizeInto(this, raw, this.files, this.warnings);
    }

    nextOpId(): string {
        return `op${++this.n}`;
    }

    freshRef(wanted?: string): string {
        let r = (wanted || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 30) || `n${this.usedRefs.size + 1}`;
        while (this.usedRefs.has(r)) r = `${r}x`;
        this.usedRefs.add(r);
        return r;
    }
}

function normalizeInto(state: OpNormalizer, raw: PlannerRawOp[], files: PlanFile[], warnings: string[]): void {
    const ops = state.ops;
    const splitFiles = state.splitFiles;
    const filesById = new Map(files.map(f => [f.fileIndex, f]));
    const nextOpId = () => state.nextOpId();
    const freshRef = (wanted?: string) => state.freshRef(wanted);
    const refRenames = new Map<string, string>();
    const fixParent = (p: NodeRef): NodeRef => ('ref' in p && refRenames.has(p.ref) ? { ref: refRenames.get(p.ref)! } : p);
    const markFile = (f?: PlanFile) => { if (f) state.usedFiles.add(f.fileIndex); };

    for (const r of raw) {
        const base = {
            enabled: r.op !== 'delete_node',
            reason: clamp(r.reason, 300),
            confidence: typeof r.confidence === 'number' ? Math.min(1, Math.max(0, r.confidence)) : undefined,
        };
        const title = clamp(r.title, DOC_LIMITS.title);
        const summary = clamp(r.summary, DOC_LIMITS.summary);
        const parent = toParent(r);

        switch (r.op) {
            case 'create_section': {
                if (!title) { warnings.push('Skipped a new section with no title'); break; }
                const ref = freshRef(r.ref);
                if (r.ref && r.ref !== ref) refRenames.set(r.ref, ref);
                ops.push({ ...base, opId: nextOpId(), op: 'create_section', ref, title, parent: fixParent(parent ?? { root: true }), ...(summary ? { summary } : {}) });
                break;
            }
            case 'create_page': {
                const file = typeof r.fileIndex === 'number' ? filesById.get(r.fileIndex) : undefined;
                const pageTitle = title ?? file?.title;
                if (!pageTitle) { warnings.push('Skipped a new page with no title'); break; }
                if (!parent) { warnings.push(`Skipped "${pageTitle}": the AI didn't say where it goes`); break; }
                const ref = freshRef(r.ref);
                if (r.ref && r.ref !== ref) refRenames.set(r.ref, ref);
                const tags = r.tags?.map(t => t.trim().toLowerCase()).filter(Boolean).slice(0, 8);
                const common = {
                    ...(summary ? { summary } : {}),
                    ...(tags?.length ? { tags } : {}),
                    ...(r.nodeType ? { nodeType: r.nodeType } : {}),
                };

                if (file) {
                    markFile(file);
                    const split = splitMarkdown(file.markdown, pageTitle);
                    if (!split) {
                        ops.push({
                            ...base, opId: nextOpId(), op: 'create_page', ref, title: pageTitle, parent: fixParent(parent),
                            content: file.markdown + sourceFooter(file), sourceFile: { fileIndex: file.fileIndex }, ...common,
                        });
                    } else {
                        splitFiles.add(file.fileIndex);
                        ops.push({
                            ...base, opId: nextOpId(), op: 'create_page', ref, title: pageTitle, parent: fixParent(parent),
                            content: split.intro + sourceFooter(file), sourceFile: { fileIndex: file.fileIndex }, ...common,
                        });
                        split.parts.forEach((part, i) => {
                            ops.push({
                                opId: nextOpId(),
                                enabled: true,
                                op: 'create_page',
                                ref: freshRef(`${ref}p${i + 1}`),
                                title: clamp(part.title, DOC_LIMITS.title) ?? `${pageTitle} (part ${i + 1})`,
                                parent: { ref },
                                content: part.content,
                                sourceFile: { fileIndex: file.fileIndex },
                                reason: `Part ${i + 1} of ${split.parts.length} — "${pageTitle}" is longer than one page allows`,
                                confidence: base.confidence,
                            });
                        });
                        warnings.push(`"${pageTitle}" is long, so it will be split into ${split.parts.length} child pages`);
                    }
                } else {
                    const content = r.content?.trim() ?? '';
                    if (content.length > DOC_LIMITS.content) {
                        warnings.push(`Skipped "${pageTitle}": generated content is too long`);
                        break;
                    }
                    ops.push({ ...base, opId: nextOpId(), op: 'create_page', ref, title: pageTitle, parent: fixParent(parent), content, ...common });
                }
                break;
            }
            case 'update_page': {
                if (!r.nodeId) { warnings.push('Skipped an update with no target page'); break; }
                const file = typeof r.fileIndex === 'number' ? filesById.get(r.fileIndex) : undefined;
                let content = file ? file.markdown + sourceFooter(file) : r.content;
                if (content !== undefined && content.length > DOC_LIMITS.content) {
                    content = content.slice(0, DOC_LIMITS.content);
                    warnings.push('An update was trimmed to the page size limit');
                }
                if (!title && summary === undefined && content === undefined) break;
                markFile(file);
                ops.push({
                    ...base, opId: nextOpId(), op: 'update_page', nodeId: r.nodeId,
                    ...(title ? { title } : {}),
                    ...(summary !== undefined ? { summary } : {}),
                    ...(content !== undefined ? { content } : {}),
                    mode: r.mode ?? (file ? 'append' : 'replace'),
                });
                break;
            }
            case 'move_node': {
                if (!r.nodeId || !parent) { warnings.push('Skipped a move with no target or destination'); break; }
                ops.push({
                    ...base, opId: nextOpId(), op: 'move_node', nodeId: r.nodeId, parent: fixParent(parent),
                    ...(typeof r.order === 'number' && r.order >= 0 ? { order: Math.floor(r.order) } : {}),
                });
                break;
            }
            case 'rename_node': {
                if (!r.nodeId || !title) { warnings.push('Skipped a rename with no target or title'); break; }
                ops.push({ ...base, opId: nextOpId(), op: 'rename_node', nodeId: r.nodeId, title });
                break;
            }
            case 'reorder_children': {
                if (!r.orderedIds?.length) break;
                // The model often names the parent in nodeId (or "ROOT") instead of parentId.
                const target: NodeRef = parent ?? (r.nodeId && r.nodeId.toUpperCase() !== 'ROOT' ? { id: r.nodeId } : { root: true });
                ops.push({ ...base, opId: nextOpId(), op: 'reorder_children', parent: fixParent(target), orderedIds: r.orderedIds });
                break;
            }
            case 'delete_node': {
                if (!r.nodeId) break;
                ops.push({ ...base, opId: nextOpId(), op: 'delete_node', nodeId: r.nodeId, reason: clamp(r.reason, 300) ?? 'Requested removal' });
                break;
            }
        }
    }
}

function fallbackRecommendation(c: { exact: boolean; similarity: number; containment: number }): DuplicateChoice {
    if (c.exact) return 'discard_upload';
    if (c.similarity >= 0.8) return 'replace_existing';
    return 'keep_both';
}

function fallbackLabel(c: { exact: boolean; similarity: number; containment: number }): DuplicateMatch['label'] {
    if (c.exact || c.similarity >= 0.8) return 'duplicate';
    if (c.similarity >= 0.3 || c.containment >= 0.5) return 'overlapping';
    return 'related';
}

// ---------------------------------------------------------------------------
// Entry points
// ---------------------------------------------------------------------------

export type PlannerModel = (prompt: string) => Promise<PlannerRawOutput>;

export class DocPlannerService {
    constructor(
        private docService = new DocService(),
        private callModel: PlannerModel = callPlanner,
    ) {}

    /** Upload-and-file: decide where each file goes and how to treat duplicates. */
    async planIntake(params: { files: PlanFile[]; userNote?: string; index: TreeIndex }): Promise<PlanResult> {
        const { files, userNote, index } = params;
        const focusIds = files.flatMap(f => f.duplicates.map(d => d.nodeId));
        for (const f of files) {
            try {
                const hits = await this.docService.searchDocs(`${f.title} ${headingsOutline(f.markdown, 6).replace(/[-#]/g, ' ')}`);
                focusIds.push(...hits.slice(0, 8).map(h => h._id));
            } catch { /* text index missing — outline still works */ }
        }

        const dupIds: Array<{ dupId: string; fileIndex: number; cand: DuplicateCandidate }> = [];
        const fileBlocks = files.map(f => {
            const dupLines = f.duplicates.map((c, i) => {
                const dupId = `d${f.fileIndex}-${i + 1}`;
                dupIds.push({ dupId, fileIndex: f.fileIndex, cand: c });
                return `  - dupId ${dupId}: existing ${c.nodeId} "${c.path}" — ${c.exact ? 'EXACT copy' : `similarity ${Math.round(c.similarity * 100)}%, ${Math.round(c.containment * 100)}% of the smaller doc overlaps`}${c.sameTitle ? ', same title' : ''}\n    existing starts: ${c.snippet}`;
            });
            return [
                `FILE fileIndex=${f.fileIndex} name="${f.fileName}" suggestedTitle="${f.title}" length=${f.markdown.length} chars`,
                'Headings:',
                headingsOutline(f.markdown) || '(none)',
                'Beginning of the document:',
                excerpt(f.markdown, 6000),
                dupLines.length ? `Possible duplicates already in Docs:\n${dupLines.join('\n')}` : 'Possible duplicates: none found',
            ].join('\n');
        });

        const prompt = [
            'TASK: File each uploaded document into the Docs tree.',
            '- For every file, return exactly one create_page with its fileIndex (do NOT include content — the server fills it). Create sections first if needed.',
            '- If a file is clearly a newer version of one existing page, still create the page, and recommend "replace_existing" for that duplicate.',
            '- For every listed dupId, return a duplicates entry with label and recommendation:',
            '  duplicate = same document (exact or near-identical) → usually "discard_upload" when identical, "replace_existing" when the upload is newer/more complete;',
            '  overlapping = substantial shared content but each has unique material → usually "keep_both";',
            '  related = same topic, different content → "keep_both".',
            '  Use "delete_existing" only when the existing doc is clearly obsolete and the upload should live in a different place.',
            userNote ? `\nUSER NOTE (follow it): ${userNote}` : '',
            '',
            'DOCS OUTLINE:',
            buildOutlineText(index, { focusIds }),
            '',
            'UPLOADED FILES:',
            fileBlocks.join('\n\n'),
        ].join('\n');

        const raw = await this.callModel(prompt);
        const warnings = [...raw.warnings];
        const normalizer = new OpNormalizer(files, warnings);
        normalizer.add(raw.ops);

        // Files the model forgot get a low-confidence top-level page so nothing is lost silently.
        for (const f of files) {
            if (normalizer.usedFiles.has(f.fileIndex)) continue;
            const exact = f.duplicates.find(d => d.exact && index.nodes.has(d.nodeId));
            if (exact) {
                const parentId = index.nodes.get(exact.nodeId)!.parentId;
                normalizer.add([{
                    op: 'create_page', fileIndex: f.fileIndex, title: f.title,
                    ...(parentId ? { parentId } : { parentIsRoot: true }),
                    reason: `Exact copy of "${exact.title}" — placed next to it in case you keep both`, confidence: 0.3,
                }]);
                continue;
            }
            warnings.push(`The AI couldn't place "${f.fileName}" confidently — it's set to the top level; use Change location to move it`);
            normalizer.add([{ op: 'create_page', fileIndex: f.fileIndex, title: f.title, parentIsRoot: true, reason: 'No confident placement found', confidence: 0.2 }]);
        }
        const ops = normalizer.ops;
        const splitFiles = normalizer.splitFiles;

        const rawDup = new Map(raw.duplicates.map(d => [d.dupId, d]));
        const duplicates: DuplicateMatch[] = [];
        for (const { dupId, fileIndex, cand } of dupIds) {
            // The first page built from a file is its main page (split parts come after it).
            const pageOp = ops.find(o => o.op === 'create_page' && o.sourceFile?.fileIndex === fileIndex);
            const file = files.find(f => f.fileIndex === fileIndex)!;
            if (!pageOp || pageOp.op !== 'create_page') continue;
            const ai = rawDup.get(dupId);
            const existing = index.nodes.get(cand.nodeId);
            duplicates.push({
                dupId,
                incoming: { ref: pageOp.ref, title: pageOp.title, path: file.fileName, snippet: snippetOf(file.markdown) },
                existing: { nodeId: cand.nodeId, title: cand.title, path: existing?.path ?? cand.path, snippet: cand.snippet },
                similarity: cand.similarity,
                exact: cand.exact,
                label: ai?.label ?? fallbackLabel(cand),
                recommendation: ai?.recommendation ?? fallbackRecommendation(cand),
                ...(ai?.rationale ? { rationale: clamp(ai.rationale, 300) } : {}),
            });
        }

        return {
            summary: clamp(raw.summary, 300) ?? `File ${files.length} document${files.length === 1 ? '' : 's'} into Docs`,
            ops,
            duplicates,
            warnings,
            splitFiles,
        };
    }

    /**
     * Free-form request: reorganise, dedupe, create/update/move/rename/delete.
     * `scanPairs` is passed when the user asked to find duplicates.
     */
    async planInstruction(params: { instruction: string; index: TreeIndex; scanPairs?: ScanPair[] }): Promise<PlanResult> {
        const { instruction, index, scanPairs } = params;
        let hits: Awaited<ReturnType<DocService['searchDocs']>> = [];
        try {
            hits = (await this.docService.searchDocs(instruction)).slice(0, 6);
        } catch { /* ignore */ }
        const focusIds = [...hits.map(h => h._id), ...(scanPairs ?? []).flatMap(p => [p.a.nodeId, p.b.nodeId])];

        const relevant = hits.slice(0, 4).map(h =>
            `PAGE ${h._id} "${index.nodes.get(h._id)?.path ?? h.title}"\n${excerpt(h.content ?? '', 2500)}`,
        );

        const dupIds: Array<{ dupId: string; pair: ScanPair }> = [];
        const pairLines = (scanPairs ?? []).map((p, i) => {
            const dupId = `s${i + 1}`;
            dupIds.push({ dupId, pair: p });
            return `- dupId ${dupId}: A=${p.a.nodeId} "${p.a.path}" vs B=${p.b.nodeId} "${p.b.path}" — ${p.exact ? 'EXACT copy' : `similarity ${Math.round(p.similarity * 100)}%, overlap ${Math.round(p.containment * 100)}%`}\n  A starts: ${p.a.snippet}\n  B starts: ${p.b.snippet}`;
        });

        const prompt = [
            'TASK: Carry out the user\'s request on the Docs tree by returning operations.',
            '- Reorganising: prefer move_node / rename_node / reorder_children and new sections; keep URLs stable by not renaming without reason.',
            '- Keep the plan focused: at most 25 ops, most valuable first. Leave pages that are already in a sensible place alone.',
            '- Creating content the user dictates: create_page with full markdown content.',
            '- Editing: update_page with mode "replace" (full new content) or "append" (content to add at the end).',
            dupIds.length
                ? '- DUPLICATES: for every dupId return a duplicates entry. Choices: "keep_both", "delete_existing" (delete B, keep A), "discard_upload" (delete A, keep B). Do NOT also add delete_node ops for these pairs — the user picks on the card.'
                : '',
            '',
            `USER REQUEST: ${instruction}`,
            '',
            'DOCS OUTLINE:',
            buildOutlineText(index, { focusIds }),
            relevant.length ? `\nMOST RELEVANT PAGES (content excerpts):\n${relevant.join('\n\n')}` : '',
            pairLines.length ? `\nDUPLICATE PAIRS FOUND BY SCAN:\n${pairLines.join('\n')}` : '',
        ].join('\n');

        const raw = await this.callModel(prompt);
        const warnings = [...raw.warnings];
        const normalizer = new OpNormalizer([], warnings);
        normalizer.add(raw.ops);
        const ops = normalizer.ops;
        const splitFiles = normalizer.splitFiles;

        const rawDup = new Map(raw.duplicates.map(d => [d.dupId, d]));
        const duplicates: DuplicateMatch[] = dupIds.map(({ dupId, pair }) => {
            const ai = rawDup.get(dupId);
            const rec = ai?.recommendation === 'replace_existing' ? 'delete_existing' : ai?.recommendation;
            return {
                dupId,
                incoming: { nodeId: pair.a.nodeId, title: pair.a.title, path: pair.a.path, snippet: pair.a.snippet },
                existing: { nodeId: pair.b.nodeId, title: pair.b.title, path: pair.b.path, snippet: pair.b.snippet },
                similarity: pair.similarity,
                exact: pair.exact,
                label: ai?.label ?? fallbackLabel(pair),
                recommendation: rec ?? (pair.exact ? 'discard_upload' : 'keep_both'),
                ...(ai?.rationale ? { rationale: clamp(ai.rationale, 300) } : {}),
            };
        });

        // Deletes the model added for scanned pairs would bypass the duplicate choice — drop them.
        const pairNodeIds = new Set(dupIds.flatMap(d => [d.pair.a.nodeId, d.pair.b.nodeId]));
        const filtered = ops.filter(o => !(o.op === 'delete_node' && pairNodeIds.has(o.nodeId)));

        return {
            summary: clamp(raw.summary, 300) ?? 'Proposed changes to Docs',
            ops: filtered,
            duplicates,
            warnings,
            splitFiles,
        };
    }
}
