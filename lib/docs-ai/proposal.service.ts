import { DocAiProposalRepository } from '@/lib/db/repositories/doc-ai-proposal.repository';
import { DocService } from '@/lib/services/doc.service';
import { broadcastToUsers } from '@/lib/realtime/hub';
import type { SessionData } from '@/lib/types/session.types';
import type {
    DocAiProgressEvent,
    DocOp,
    DocProposal,
    DocProposalSource,
    DocProposalView,
    DuplicateMatch,
    ProposalEdits,
    ProposalFile,
} from '@/lib/types/doc-ai.types';
import { AppError, AuthorizationError, NotFoundError } from '@/lib/utils/errors';
import { DocApplyService } from './apply.service';
import { MAX_INTAKE_FILES } from './constants';
import { findDuplicateCandidates, scanLibraryForDuplicates } from './duplicates';
import { computeEffectiveOps } from './effective-ops';
import { extractDocument, extractFromText, type ExtractedDoc, type ImageUploader, type IncomingFile } from './extract';
import { DocPlannerService, type PlanFile, type PlanResult } from './planner.service';
import { s3ImageUploader, storeOriginal } from './storage';
import { buildProposalView, loadTreeIndex, type TreeIndex } from './tree-context';
import { touchedVersionsFor, validateOps } from './validator';

export { MAX_INTAKE_FILES };

const DUPLICATE_SCAN_RE = /\b(duplicat\w*|de-?dup\w*|same (content|doc\w*|page\w*)|copies|redundan\w*)\b/i;

function progress(userId: string, key: string | undefined, step: DocAiProgressEvent['step'], message: string, fileName?: string) {
    if (!key) return;
    try {
        broadcastToUsers([userId], { type: 'docs-ai:progress', event: { proposalKey: key, step, message, fileName } satisfies DocAiProgressEvent });
    } catch {
        /* no websocket server — progress is cosmetic */
    }
}

export interface ProposalStorage {
    storeOriginal: typeof storeOriginal;
    imageUploader: (userId: string) => ImageUploader;
}

export class DocProposalService {
    constructor(
        private docs = new DocService(),
        private repo = new DocAiProposalRepository(),
        private planner = new DocPlannerService(),
        private applier = new DocApplyService(),
        private storage: ProposalStorage = { storeOriginal, imageUploader: s3ImageUploader },
    ) {}

    // -----------------------------------------------------------------------
    // Create
    // -----------------------------------------------------------------------

    async createFromUpload(params: {
        userId: string;
        files: IncomingFile[];
        pastedText?: { text: string; title?: string };
        note?: string;
        progressKey?: string;
    }): Promise<DocProposalView> {
        const { userId, note, progressKey } = params;
        if (params.files.length === 0 && !params.pastedText?.text.trim()) {
            throw new AppError('Attach at least one document', 400, 'NO_FILES');
        }
        if (params.files.length > MAX_INTAKE_FILES) {
            throw new AppError(`Upload at most ${MAX_INTAKE_FILES} files at a time`, 400, 'TOO_MANY_FILES');
        }

        const files: ProposalFile[] = [];
        const extracted: Array<{ fileIndex: number; doc: ExtractedDoc }> = [];
        const warnings: string[] = [];
        const uploadImage = this.storage.imageUploader(userId);

        // Extract sequentially: Gemini-backed extraction is rate-limited and progress reads better in order.
        for (const [i, file] of params.files.entries()) {
            progress(userId, progressKey, 'reading', `Reading ${file.name}…`, file.name);
            const [stored, result] = await Promise.all([
                this.storage.storeOriginal(file, userId),
                extractDocument(file, uploadImage).then(
                    doc => ({ doc, error: undefined as string | undefined }),
                    (e: unknown) => ({ doc: undefined, error: e instanceof Error ? e.message : 'Could not read file' }),
                ),
            ]);
            files.push({
                index: i,
                fileName: file.name,
                mediaType: file.type || 'application/octet-stream',
                fileSize: file.size,
                ...(stored.url ? { mediaUrl: stored.url } : {}),
                charCount: result.doc?.markdown.length ?? 0,
                extractedBy: result.doc?.extractedBy ?? 'text',
                ...(result.error ? { error: result.error } : {}),
            });
            if (result.doc) {
                extracted.push({ fileIndex: i, doc: result.doc });
                warnings.push(...result.doc.warnings);
            } else {
                warnings.push(result.error!);
            }
            if (stored.error && result.doc) warnings.push(`${file.name}: original file wasn't stored (${stored.error}) — the text will still be filed`);
        }

        if (params.pastedText?.text.trim()) {
            const doc = extractFromText(params.pastedText.text, params.pastedText.title);
            const index = files.length;
            files.push({ index, fileName: doc.fileName, mediaType: doc.mediaType, fileSize: doc.fileSize, charCount: doc.markdown.length, extractedBy: 'text' });
            extracted.push({ fileIndex: index, doc });
        }

        if (extracted.length === 0) {
            throw new AppError(warnings[0] ?? 'None of the files could be read', 422, 'EXTRACT_FAILED');
        }

        progress(userId, progressKey, 'checking_duplicates', 'Checking for duplicates…');
        const index = await loadTreeIndex(this.docs);
        const planFiles: PlanFile[] = [];
        for (const { fileIndex, doc } of extracted) {
            const duplicates = await findDuplicateCandidates({ title: doc.suggestedTitle, markdown: doc.markdown }, index, { docService: this.docs });
            planFiles.push({
                fileIndex,
                fileName: doc.fileName,
                title: doc.suggestedTitle,
                markdown: doc.markdown,
                mediaUrl: files[fileIndex].mediaUrl,
                duplicates,
            });
        }

        progress(userId, progressKey, 'planning', 'Choosing where each document belongs…');
        const plan = await this.planner.planIntake({ files: planFiles, userNote: note?.trim() || undefined, index });
        plan.splitFiles.forEach(i => { if (files[i]) files[i].split = true; });

        progress(userId, progressKey, 'validating', 'Checking the plan against the live tree…');
        const view = await this.save({ userId, source: 'upload', plan, files, warnings, index, userNote: note?.trim() || undefined });
        progress(userId, progressKey, 'done', 'Ready for review');
        return view;
    }

