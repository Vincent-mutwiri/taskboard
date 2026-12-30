import { ObjectId } from 'mongodb';
import { DocOpSchema, DOC_LIMITS } from '@/lib/schemas/doc-ai.schema';
import type { DocOp, NodeRef, ProposalIssue } from '@/lib/types/doc-ai.types';
import { DocService } from '@/lib/services/doc.service';
import { childrenOf, type TreeIndex } from './tree-context';

export interface ValidationIssue extends ProposalIssue {
    code: 'INVALID' | 'MISSING' | 'CYCLE' | 'HAS_CHILDREN' | 'STALE' | 'TOO_LONG' | 'SLUG' | 'DEPTH' | 'REF';
}

export interface ValidationResult {
    ok: boolean;
    issues: ValidationIssue[];
}

const MAX_DEPTH = 6;

interface VNode {
    id: string;
    title: string;
    parentId: string | null;
    children: Set<string>;
    isNew: boolean;
}

/** Virtual copy of the tree that ops are replayed against. */
class VirtualTree {
    nodes = new Map<string, VNode>();
    root = new Set<string>();

    constructor(index: TreeIndex) {
        for (const n of index.nodes.values()) {
            this.nodes.set(n.id, { id: n.id, title: n.title, parentId: n.parentId, children: new Set(childrenOf(index, n.id)), isNew: false });
        }
        childrenOf(index, null).forEach(id => this.root.add(id));
    }

    kids(parentId: string | null): Set<string> {
        return parentId ? this.nodes.get(parentId)?.children ?? new Set() : this.root;
    }

    depth(id: string): number {
        let d = 0;
        let cur = this.nodes.get(id)?.parentId ?? null;
        while (cur && d < 50) {
            d++;
            cur = this.nodes.get(cur)?.parentId ?? null;
        }
        return d;
    }

    isAncestor(ancestorId: string, id: string | null): boolean {
        let cur = id;
        let guard = 0;
        while (cur && guard++ < 50) {
            if (cur === ancestorId) return true;
            cur = this.nodes.get(cur)?.parentId ?? null;
        }
        return false;
    }

    add(id: string, title: string, parentId: string | null) {
        this.nodes.set(id, { id, title, parentId, children: new Set(), isNew: true });
        this.kids(parentId).add(id);
    }

    move(id: string, parentId: string | null) {
        const n = this.nodes.get(id);
        if (!n) return;
        this.kids(n.parentId).delete(id);
        n.parentId = parentId;
        this.kids(parentId).add(id);
    }

    remove(id: string) {
        const n = this.nodes.get(id);
        if (!n) return;
        this.kids(n.parentId).delete(id);
        this.nodes.delete(id);
    }
}

const slugify = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'doc';

/**
 * Deletes are applied deepest-first so a child's delete happens before its
 * parent's; everything else keeps the planner's order.
 */
export function sequenceOps(ops: DocOp[], index: TreeIndex): DocOp[] {
    const deletes = ops.filter(o => o.op === 'delete_node');
    const rest = ops.filter(o => o.op !== 'delete_node');
    const depth = (id: string) => index.nodes.get(id)?.depth ?? 0;
    deletes.sort((a, b) => depth((b as Extract<DocOp, { op: 'delete_node' }>).nodeId) - depth((a as Extract<DocOp, { op: 'delete_node' }>).nodeId));
    return [...rest, ...deletes];
}

/**
 * Check ops against the live tree. Run when a proposal is saved (invalid ops
 * get switched off) and again right before applying (any error blocks apply).
 */
