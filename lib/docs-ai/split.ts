import { DOC_LIMITS } from '@/lib/schemas/doc-ai.schema';

export interface SplitPart {
    title: string;
    content: string;
}

export interface SplitResult {
    /** Content for the parent page (intro + contents list) */
    intro: string;
    parts: SplitPart[];
}

/** Leave headroom for the source-file footer and future edits. */
const TARGET = DOC_LIMITS.content - 2_000;

interface Section {
    title: string | null;
    body: string;
}

function splitAtHeading(md: string, level: number): Section[] {
    const re = new RegExp(`^#{${level}}\\s+(.+?)\\s*#*\\s*$`, 'gm');
    const sections: Section[] = [];
    let last = 0;
    let lastTitle: string | null = null;
    const fences = [...md.matchAll(/^```/gm)].map(m => m.index ?? 0);
    let fenceIdx = 0;

    for (const m of md.matchAll(re)) {
        const pos = m.index ?? 0;
        while (fenceIdx < fences.length && fences[fenceIdx] < pos) fenceIdx++;
        if (fenceIdx % 2 === 1) continue;
        sections.push({ title: lastTitle, body: md.slice(last, pos) });
        lastTitle = m[1].replace(/[*_`]/g, '').trim();
        last = pos;
    }
    sections.push({ title: lastTitle, body: md.slice(last) });
    return sections.filter(s => s.body.trim().length > 0);
}

/** Hard split on paragraph boundaries for a section with no usable sub-headings. */
function splitByParagraphs(title: string, body: string): SplitPart[] {
    const paras = body.split(/\n{2,}/);
    const parts: SplitPart[] = [];
    let buf = '';
    for (const p of paras) {
        if (buf && buf.length + p.length + 2 > TARGET) {
            parts.push({ title: `${title} (part ${parts.length + 1})`, content: buf.trim() });
            buf = '';
        }
        if (p.length > TARGET) {
            for (let i = 0; i < p.length; i += TARGET) {
                parts.push({ title: `${title} (part ${parts.length + 1})`, content: p.slice(i, i + TARGET) });
            }
            continue;
        }
        buf += (buf ? '\n\n' : '') + p;
    }
    if (buf.trim()) parts.push({ title: parts.length ? `${title} (part ${parts.length + 1})` : title, content: buf.trim() });
    return parts;
}

function packSections(sections: Section[], fallbackTitle: string, level: number): SplitPart[] {
    const parts: SplitPart[] = [];
    let current: SplitPart | null = null;

    const flush = () => {
        if (current && current.content.trim()) parts.push({ ...current, content: current.content.trim() });
        current = null;
    };

    for (const s of sections) {
        const title = s.title ?? fallbackTitle;
        if (s.body.length > TARGET) {
            flush();
            if (level < 4) {
                const sub = splitAtHeading(s.body, level + 1);
                if (sub.length > 1) {
                    parts.push(...packSections(sub, title, level + 1).map(p => ({
                        ...p,
                        title: p.title === title ? title : `${title}: ${p.title}`,
                    })));
                    continue;
                }
            }
            parts.push(...splitByParagraphs(title, s.body));
            continue;
        }
        // Keep each headed section as its own page for navigability; merge only tiny tails.
        if (current && current.content.length + s.body.length <= TARGET && s.body.length < 1_500) {
            current.content += `\n\n${s.body}`;
        } else {
            flush();
            current = { title, content: s.body };
        }
    }
    flush();
    return parts;
}

/**
 * Split an oversized markdown document into a parent page plus children at
 * heading boundaries (H2 first, then H3/H4, then paragraphs).
 */
export function splitMarkdown(markdown: string, docTitle: string): SplitResult | null {
    if (markdown.length <= DOC_LIMITS.content) return null;

    // Prefer H2 as the split level; fall back to H1 when the doc has several H1s.
    let level = 2;
    let sections = splitAtHeading(markdown, 2);
    if (sections.length <= 1) {
        const h1 = splitAtHeading(markdown, 1);
        if (h1.length > 1) {
            level = 1;
            sections = h1;
        }
    }

    let introText = '';
    if (sections.length > 1 && sections[0].title === null && sections[0].body.length <= 8_000) {
        introText = sections[0].body.trim();
        sections = sections.slice(1);
    }

    const parts = packSections(sections, docTitle, level);
    const contents = parts.map((p, i) => `${i + 1}. ${p.title}`).join('\n');
    const intro = [
        introText || `_${docTitle} was split into ${parts.length} pages because it is longer than a single page allows._`,
        '',
        '## Contents',
        '',
        contents,
    ].join('\n');

    return { intro: intro.slice(0, TARGET), parts };
}
