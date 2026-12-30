import { DocService } from '@/lib/services/doc.service';
import { docsGuidance } from '@/lib/docsGuidance.config';
import type { DocNodeType } from '@/lib/types/doc.types';
import type { DocProposalView, DocProposal } from '@/lib/types/doc-ai.types';

export interface OutlineNode {
    id: string;
    title: string;
    slug: string;
    parentId: string | null;
    order: number;
    summary?: string;
    nodeType?: DocNodeType;
    updatedAt: Date;
    /** "Architecture > Data layer" — titles from the root to this node */
    path: string;
    /** "architecture/data-layer" — URL segments */
    slugPath: string;
    depth: number;
    childCount: number;
}

export interface TreeIndex {
    nodes: Map<string, OutlineNode>;
    /** parentId ('' for root) → child ids in display order */
    children: Map<string, string[]>;
}

const ROOT_KEY = '';
const DEFAULT_OUTLINE_CHARS = 40_000;

export async function loadTreeIndex(docService = new DocService()): Promise<TreeIndex> {
    const raw = await docService.fetchOutlineNodes();
    const byId = new Map(raw.map(n => [n._id, n]));
    const children = new Map<string, string[]>();
    for (const n of raw) {
        const key = n.parentId ?? ROOT_KEY;
        if (!children.has(key)) children.set(key, []);
        children.get(key)!.push(n._id);
    }
    for (const ids of children.values()) {
        ids.sort((a, b) => {
            const na = byId.get(a)!;
            const nb = byId.get(b)!;
            return (na.order ?? 0) - (nb.order ?? 0) || na.title.localeCompare(nb.title);
        });
    }

    const nodes = new Map<string, OutlineNode>();
    const visit = (id: string, parentPath: string, parentSlugPath: string, depth: number) => {
        const n = byId.get(id);
        if (!n || nodes.has(id) || depth > 25) return;
        const path = parentPath ? `${parentPath} > ${n.title}` : n.title;
        const slugPath = parentSlugPath ? `${parentSlugPath}/${n.slug}` : n.slug;
        nodes.set(id, {
            id,
            title: n.title,
            slug: n.slug,
            parentId: n.parentId,
            order: n.order,
            summary: n.summary,
            nodeType: n.nodeType,
            updatedAt: n.updatedAt,
            path,
            slugPath,
            depth,
            childCount: children.get(id)?.length ?? 0,
        });
        for (const c of children.get(id) ?? []) visit(c, path, slugPath, depth + 1);
    };
    for (const id of children.get(ROOT_KEY) ?? []) visit(id, '', '', 0);

    return { nodes, children };
}

export function childrenOf(index: TreeIndex, parentId: string | null): string[] {
    return index.children.get(parentId ?? ROOT_KEY) ?? [];
}

export function docHref(index: TreeIndex, id: string): string | undefined {
    const n = index.nodes.get(id);
    return n ? `/docs/${n.slugPath}` : undefined;
}

export function ancestorIds(index: TreeIndex, id: string): string[] {
    const out: string[] = [];
    let cur = index.nodes.get(id)?.parentId ?? null;
    while (cur && out.length < 30) {
        out.push(cur);
        cur = index.nodes.get(cur)?.parentId ?? null;
    }
    return out;
}

export function descendantIds(index: TreeIndex, id: string): string[] {
    const out: string[] = [];
    const stack = [...childrenOf(index, id)];
    while (stack.length) {
        const c = stack.pop()!;
        out.push(c);
        stack.push(...childrenOf(index, c));
    }
    return out;
}