export async function validateOps(
    ops: DocOp[],
    ctx: { index: TreeIndex; touchedVersions?: Record<string, string>; docService?: DocService },
): Promise<ValidationResult> {
    const issues: ValidationIssue[] = [];
    const tree = new VirtualTree(ctx.index);
    const refs = new Map<string, string>(); // ref → virtual id
    const err = (op: DocOp | undefined, code: ValidationIssue['code'], message: string) =>
        issues.push({ opId: op?.opId, severity: 'error', code, message });
    const warn = (op: DocOp | undefined, code: ValidationIssue['code'], message: string) =>
        issues.push({ opId: op?.opId, severity: 'warning', code, message });

    // Staleness: someone edited a node this proposal touches since it was planned.
    for (const [id, version] of Object.entries(ctx.touchedVersions ?? {})) {
        const live = ctx.index.nodes.get(id);
        const stillTouched = ops.some(o => 'nodeId' in o && o.nodeId === id);
        if (!stillTouched) continue;
        if (!live) {
            err(undefined, 'STALE', `A doc this proposal changes was deleted since it was planned — ask the AI to plan again`);
        } else if (new Date(live.updatedAt).toISOString() !== version) {
            err(undefined, 'STALE', `"${live.title}" was edited since this proposal was made — ask the AI to plan again`);
        }
    }

    // Content length for appends needs the current bodies.
    const appendIds = ops.filter(o => o.op === 'update_page' && o.mode === 'append' && o.content).map(o => (o as { nodeId: string }).nodeId);
    const currentLengths = new Map<string, number>();
    if (appendIds.length) {
        const docs = await (ctx.docService ?? new DocService()).findManyByIds(appendIds);
        docs.forEach(d => currentLengths.set(d._id, d.content?.length ?? 0));
    }

    const resolve = (op: DocOp, p: NodeRef): string | null | undefined => {
        if ('root' in p) return null;
        if ('ref' in p) {
            const id = refs.get(p.ref);
            if (!id) {
                err(op, 'REF', `Refers to a new item ("${p.ref}") that isn't created earlier in this proposal`);
                return undefined;
            }
            if (!tree.nodes.has(id)) {
                err(op, 'MISSING', 'Its destination is removed by this proposal');
                return undefined;
            }
            return id;
        }
        if (!ObjectId.isValid(p.id) || !tree.nodes.has(p.id)) {
            err(op, 'MISSING', 'Its destination no longer exists');
            return undefined;
        }
        return p.id;
    };
    const existing = (op: DocOp, id: string): VNode | undefined => {
        const n = ObjectId.isValid(id) ? tree.nodes.get(id) : undefined;
        if (!n) err(op, 'MISSING', 'The doc it targets no longer exists');
        return n;
    };

    let virtualCounter = 0;
    for (const op of sequenceOps(ops, ctx.index)) {
        const parsed = DocOpSchema.safeParse(op);
        if (!parsed.success) {
            err(op, 'INVALID', parsed.error.issues[0]?.message ?? 'Invalid operation');
            continue;
        }

        switch (op.op) {
            case 'create_section':
            case 'create_page': {
                if (refs.has(op.ref)) {
                    err(op, 'REF', `Temp ref "${op.ref}" is used twice`);
                    break;
                }
                const parentId = resolve(op, op.parent);
                if (parentId === undefined) break;
                const vid = `new:${++virtualCounter}`;
                refs.set(op.ref, vid);
                const clash = [...tree.kids(parentId)].some(k => slugify(tree.nodes.get(k)?.title ?? '') === slugify(op.title));
                if (clash) warn(op, 'SLUG', `"${op.title}" already exists there — the new one gets a different URL`);
                tree.add(vid, op.title, parentId);
                if (tree.depth(vid) >= MAX_DEPTH) warn(op, 'DEPTH', 'This nests very deep — consider a flatter location');
                break;
            }
            case 'update_page': {
                if (!existing(op, op.nodeId)) break;
                if (op.mode === 'append' && op.content) {
                    const total = (currentLengths.get(op.nodeId) ?? 0) + op.content.length + 2;
                    if (total > DOC_LIMITS.content) {
                        err(op, 'TOO_LONG', `Appending would make the page ${total.toLocaleString()} characters (limit ${DOC_LIMITS.content.toLocaleString()})`);
                    }
                }
                break;
            }
            case 'rename_node': {
                existing(op, op.nodeId);
                break;
            }
            case 'move_node': {
                const node = existing(op, op.nodeId);
                if (!node) break;
                const parentId = resolve(op, op.parent);
                if (parentId === undefined) break;
                if (parentId === op.nodeId || (parentId && tree.isAncestor(op.nodeId, parentId))) {
                    err(op, 'CYCLE', `Can't move "${node.title}" inside itself`);
                    break;
                }
                tree.move(op.nodeId, parentId);
                if (tree.depth(op.nodeId) >= MAX_DEPTH) warn(op, 'DEPTH', 'This nests very deep — consider a flatter location');
                break;
            }
            case 'reorder_children': {
                const parentId = resolve(op, op.parent);
                if (parentId === undefined) break;
                const kids = tree.kids(parentId);
                const unknown = op.orderedIds.filter(id => !kids.has(id));
                if (unknown.length === op.orderedIds.length) {
                    err(op, 'MISSING', 'None of the listed items are under that parent');
                } else if (unknown.length) {
                    warn(op, 'MISSING', `${unknown.length} listed item(s) aren't under that parent and will be ignored`);
                }
                break;
            }
            case 'delete_node': {
                const node = existing(op, op.nodeId);
                if (!node) break;
                if (node.children.size > 0) {
                    err(op, 'HAS_CHILDREN', `"${node.title}" still has ${node.children.size} item(s) — move or delete them first (or tick their deletes too)`);
                    break;
                }
                tree.remove(op.nodeId);
                break;
            }
        }
    }

    return { ok: !issues.some(i => i.severity === 'error'), issues };
}

/** updatedAt of every existing node the ops touch — stored on the proposal for the staleness check. */
export function touchedVersionsFor(ops: DocOp[], index: TreeIndex): Record<string, string> {
    const out: Record<string, string> = {};
    const add = (id: string) => {
        const n = index.nodes.get(id);
        if (n) out[id] = new Date(n.updatedAt).toISOString();
    };
    for (const op of ops) {
        if ('nodeId' in op) add(op.nodeId);
    }
    return out;
}
