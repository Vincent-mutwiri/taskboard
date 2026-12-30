import { DocService } from '@/lib/services/doc.service';
import { ActivityService } from '@/lib/services/activity.service';
import { DocAiProposalRepository } from '@/lib/db/repositories/doc-ai-proposal.repository';
import { broadcastToUsers } from '@/lib/realtime/hub';
import type { DocNode } from '@/lib/types/doc.types';
import type { ActivityType } from '@/lib/types/activity.types';
import type { AppliedResult, DocOp, DocProposal, NodeRef, UndoEntry } from '@/lib/types/doc-ai.types';
import { AppError } from '@/lib/utils/errors';
import { computeEffectiveOps } from './effective-ops';
import { docHref, loadTreeIndex } from './tree-context';
import { sequenceOps, validateOps, type ValidationIssue } from './validator';

export class ProposalValidationError extends AppError {
    constructor(public issues: ValidationIssue[]) {
        super(
            issues.find(i => i.severity === 'error')?.message ?? 'This proposal can no longer be applied',
            issues.some(i => i.code === 'STALE') ? 409 : 422,
            issues.some(i => i.code === 'STALE') ? 'PROPOSAL_STALE' : 'PROPOSAL_INVALID',
        );
    }

    toJSON() {
        return { error: { message: this.message, code: this.code, statusCode: this.statusCode, details: this.issues } };
    }
}

export class DocApplyService {
    constructor(
        private docs = new DocService(),
        private proposals = new DocAiProposalRepository(),
        private activity = new ActivityService(),
    ) {}

    async apply(proposalId: string, userId: string): Promise<DocProposal> {
        const claimed = await this.proposals.claimForApply(proposalId);
        if (!claimed) {
            const current = await this.proposals.findById(proposalId);
            if (!current) throw new AppError('Proposal not found', 404, 'NOT_FOUND');
            throw new AppError(
                current.status === 'pending' ? 'This proposal is already being applied' : `This proposal was already ${current.status}`,
                409,
                'PROPOSAL_NOT_PENDING',
            );
        }

        try {
            const index = await loadTreeIndex(this.docs);
            const { ops } = computeEffectiveOps(claimed);
            if (ops.length === 0) throw new AppError('Nothing is selected to apply', 400, 'PROPOSAL_EMPTY');

            const validation = await validateOps(ops, { index, touchedVersions: claimed.touchedVersions, docService: this.docs });
            if (!validation.ok) throw new ProposalValidationError(validation.issues);

            const undoLog: UndoEntry[] = [];
            const refMap: Record<string, string> = {};
            const touched: Array<{ op: DocOp; nodeId: string; title: string }> = [];
            const filesWithMediaLinked = new Set<number>();

            const resolveParent = (p: NodeRef): string | null => {
                if ('root' in p) return null;
                if ('ref' in p) {
                    const id = refMap[p.ref];
                    if (!id) throw new AppError(`Unresolved reference ${p.ref}`, 500, 'APPLY_REF');
                    return id;
                }
                return p.id;
            };

            try {
                for (const op of sequenceOps(ops, index)) {
                    await this.applyOne(op, { userId, claimed, undoLog, refMap, touched, resolveParent, filesWithMediaLinked });
                }
            } catch (applyError) {
                const rollbackErrors = await this.revert(undoLog, userId);
                const message = applyError instanceof Error ? applyError.message : 'Apply failed';
                if (rollbackErrors.length) {
                    await this.proposals.transition(proposalId, 'pending', 'failed', {
                        error: `${message}. Some changes could not be rolled back: ${rollbackErrors.join('; ')}`,
                        undoLog,
                    });
                } else {
                    await this.proposals.updatePending(proposalId, { warnings: [...claimed.warnings, `Apply failed and was rolled back: ${message}`] });
                }
                throw applyError;
            }

            const after = await loadTreeIndex(this.docs);
            const results: AppliedResult[] = touched.map(t => ({
                opId: t.op.opId,
                op: t.op.op,
                nodeId: t.nodeId,
                title: after.nodes.get(t.nodeId)?.title ?? t.title,
                ...(t.op.op !== 'delete_node' && docHref(after, t.nodeId) ? { href: docHref(after, t.nodeId) } : {}),
            }));

            const applied = await this.proposals.transition(proposalId, 'pending', 'applied', {
                undoLog,
                refMap,
                results,
                appliedAt: new Date(),
            });
            if (!applied) throw new AppError('Proposal changed while applying', 409, 'PROPOSAL_CONFLICT');

            await this.recordActivity(applied, userId);
            this.broadcastDocsChanged();
            return applied;
        } finally {
            await this.proposals.releaseApplyClaim(proposalId);
        }
    }

