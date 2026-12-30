import type { DocOp, DocProposal, DuplicateChoice, DuplicateMatch, NodeRef } from '@/lib/types/doc-ai.types';

/**
 * Pure (client-safe) resolution of what will actually be applied:
 * unticked ops are removed, duplicate choices rewrite/add ops, and anything
 * that depended on a removed temp ref is removed with it.
 */
export interface EffectiveOps {
    ops: DocOp[];
    /** opIds dropped because something they depend on was dropped */
    cascaded: string[];
}

export function duplicateChoice(d: DuplicateMatch): DuplicateChoice {
    return d.choice ?? d.recommendation;
}

function parentRefOf(op: DocOp): string | null {
    if (op.op === 'create_section' || op.op === 'create_page' || op.op === 'move_node' || op.op === 'reorder_children') {
        return 'ref' in op.parent ? op.parent.ref : null;
    }
    return null;
}

function createdRef(op: DocOp): string | null {
    return op.op === 'create_section' || op.op === 'create_page' ? op.ref : null;
}

function rewriteParent(op: DocOp, fromRef: string, to: NodeRef): DocOp {
    if ((op.op === 'create_section' || op.op === 'create_page' || op.op === 'move_node' || op.op === 'reorder_children')
        && 'ref' in op.parent && op.parent.ref === fromRef) {
        return { ...op, parent: to } as DocOp;
    }
    return op;
}

export function computeEffectiveOps(proposal: Pick<DocProposal, 'ops' | 'duplicates'>): EffectiveOps {
    const originallyReferenced = new Set(proposal.ops.map(parentRefOf).filter((r): r is string => !!r));
    let ops: DocOp[] = proposal.ops.filter(op => op.enabled);
    const droppedRefs = new Set<string>(
        proposal.ops.filter(op => !op.enabled).map(createdRef).filter((r): r is string => !!r),
    );

    for (const dup of proposal.duplicates) {
        const choice = duplicateChoice(dup);
        if (choice === 'keep_both') continue;

        const incomingRef = dup.incoming.ref;
        const incomingId = dup.incoming.nodeId;
        const existingId = dup.existing.nodeId;

        if (incomingRef) {
            const createOp = ops.find(o => createdRef(o) === incomingRef);
            if (choice === 'discard_upload') {
                droppedRefs.add(incomingRef);
            } else if (choice === 'replace_existing' && createOp?.op === 'create_page') {
                ops = ops
                    .filter(o => o !== createOp)
                    .map(o => rewriteParent(o, incomingRef, { id: existingId }));
                ops.unshift({
                    opId: `${createOp.opId}-replace`,
                    enabled: true,
                    op: 'update_page',
                    nodeId: existingId,
                    content: createOp.content,
                    ...(createOp.summary ? { summary: createOp.summary } : {}),
                    mode: 'replace',
                    reason: `Replace "${dup.existing.title}" with the uploaded version`,
                    confidence: createOp.confidence,
                });
            } else if (choice === 'delete_existing' || choice === 'replace_existing') {
                ops.push({
                    opId: `${dup.dupId}-delete-existing`,
                    enabled: true,
                    op: 'delete_node',
                    nodeId: existingId,
                    reason: `Duplicate of "${dup.incoming.title}" — you chose to delete the existing copy`,
                });
            }
        } else if (incomingId) {
            // Scan pair: both sides already exist.
            const deleteId = choice === 'discard_upload' ? incomingId : existingId;
            const keptTitle = choice === 'discard_upload' ? dup.existing.title : dup.incoming.title;
            ops.push({
                opId: `${dup.dupId}-delete`,
                enabled: true,
                op: 'delete_node',
                nodeId: deleteId,
                reason: `Duplicate of "${keptTitle}" — you chose to delete this copy`,
            });
        }
    }

    // Cascade: drop ops whose parent ref was dropped, repeatedly.
    const cascaded: string[] = [];
    let changed = true;
    while (changed) {
        changed = false;
        const next: DocOp[] = [];
        for (const op of ops) {
            const own = createdRef(op);
            if (own && droppedRefs.has(own)) {
                changed = true;
                continue;
            }
            const parentRef = parentRefOf(op);
            if (parentRef && droppedRefs.has(parentRef)) {
                if (own) droppedRefs.add(own);
                cascaded.push(op.opId);
                changed = true;
                continue;
            }
            next.push(op);
        }
        ops = next;

        // A section the AI only created to hold now-dropped pages is pointless.
        const stillReferenced = new Set(ops.map(parentRefOf).filter((r): r is string => !!r));
        for (const op of ops) {
            if (op.op === 'create_section' && originallyReferenced.has(op.ref) && !stillReferenced.has(op.ref)) {
                droppedRefs.add(op.ref);
                cascaded.push(op.opId);
                changed = true;
            }
        }
    }

    // Deletes run last so moves out of a doomed parent happen first.
    const deletes = ops.filter(o => o.op === 'delete_node');
    const rest = ops.filter(o => o.op !== 'delete_node');
    const seenDeletes = new Set<string>();
    const uniqueDeletes = deletes.filter(o => {
        const id = (o as Extract<DocOp, { op: 'delete_node' }>).nodeId;
        if (seenDeletes.has(id)) return false;
        seenDeletes.add(id);
        return true;
    });

    return { ops: [...rest, ...uniqueDeletes], cascaded: [...new Set(cascaded)] };
}
