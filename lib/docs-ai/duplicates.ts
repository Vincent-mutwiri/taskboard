import { DocService } from '@/lib/services/doc.service';
import { computeContentHash, normalizeMarkdown } from '@/lib/utils/content-hash';
import type { TreeIndex } from './tree-context';

const SHINGLE_SIZE = 5;
/** Shingles shared by more docs than this are boilerplate (headers, licence text…) */
const COMMON_SHINGLE_DOCS = 40;

export interface DuplicateCandidate {
    nodeId: string;
    title: string;
    path: string;
    snippet: string;
    /** Jaccard of word 5-shingles, 1 for an exact hash match */
    similarity: number;
    /** Share of the smaller doc contained in the larger one */
    containment: number;
    exact: boolean;
    sameTitle: boolean;
}

export interface ScanPair {
    a: DuplicateCandidate;
    b: DuplicateCandidate;
    similarity: number;
    containment: number;
    exact: boolean;
}

function fnv1a(s: string): number {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
}

export function shingles(markdown: string): Set<number> {
    const words = normalizeMarkdown(markdown).split(/[^a-z0-9]+/).filter(Boolean);
    const out = new Set<number>();
    if (words.length === 0) return out;
    if (words.length < SHINGLE_SIZE) {
        out.add(fnv1a(words.join(' ')));
        return out;
    }
    for (let i = 0; i <= words.length - SHINGLE_SIZE; i++) {
        out.add(fnv1a(words.slice(i, i + SHINGLE_SIZE).join(' ')));
    }
    return out;
}

export function overlap(a: Set<number>, b: Set<number>): { jaccard: number; containment: number } {
    if (a.size === 0 || b.size === 0) return { jaccard: 0, containment: 0 };
    const [small, large] = a.size <= b.size ? [a, b] : [b, a];
    let inter = 0;
    for (const x of small) if (large.has(x)) inter++;
    return {
        jaccard: inter / (a.size + b.size - inter),
        containment: inter / small.size,
    };
}