    private async applyOne(
        op: DocOp,
        ctx: {
            userId: string;
            claimed: DocProposal;
            undoLog: UndoEntry[];
            refMap: Record<string, string>;
            touched: Array<{ op: DocOp; nodeId: string; title: string }>;
            resolveParent: (p: NodeRef) => string | null;
            filesWithMediaLinked: Set<number>;
        },
    ): Promise<void> {
        const { userId, undoLog, refMap, touched, resolveParent } = ctx;
        const snapshot = async (id: string): Promise<DocNode> => {
            const node = await this.docs.getNode(id);
            if (!node) throw new AppError('A doc this proposal changes no longer exists', 409, 'APPLY_MISSING');
            return node;
        };

        switch (op.op) {
            case 'create_section': {
                const node = await this.docs.createNode(
                    { title: op.title, parentId: resolveParent(op.parent), nodeType: 'section', ...(op.summary ? { summary: op.summary } : {}) },
                    userId,
                );
                refMap[op.ref] = node._id;
                undoLog.push({ opId: op.opId, kind: 'created', nodeId: node._id });
                touched.push({ op, nodeId: node._id, title: node.title });
                return;
            }
            case 'create_page': {
                const file = op.sourceFile ? ctx.claimed.files[op.sourceFile.fileIndex] : undefined;
                // Only the main page of a file carries the original-file link.
                const linkMedia = file?.mediaUrl && !ctx.filesWithMediaLinked.has(file.index);
                if (linkMedia && file) ctx.filesWithMediaLinked.add(file.index);
                const node = await this.docs.createNode(
                    {
                        title: op.title,
                        parentId: resolveParent(op.parent),
                        nodeType: op.nodeType ?? 'page',
                        content: op.content,
                        ...(op.summary ? { summary: op.summary } : {}),
                        ...(op.tags?.length ? { tags: op.tags } : {}),
                        ...(linkMedia && file
                            ? { mediaUrl: file.mediaUrl, mediaType: file.mediaType, fileName: file.fileName, fileSize: file.fileSize }
                            : {}),
                    },
                    userId,
                );
                refMap[op.ref] = node._id;
                undoLog.push({ opId: op.opId, kind: 'created', nodeId: node._id });
                touched.push({ op, nodeId: node._id, title: node.title });
                return;
            }
            case 'update_page': {
                const before = await snapshot(op.nodeId);
                const content =
                    op.content === undefined
                        ? undefined
                        : op.mode === 'append' && before.content
                            ? `${before.content.trimEnd()}\n\n${op.content}`
                            : op.content;
                const node = await this.docs.updateNode(
                    op.nodeId,
                    {
                        ...(op.title ? { title: op.title } : {}),
                        ...(op.summary !== undefined ? { summary: op.summary } : {}),
                        ...(content !== undefined ? { content } : {}),
                    },
                    userId,
                );
                undoLog.push({ opId: op.opId, kind: 'updated', nodeId: op.nodeId, before });
                touched.push({ op, nodeId: op.nodeId, title: node?.title ?? before.title });
                return;
            }
            case 'rename_node': {
                const before = await snapshot(op.nodeId);
                await this.docs.updateNode(op.nodeId, { title: op.title }, userId);
                undoLog.push({ opId: op.opId, kind: 'updated', nodeId: op.nodeId, before });
                touched.push({ op, nodeId: op.nodeId, title: op.title });
                return;
            }
            case 'move_node': {
                const before = await snapshot(op.nodeId);
                const parentId = resolveParent(op.parent);
                const siblingCount = await this.docs.countChildren(parentId);
                await this.docs.updateNode(op.nodeId, { parentId, order: op.order ?? siblingCount }, userId);
                undoLog.push({ opId: op.opId, kind: 'updated', nodeId: op.nodeId, before });
                touched.push({ op, nodeId: op.nodeId, title: before.title });
                return;
            }
            case 'reorder_children': {
                const parentId = resolveParent(op.parent);
                const children = await this.docs.getChildren(parentId);
                const orderedIds = op.orderedIds.map(id => refMap[id] ?? id);
                await this.docs.reorderChildren(parentId, orderedIds, userId);
                undoLog.push({ opId: op.opId, kind: 'reordered', parentId, before: children.map(c => ({ id: c._id, order: c.order })) });
                if (parentId) touched.push({ op, nodeId: parentId, title: (await this.docs.getNode(parentId))?.title ?? 'Docs' });
                return;
            }
            case 'delete_node': {
                const before = await snapshot(op.nodeId);
                await this.docs.deleteNode(op.nodeId);
                undoLog.push({ opId: op.opId, kind: 'deleted', nodeId: op.nodeId, before });
                touched.push({ op, nodeId: op.nodeId, title: before.title });
                return;
            }
        }
    }