function oneLine(s: string | undefined, max: number): string {
    if (!s) return '';
    const t = s.replace(/\s+/g, ' ').trim();
    return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

function formatLine(n: OutlineNode): string {
    const kind = n.nodeType ?? (n.childCount > 0 ? 'section' : 'page');
    const kids = n.childCount > 0 ? ` (${n.childCount} children)` : '';
    return `${n.id} | ${n.path} | ${n.title} [${kind}]${kids} | ${oneLine(n.summary, 140)}`;
}

/**
 * Compact outline for the planner. Format per line:
 *   id | path | title [kind] (n children) | summary
 * Top-level sections carry a "hint" line from docsGuidance so the model knows
 * what belongs where. When the full outline is too large it keeps every
 * section plus the branches around `focusIds` (search hits / touched nodes).
 */
export function buildOutlineText(index: TreeIndex, opts: { focusIds?: string[]; maxChars?: number } = {}): string {
    const maxChars = opts.maxChars ?? DEFAULT_OUTLINE_CHARS;
    const ordered: OutlineNode[] = [];
    const walk = (parentId: string | null) => {
        for (const id of childrenOf(index, parentId)) {
            const n = index.nodes.get(id);
            if (!n) continue;
            ordered.push(n);
            walk(id);
        }
    };
    walk(null);

    const render = (keep: (n: OutlineNode) => boolean): string => {
        const lines: string[] = [];
        for (const n of ordered) {
            if (!keep(n)) continue;
            lines.push(formatLine(n));
            if (n.depth === 0) {
                const g = docsGuidance[n.slug];
                if (g) lines.push(`    hint: ${g.description}`);
            }
        }
        return lines.join('\n');
    };

    const full = render(() => true);
    if (full.length <= maxChars) return full;

    const keepIds = new Set<string>();
    for (const id of opts.focusIds ?? []) {
        if (!index.nodes.has(id)) continue;
        keepIds.add(id);
        const ancestors = ancestorIds(index, id);
        ancestors.forEach(a => keepIds.add(a));
        // siblings give the model placement context
        const parent = index.nodes.get(id)?.parentId ?? null;
        childrenOf(index, parent).forEach(s => keepIds.add(s));
        childrenOf(index, id).forEach(c => keepIds.add(c));
    }
    let trimmed = render(n => n.depth <= 1 || n.childCount > 0 || keepIds.has(n.id));
    if (trimmed.length > maxChars) {
        trimmed = render(n => n.depth === 0 || n.childCount > 0 || keepIds.has(n.id));
    }
    if (trimmed.length > maxChars) {
        trimmed = trimmed.slice(0, maxChars);
    }
    return `${trimmed}\n…(outline trimmed: ${index.nodes.size} nodes total; leaf pages outside the relevant branches are hidden)`;
}

/** The node context a proposal card needs (paths for every touched node and its ancestors). */
export function buildProposalView(proposal: DocProposal, index: TreeIndex, issues: DocProposalView['issues'] = []): DocProposalView {
    const ids = new Set<string>();
    const add = (id?: string) => {
        if (!id || !index.nodes.has(id)) return;
        ids.add(id);
        ancestorIds(index, id).forEach(a => ids.add(a));
    };
    for (const op of proposal.ops) {
        if ('nodeId' in op) add(op.nodeId);
        if ('parent' in op && 'id' in op.parent) add(op.parent.id);
        if (op.op === 'reorder_children') op.orderedIds.forEach(id => add(id));
    }
    for (const d of proposal.duplicates) {
        add(d.existing.nodeId);
        add(d.incoming.nodeId);
    }
    for (const r of proposal.results) add(r.nodeId);
    // reorder / move previews need the siblings at the destination
    for (const op of proposal.ops) {
        if ('parent' in op && 'id' in op.parent) {
            childrenOf(index, op.parent.id).forEach(id => add(id));
        }
        if ('parent' in op && 'root' in op.parent) {
            childrenOf(index, null).forEach(id => add(id));
        }
        if (op.op === 'move_node' || op.op === 'delete_node' || op.op === 'rename_node') {
            const from = index.nodes.get(op.nodeId)?.parentId ?? null;
            childrenOf(index, from).forEach(id => add(id));
        }
    }

    const nodes: DocProposalView['nodes'] = {};
    for (const id of ids) {
        const n = index.nodes.get(id)!;
        nodes[id] = {
            title: n.title,
            parentId: n.parentId,
            path: n.path,
            slugPath: n.slugPath,
            order: n.order,
            childCount: n.childCount,
        };
    }
    return { ...proposal, nodes, issues };
}
