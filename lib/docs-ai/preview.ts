import type { DocOp, DocProposalView, NodeRef } from '@/lib/types/doc-ai.types';
import { computeEffectiveOps } from './effective-ops';

/** Client-safe helpers for drawing a proposal: breadcrumbs and before/after trees. */

export type PreviewStatus = 'same' | 'new' | 'moved' | 'renamed' | 'updated' | 'deleted' | 'reordered';

export interface PreviewNode {
    key: string;
    title: string;
    parentKey: string | null;
    order: number;
    status: PreviewStatus;
    /** Title before a rename */
    previousTitle?: string;
}

export interface TreePreview {
    before: Map<string, PreviewNode>;
    after: Map<string, PreviewNode>;
    /** Parents whose children change ('' = top level), in first-seen order */
    affectedParents: string[];
}

const ROOT = '';

export function refKey(ref: string): string {
    return `ref:${ref}`;
}

export function parentKeyOf(p: NodeRef): string {
    if ('root' in p) return ROOT;
    if ('ref' in p) return refKey(p.ref);
    return p.id;
}

/** Title path for a destination, resolving temp refs through the proposal's own create ops. */
export function destinationPath(proposal: Pick<DocProposalView, 'ops' | 'nodes'>, parent: NodeRef, guard = 0): string[] {
    if ('root' in parent) return [];
    if ('id' in parent) {
        const n = proposal.nodes[parent.id];
        return n ? n.path.split(' > ') : ['(unknown)'];
    }
    const create = findCreate(proposal.ops, parent.ref);
    if (!create || guard > 10) return ['(new)'];
    return [...destinationPath(proposal, create.parent, guard + 1), create.title];
}

export type CreateOp = Extract<DocOp, { op: 'create_section' | 'create_page' }>;

export function findCreate(ops: DocOp[], ref: string): CreateOp | undefined {
    return ops.find((o): o is CreateOp => (o.op === 'create_section' || o.op === 'create_page') && o.ref === ref);
}

export function simulate(proposal: DocProposalView): TreePreview {
    const before = new Map<string, PreviewNode>();
    for (const [id, n] of Object.entries(proposal.nodes)) {
        before.set(id, { key: id, title: n.title, parentKey: n.parentId ?? ROOT, order: n.order, status: 'same' });
    }
    const after = new Map<string, PreviewNode>([...before].map(([k, v]) => [k, { ...v }]));
    const affected: string[] = [];
    const touch = (key: string | null | undefined) => {
        const k = key ?? ROOT;
        if (!affected.includes(k)) affected.push(k);
    };

    const { ops } = computeEffectiveOps(proposal);
    let newOrder = 10_000;
    for (const op of ops as DocOp[]) {
        switch (op.op) {
            case 'create_section':
            case 'create_page': {
                const parentKey = parentKeyOf(op.parent);
                after.set(refKey(op.ref), { key: refKey(op.ref), title: op.title, parentKey, order: newOrder++, status: 'new' });
                touch(parentKey);
                break;
            }
            case 'move_node': {
                const n = after.get(op.nodeId);
                if (!n) break;
                touch(n.parentKey);
                n.parentKey = parentKeyOf(op.parent);
                n.order = op.order ?? newOrder++;
                if (n.status === 'same') n.status = 'moved';
                touch(n.parentKey);
                break;
            }
            case 'rename_node': {
                const n = after.get(op.nodeId);
                if (!n) break;
                n.previousTitle = n.title;
                n.title = op.title;
                if (n.status === 'same') n.status = 'renamed';
                touch(n.parentKey);
                break;
            }
            case 'update_page': {
                const n = after.get(op.nodeId);
                if (!n) break;
                if (op.title) {
                    n.previousTitle = n.title;
                    n.title = op.title;
                }
                if (n.status === 'same') n.status = 'updated';
                break;
            }
            case 'reorder_children': {
                const parentKey = parentKeyOf(op.parent);
                op.orderedIds.forEach((id, i) => {
                    const n = after.get(id);
                    if (n && n.parentKey === parentKey) {
                        n.order = i;
                        if (n.status === 'same') n.status = 'reordered';
                    }
                });
                touch(parentKey);
                break;
            }
            case 'delete_node': {
                const n = after.get(op.nodeId);
                if (!n) break;
                n.status = 'deleted';
                touch(n.parentKey);
                break;
            }
        }
    }
    return { before, after, affectedParents: affected };
}

export function childrenIn(tree: Map<string, PreviewNode>, parentKey: string): PreviewNode[] {
    return [...tree.values()]
        .filter(n => n.parentKey === parentKey)
        .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
}

export function parentLabel(proposal: DocProposalView, after: Map<string, PreviewNode>, parentKey: string): string {
    if (parentKey === ROOT) return 'Docs (top level)';
    if (proposal.nodes[parentKey]) return proposal.nodes[parentKey].path;
    const n = after.get(parentKey);
    return n ? `${n.title} (new)` : 'New section';
}