    /** Reverse undo entries newest-first. Returns messages for steps that couldn't be reverted. */
    private async revert(undoLog: UndoEntry[], userId: string): Promise<string[]> {
        const errors: string[] = [];
        for (const entry of [...undoLog].reverse()) {
            try {
                switch (entry.kind) {
                    case 'created': {
                        const kids = await this.docs.countChildren(entry.nodeId);
                        if (kids > 0) {
                            errors.push(`a created item now has ${kids} child item(s) and was kept`);
                            break;
                        }
                        await this.docs.deleteNode(entry.nodeId).catch(e => {
                            if (!(e instanceof AppError && e.code === 'NOT_FOUND')) throw e;
                        });
                        break;
                    }
                    case 'updated':
                        await this.docs.replaceWithSnapshot(entry.before);
                        break;
                    case 'deleted':
                        await this.docs.restoreNode(entry.before);
                        break;
                    case 'reordered':
                        await this.docs.reorderChildren(
                            entry.parentId,
                            [...entry.before].sort((a, b) => a.order - b.order).map(b => b.id),
                            userId,
                        );
                        break;
                }
            } catch (e) {
                errors.push(e instanceof Error ? e.message : 'unknown error');
            }
        }
        return errors;
    }

    async undo(proposalId: string, userId: string): Promise<DocProposal> {
        const proposal = await this.proposals.findById(proposalId);
        if (!proposal) throw new AppError('Proposal not found', 404, 'NOT_FOUND');
        if (proposal.status !== 'applied') throw new AppError(`Only applied proposals can be undone (this one is ${proposal.status})`, 409, 'PROPOSAL_NOT_APPLIED');

        // Refuse if someone else has since edited what we'd overwrite.
        const createdIds = proposal.undoLog.filter(e => e.kind === 'created').map(e => (e as { nodeId: string }).nodeId);
        const updatedIds = proposal.undoLog.filter(e => e.kind === 'updated').map(e => (e as { nodeId: string }).nodeId);
        const live = await this.docs.findManyByIds([...createdIds, ...updatedIds]);
        // appliedAt is stamped after the last op, so anything newer is a later edit.
        const appliedAt = proposal.appliedAt ? new Date(proposal.appliedAt).getTime() + 1_000 : 0;
        const editedSince = live.filter(n => new Date(n.updatedAt).getTime() > appliedAt);
        if (editedSince.length) {
            throw new AppError(
                `Can't undo: "${editedSince[0].title}" was edited after this change — undoing would overwrite that edit`,
                409,
                'UNDO_CONFLICT',
            );
        }

        const errors = await this.revert(proposal.undoLog, userId);
        const undone = await this.proposals.transition(proposalId, 'applied', 'undone', {
            undoneAt: new Date(),
            ...(errors.length ? { error: `Undo was partial: ${errors.join('; ')}` } : {}),
        });
        if (!undone) throw new AppError('Proposal changed while undoing', 409, 'PROPOSAL_CONFLICT');

        try {
            const audienceUserIds = await this.activity.audienceAllUserIds();
            await this.activity.record({
                type: 'docs_reorganized',
                actorUserId: userId,
                audienceUserIds,
                title: `Undid AI docs change: ${proposal.summary}`.slice(0, 200),
                meta: { proposalId },
            });
        } catch (e) {
            console.error('Activity log failed:', e);
        }
        this.broadcastDocsChanged();
        return undone;
    }

    private async recordActivity(proposal: DocProposal, userId: string): Promise<void> {
        try {
            const results = proposal.results;
            if (results.length === 0) return;
            const kinds = new Set(results.map(r => r.op));
            const onlyCreates = [...kinds].every(k => k === 'create_page' || k === 'create_section');
            const single = results.length === 1 ? results[0] : null;

            let type: ActivityType = 'docs_reorganized';
            if (onlyCreates) type = 'doc_created';
            else if (single?.op === 'update_page' || single?.op === 'rename_node') type = 'doc_updated';
            else if (single?.op === 'move_node') type = 'doc_moved';
            else if (single?.op === 'delete_node' || [...kinds].every(k => k === 'delete_node')) type = 'doc_deleted';

            const pages = results.filter(r => r.op === 'create_page');
            const title =
                type === 'doc_created'
                    ? pages.length === 1
                        ? `Filed doc: ${pages[0].title}`
                        : `Filed ${pages.length || results.length} docs: ${(pages.length ? pages : results).slice(0, 3).map(r => r.title).join(', ')}${(pages.length || results.length) > 3 ? '…' : ''}`
                    : single
                        ? `${{ update_page: 'Updated', rename_node: 'Renamed', move_node: 'Moved', delete_node: 'Deleted', reorder_children: 'Reordered', create_page: 'Created', create_section: 'Created' }[single.op]} doc: ${single.title}`
                        : `Reorganised docs: ${proposal.summary}`;

            const firstHref = results.find(r => r.href)?.href;
            const audienceUserIds = await this.activity.audienceAllUserIds();
            await this.activity.record({
                type,
                actorUserId: userId,
                audienceUserIds,
                title: title.slice(0, 200),
                body: proposal.summary.slice(0, 300),
                meta: { proposalId: proposal._id, ...(firstHref ? { docHref: firstHref } : {}) },
            });
        } catch (e) {
            console.error('Activity log failed:', e);
        }
    }

    private broadcastDocsChanged(): void {
        void this.activity
            .audienceAllUserIds()
            .then(ids => broadcastToUsers(ids, { type: 'docs:changed' }))
            .catch(() => undefined);
    }
}