    async createFromInstruction(params: { userId: string; instruction: string; progressKey?: string }): Promise<DocProposalView> {
        const { userId, instruction, progressKey } = params;
        const index = await loadTreeIndex(this.docs);

        let scanPairs;
        if (DUPLICATE_SCAN_RE.test(instruction)) {
            progress(userId, progressKey, 'checking_duplicates', 'Scanning Docs for duplicates…');
            scanPairs = await scanLibraryForDuplicates(index, { docService: this.docs });
        }

        progress(userId, progressKey, 'planning', 'Planning the changes…');
        const plan = await this.planner.planInstruction({ instruction, index, scanPairs });
        if (scanPairs && scanPairs.length === 0 && plan.ops.length === 0) {
            plan.warnings.unshift('No duplicates found — every doc looks distinct.');
            plan.summary = plan.summary || 'No duplicates found';
        }

        progress(userId, progressKey, 'validating', 'Checking the plan against the live tree…');
        const view = await this.save({
            userId,
            source: scanPairs ? 'scan' : 'instruction',
            plan,
            files: [],
            warnings: [],
            index,
            instruction,
        });
        progress(userId, progressKey, 'done', 'Ready for review');
        return view;
    }

    /**
     * Validate, switch off ops that can't work (their dependents cascade off
     * with them), record node versions for the staleness check, then persist.
     */
    private async save(params: {
        userId: string;
        source: DocProposalSource;
        plan: PlanResult;
        files: ProposalFile[];
        warnings: string[];
        index: TreeIndex;
        instruction?: string;
        userNote?: string;
    }): Promise<DocProposalView> {
        const { plan, index } = params;
        let ops = plan.ops;
        const warnings = [...params.warnings, ...plan.warnings];

        for (let pass = 0; pass < 3; pass++) {
            const { ops: effective } = computeEffectiveOps({ ops, duplicates: plan.duplicates });
            const result = await validateOps(effective, { index, docService: this.docs });
            const failing = new Map(result.issues.filter(i => i.severity === 'error' && i.opId).map(i => [i.opId!, i.message]));
            const failingOwn = ops.filter(o => o.enabled && failing.has(o.opId));
            if (failingOwn.length === 0) break;
            ops = ops.map(o => (failing.has(o.opId) ? { ...o, enabled: false } : o));
            failingOwn.forEach(o => warnings.push(`Turned off "${describeOp(o, index)}": ${failing.get(o.opId)}`));
        }

        const touchedVersions = touchedVersionsFor(ops, index);
        for (const d of plan.duplicates) {
            for (const id of [d.existing.nodeId, d.incoming.nodeId]) {
                const n = id ? index.nodes.get(id) : undefined;
                if (n) touchedVersions[n.id] = new Date(n.updatedAt).toISOString();
            }
        }

        const proposal = await this.repo.create({
            userId: params.userId,
            source: params.source,
            summary: plan.summary,
            ...(params.instruction ? { instruction: params.instruction } : {}),
            ...(params.userNote ? { userNote: params.userNote } : {}),
            ops,
            duplicates: plan.duplicates,
            files: params.files,
            warnings: [...new Set(warnings)],
            touchedVersions,
        });
        return this.view(proposal, index);
    }

    // -----------------------------------------------------------------------
    // Read / edit / lifecycle
    // -----------------------------------------------------------------------

