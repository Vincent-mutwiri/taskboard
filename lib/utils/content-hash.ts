import { createHash } from 'crypto';

/**
 * Normalise markdown so cosmetic differences (whitespace, emphasis markers,
 * heading hashes, list bullets, casing) don't defeat exact-duplicate detection.
 */
export function normalizeMarkdown(markdown: string): string {
    return markdown
        .replace(/\r\n?/g, '\n')
        .replace(/```[a-z0-9_-]*\n/gi, '```\n')
        .replace(/^#{1,6}\s+/gm, '')
        .replace(/^\s*[-*+]\s+/gm, '')
        .replace(/^\s*\d+[.)]\s+/gm, '')
        .replace(/[*_~`>]/g, '')
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
}

export function computeContentHash(markdown: string | undefined | null): string | undefined {
    if (!markdown) return undefined;
    const normalized = normalizeMarkdown(markdown);
    if (!normalized) return undefined;
    return createHash('sha256').update(normalized).digest('hex');
}