export function snippetOf(markdown: string | undefined, max = 320): string {
    if (!markdown) return '';
    const plain = markdown
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/[#>*_`|-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return plain.length > max ? `${plain.slice(0, max - 1)}…` : plain;
}

function normTitle(t: string): string {
    return t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Title + headings make the best $text query: they carry the topic, not the filler. */
export function searchQueryFor(title: string, markdown: string): string {
    const headings = [...markdown.matchAll(/^#{1,3}\s+(.+)$/gm)].map(m => m[1]).slice(0, 8);
    const words = [title, ...headings]
        .join(' ')
        .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
        .split(/\s+/)
        .filter(w => w.length > 2);
    return [...new Set(words.map(w => w.toLowerCase()))].slice(0, 30).join(' ');
}

const isWorthReporting = (c: { similarity: number; containment: number; exact: boolean; sameTitle: boolean }) =>
    c.exact || c.similarity >= 0.2 || c.containment >= 0.5 || (c.sameTitle && c.similarity >= 0.05);

/**
 * Existing docs that look like duplicates of an incoming document.
 * Exact copies via contentHash, near-copies via $text candidates scored by
 * shingle overlap. Returns at most `limit`, best first.
 */
export async function findDuplicateCandidates(
    input: { title: string; markdown: string; excludeIds?: string[] },
    index: TreeIndex,
    opts: { limit?: number; docService?: DocService } = {},
): Promise<DuplicateCandidate[]> {
    const docService = opts.docService ?? new DocService();
    const limit = opts.limit ?? 3;
    const exclude = new Set(input.excludeIds ?? []);
    const found = new Map<string, DuplicateCandidate>();
    const incomingShingles = shingles(input.markdown);
    const incomingTitle = normTitle(input.title);

    const hash = computeContentHash(input.markdown);
    if (hash) {
        for (const d of await docService.findByContentHash(hash)) {
            if (exclude.has(d._id)) continue;
            found.set(d._id, {
                nodeId: d._id,
                title: d.title,
                path: index.nodes.get(d._id)?.path ?? d.title,
                snippet: snippetOf(d.content),
                similarity: 1,
                containment: 1,
                exact: true,
                sameTitle: normTitle(d.title) === incomingTitle,
            });
        }
    }

    const query = searchQueryFor(input.title, input.markdown);
    if (query) {
        let hits: Awaited<ReturnType<DocService['searchDocs']>> = [];
        try {
            hits = (await docService.searchDocs(query)).slice(0, 25);
        } catch {
            hits = []; // text index may not exist yet on a fresh DB
        }
        for (const d of hits) {
            if (exclude.has(d._id) || found.has(d._id) || !d.content) continue;
            const { jaccard, containment } = overlap(incomingShingles, shingles(d.content));
            const candidate: DuplicateCandidate = {
                nodeId: d._id,
                title: d.title,
                path: index.nodes.get(d._id)?.path ?? d.title,
                snippet: snippetOf(d.content),
                similarity: Math.round(jaccard * 1000) / 1000,
                containment: Math.round(containment * 1000) / 1000,
                exact: false,
                sameTitle: normTitle(d.title) === incomingTitle,
            };
            if (isWorthReporting(candidate)) found.set(d._id, candidate);
        }
    }

    return [...found.values()]
        .sort((a, b) => Number(b.exact) - Number(a.exact) || b.similarity - a.similarity || b.containment - a.containment)
        .slice(0, limit);
}

/**
 * Whole-library scan ("Scan Docs for duplicates"). An inverted index over
 * shingles means only docs that actually share text are compared.
 */
export async function scanLibraryForDuplicates(
    index: TreeIndex,
    opts: { limit?: number; scopeIds?: Set<string>; docService?: DocService } = {},
): Promise<ScanPair[]> {
    const docService = opts.docService ?? new DocService();
    const limit = opts.limit ?? 12;
    const docs = (await docService.fetchAllWithContent()).filter(d => !opts.scopeIds || opts.scopeIds.has(d._id));

    const sets = new Map<string, Set<number>>();
    const postings = new Map<number, string[]>();
    for (const d of docs) {
        const s = shingles(d.content ?? '');
        sets.set(d._id, s);
        for (const sh of s) {
            const list = postings.get(sh);
            if (list) list.push(d._id);
            else postings.set(sh, [d._id]);
        }
    }

    const shared = new Map<string, number>();
    for (const ids of postings.values()) {
        if (ids.length < 2 || ids.length > COMMON_SHINGLE_DOCS) continue;
        for (let i = 0; i < ids.length; i++) {
            for (let j = i + 1; j < ids.length; j++) {
                const key = ids[i] < ids[j] ? `${ids[i]}|${ids[j]}` : `${ids[j]}|${ids[i]}`;
                shared.set(key, (shared.get(key) ?? 0) + 1);
            }
        }
    }

    const byId = new Map(docs.map(d => [d._id, d]));
    const toCandidate = (id: string, sim: number, cont: number, exact: boolean, sameTitle: boolean): DuplicateCandidate => {
        const d = byId.get(id)!;
        return {
            nodeId: id,
            title: d.title,
            path: index.nodes.get(id)?.path ?? d.title,
            snippet: snippetOf(d.content),
            similarity: sim,
            containment: cont,
            exact,
            sameTitle,
        };
    };

    const pairs: ScanPair[] = [];
    const seen = new Set<string>();

    // exact copies first
    const byHash = new Map<string, string[]>();
    for (const d of docs) {
        if (!d.contentHash) continue;
        const list = byHash.get(d.contentHash);
        if (list) list.push(d._id);
        else byHash.set(d.contentHash, [d._id]);
    }
    const age = (id: string) => new Date(byId.get(id)!.updatedAt).getTime();
    for (const group of byHash.values()) {
        const ids = [...group].sort((x, y) => age(x) - age(y));
        for (let i = 1; i < ids.length; i++) {
            // ids[0] is the oldest copy — it stays "existing"
            const [a, b] = [ids[i], ids[0]];
            const sameTitle = normTitle(byId.get(a)!.title) === normTitle(byId.get(b)!.title);
            seen.add(a < b ? `${a}|${b}` : `${b}|${a}`);
            pairs.push({ a: toCandidate(a, 1, 1, true, sameTitle), b: toCandidate(b, 1, 1, true, sameTitle), similarity: 1, containment: 1, exact: true });
        }
    }

    for (const [key, inter] of shared) {
        if (seen.has(key)) continue;
        const [a, b] = key.split('|');
        const sa = sets.get(a)!;
        const sb = sets.get(b)!;
        const jaccard = inter / (sa.size + sb.size - inter);
        const containment = inter / Math.min(sa.size, sb.size);
        const sameTitle = normTitle(byId.get(a)!.title) === normTitle(byId.get(b)!.title);
        const c = { similarity: jaccard, containment, exact: false, sameTitle };
        if (!isWorthReporting(c) || (jaccard < 0.3 && containment < 0.6)) continue;
        const sim = Math.round(jaccard * 1000) / 1000;
        const cont = Math.round(containment * 1000) / 1000;
        // Older doc is "existing", newer is "incoming" so the recommendation keeps the original.
        const [older, newer] =
            new Date(byId.get(a)!.updatedAt).getTime() <= new Date(byId.get(b)!.updatedAt).getTime() ? [a, b] : [b, a];
        pairs.push({
            a: toCandidate(newer, sim, cont, false, sameTitle),
            b: toCandidate(older, sim, cont, false, sameTitle),
            similarity: sim,
            containment: cont,
            exact: false,
        });
    }

    return pairs
        .sort((x, y) => Number(y.exact) - Number(x.exact) || y.similarity - x.similarity || y.containment - x.containment)
        .slice(0, limit);
}