    private assertCanAct(proposal: DocProposal | null, session: SessionData): DocProposal {
        if (!proposal) throw new NotFoundError('Proposal');
        if (proposal.userId !== session.userId && session.role !== 'admin') {
            throw new AuthorizationError('Only the person who asked for this change (or an admin) can act on it');
        }
        return proposal;
    }

    private async view(proposal: DocProposal, index?: TreeIndex): Promise<DocProposalView> {
        const idx = index ?? (await loadTreeIndex(this.docs));
        if (proposal.status !== 'pending') return buildProposalView(proposal, idx);
        const { ops } = computeEffectiveOps(proposal);
        const { issues } = await validateOps(ops, { index: idx, touchedVersions: proposal.touchedVersions, docService: this.docs });
        return buildProposalView(proposal, idx, issues);
    }

    async get(id: string, session: SessionData): Promise<DocProposalView> {
        return this.view(this.assertCanAct(await this.repo.findById(id), session));
    }

    async edit(id: string, session: SessionData, edits: ProposalEdits): Promise<DocProposalView> {
        const proposal = this.assertCanAct(await this.repo.findById(id), session);
        if (proposal.status !== 'pending') throw new AppError(`This proposal was already ${proposal.status}`, 409, 'PROPOSAL_NOT_PENDING');

        const byId = new Map(proposal.ops.map(o => [o.opId, o] as const));
        const patchOp = (opId: string, fn: (o: DocOp) => DocOp) => {
            const op = byId.get(opId);
            if (!op) throw new AppError(`Unknown operation ${opId}`, 400, 'UNKNOWN_OP');
            byId.set(opId, fn(op));
        };

        for (const t of edits.toggles ?? []) patchOp(t.opId, o => ({ ...o, enabled: t.enabled }));
        for (const p of edits.parents ?? []) {
            patchOp(p.opId, o => {
                if (o.op !== 'create_section' && o.op !== 'create_page' && o.op !== 'move_node') {
                    throw new AppError('Only new items and moves can change location', 400, 'INVALID_EDIT');
                }
                if ('ref' in p.parent && (o.op === 'create_section' || o.op === 'create_page') && p.parent.ref === o.ref) {
                    throw new AppError('An item cannot be placed inside itself', 400, 'INVALID_EDIT');
                }
                return { ...o, parent: p.parent };
            });
        }
        for (const t of edits.titles ?? []) {
            patchOp(t.opId, o => {
                if (o.op !== 'create_section' && o.op !== 'create_page' && o.op !== 'rename_node' && o.op !== 'update_page') {
                    throw new AppError('This operation has no title to edit', 400, 'INVALID_EDIT');
                }
                return { ...o, title: t.title };
            });
        }

        const dupById = new Map(proposal.duplicates.map(d => [d.dupId, d] as const));
        for (const c of edits.duplicateChoices ?? []) {
            const d = dupById.get(c.dupId);
            if (!d) throw new AppError(`Unknown duplicate ${c.dupId}`, 400, 'UNKNOWN_DUPLICATE');
            if (d.incoming.nodeId && c.choice === 'replace_existing') {
                throw new AppError('"Replace existing" only applies to uploads', 400, 'INVALID_EDIT');
            }
            dupById.set(c.dupId, { ...d, choice: c.choice } satisfies DuplicateMatch);
        }

        const updated = await this.repo.updatePending(id, {
            ops: proposal.ops.map(o => byId.get(o.opId)!),
            duplicates: proposal.duplicates.map(d => dupById.get(d.dupId)!),
        });
        if (!updated) throw new AppError('This proposal is no longer pending', 409, 'PROPOSAL_NOT_PENDING');
        return this.view(updated);
    }

    async apply(id: string, session: SessionData, edits?: ProposalEdits): Promise<DocProposalView> {
        this.assertCanAct(await this.repo.findById(id), session);
        if (edits && Object.values(edits).some(v => Array.isArray(v) && v.length)) {
            await this.edit(id, session, edits);
        }
        const applied = await this.applier.apply(id, session.userId);
        return this.view(applied);
    }

    async discard(id: string, session: SessionData): Promise<DocProposalView> {
        this.assertCanAct(await this.repo.findById(id), session);
        const discarded = await this.repo.transition(id, 'pending', 'discarded');
        if (!discarded) throw new AppError('Only pending proposals can be discarded', 409, 'PROPOSAL_NOT_PENDING');
        return this.view(discarded);
    }

    async undo(id: string, session: SessionData): Promise<DocProposalView> {
        this.assertCanAct(await this.repo.findById(id), session);
        const undone = await this.applier.undo(id, session.userId);
        return this.view(undone);
    }
}

function describeOp(op: DocOp, index: TreeIndex): string {
    switch (op.op) {
        case 'create_section':
        case 'create_page':
            return op.title;
        case 'reorder_children':
            return 'reorder';
        default:
            return index.nodes.get(op.nodeId)?.title ?? op.op;
    }
}
