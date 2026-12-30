/**
 * lib/docs/generate-pdf.ts
 *
 * Branded Taskboard PDF — oil-black platform theme with light,
 * high-contrast text so content stays readable on dark backgrounds.
 */

import { Document, Page, Text, View, StyleSheet, renderToBuffer } from '@react-pdf/renderer';
import { createElement, type ReactElement } from 'react';
import type { DocNode } from '@/lib/types/doc.types';

/** Oil-glass dark palette (readable on oil black) */
const BRAND = {
    page: '#0A0B0D',
    surface: '#14161A',
    surfaceRaised: '#1C1F24',
    hairline: 'rgba(255,255,255,0.10)',
    accent: '#3E8C82',
    accentSoft: 'rgba(62,140,130,0.18)',
    accentMuted: '#57A79C',
    ink: '#EDEDEC',
    inkSecondary: '#C4C7CC',
    inkMuted: '#94979E',
    watermark: '#3E8C82',
    headerBg: '#0E1013',
};

const styles = StyleSheet.create({
    page: {
        fontFamily: 'Helvetica',
        fontSize: 10,
        paddingTop: 72,
        paddingBottom: 64,
        paddingHorizontal: 48,
        backgroundColor: BRAND.page,
        color: BRAND.ink,
    },
    headerBar: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: 44,
        backgroundColor: BRAND.headerBg,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 48,
        borderBottomWidth: 1,
        borderBottomColor: BRAND.hairline,
    },
    headerBrand: {
        fontSize: 11,
        fontFamily: 'Helvetica-Bold',
        color: BRAND.ink,
        letterSpacing: 0.6,
    },
    headerTag: {
        fontSize: 8,
        color: BRAND.accentMuted,
        letterSpacing: 1.2,
        textTransform: 'uppercase',
    },
    accentStripe: {
        position: 'absolute',
        top: 44,
        left: 0,
        right: 0,
        height: 3,
        backgroundColor: BRAND.accent,
    },
    watermark: {
        position: 'absolute',
        top: '42%',
        left: 40,
        right: 40,
        textAlign: 'center',
        fontSize: 42,
        fontFamily: 'Helvetica-Bold',
        color: BRAND.watermark,
        opacity: 0.09,
        letterSpacing: 2,
        transform: 'rotate(-32deg)',
    },
    title: {
        fontSize: 20,
        fontFamily: 'Helvetica-Bold',
        marginBottom: 8,
        color: BRAND.ink,
        lineHeight: 1.25,
    },
    meta: {
        fontSize: 9,
        color: BRAND.inkMuted,
        marginBottom: 16,
        paddingBottom: 12,
        borderBottomWidth: 1,
        borderBottomColor: BRAND.hairline,
    },
    badgeRow: {
        flexDirection: 'row',
        marginBottom: 14,
    },
    badge: {
        fontSize: 8,
        fontFamily: 'Helvetica-Bold',
        color: BRAND.accentMuted,
        backgroundColor: BRAND.accentSoft,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 4,
        letterSpacing: 0.4,
        textTransform: 'uppercase',
        marginRight: 6,
    },
    summary: {
        fontSize: 10,
        color: BRAND.inkSecondary,
        backgroundColor: BRAND.surface,
        borderLeftWidth: 3,
        borderLeftColor: BRAND.accent,
        borderWidth: 1,
        borderColor: BRAND.hairline,
        paddingHorizontal: 12,
        paddingVertical: 10,
        marginBottom: 18,
        lineHeight: 1.5,
    },
    sourceNote: {
        fontSize: 8,
        color: BRAND.inkMuted,
        marginBottom: 12,
    },
    paragraph: {
        fontFamily: 'Helvetica',
        fontSize: 10,
        lineHeight: 1.55,
        color: BRAND.ink,
        marginBottom: 8,
    },
    heading: {
        fontFamily: 'Helvetica-Bold',
        fontSize: 13,
        color: BRAND.ink,
        marginTop: 12,
        marginBottom: 6,
    },
    subheading: {
        fontFamily: 'Helvetica-Bold',
        fontSize: 11,
        color: BRAND.inkSecondary,
        marginTop: 10,
        marginBottom: 4,
    },
    codeBlock: {
        fontFamily: 'Courier',
        fontSize: 8.5,
        lineHeight: 1.45,
        color: '#D7DBE0',
        backgroundColor: BRAND.surfaceRaised,
        borderWidth: 1,
        borderColor: BRAND.hairline,
        borderLeftWidth: 3,
        borderLeftColor: BRAND.accent,
        paddingHorizontal: 10,
        paddingVertical: 8,
        marginBottom: 10,
    },
    listItem: {
        fontFamily: 'Helvetica',
        fontSize: 10,
        lineHeight: 1.5,
        color: BRAND.ink,
        marginBottom: 3,
        paddingLeft: 8,
    },
    noContent: {
        fontSize: 10,
        color: BRAND.inkMuted,
        fontStyle: 'italic',
    },
    footer: {
        position: 'absolute',
        bottom: 24,
        left: 48,
        right: 48,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderTopWidth: 1,
        borderTopColor: BRAND.hairline,
        paddingTop: 8,
    },
    footerText: {
        fontSize: 8,
        color: BRAND.inkMuted,
    },
    footerBrand: {
        fontSize: 8,
        fontFamily: 'Helvetica-Bold',
        color: BRAND.accentMuted,
    },
});

type ContentBlock =
    | { type: 'heading'; text: string }
    | { type: 'subheading'; text: string }
    | { type: 'paragraph'; text: string }
    | { type: 'list'; text: string }
    | { type: 'code'; text: string };

/** The PDF draws plain text, so inline markdown would otherwise print literally. */
function inline(s: string): string {
    return s
        .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text: string, url: string) => (text === url ? url : `${text} (${url})`))
        .replace(/\*\*(.+?)\*\*|__(.+?)__/g, (_, a?: string, b?: string) => a ?? b ?? '')
        .replace(/`([^`]+)`/g, '$1');
}

function parseContentBlocks(raw: string): ContentBlock[] {
    const lines = raw.replace(/\r\n/g, '\n').split('\n');
    const blocks: ContentBlock[] = [];
    let i = 0;

    while (i < lines.length) {
        const line = lines[i];

        if (line.trim().startsWith('```')) {
            const codeLines: string[] = [];
            i += 1;
            while (i < lines.length && !lines[i].trim().startsWith('```')) {
                codeLines.push(lines[i]);
                i += 1;
            }
            i += 1;
            blocks.push({ type: 'code', text: codeLines.join('\n') || ' ' });
            continue;
        }

        if (/^#{1}\s+/.test(line)) {
            blocks.push({ type: 'heading', text: inline(line.replace(/^#+\s+/, '').trim()) });
            i += 1;
            continue;
        }

        if (/^#{2,6}\s+/.test(line)) {
            blocks.push({ type: 'subheading', text: inline(line.replace(/^#+\s+/, '').trim()) });
            i += 1;
            continue;
        }

        if (/^\s*[-*+]\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
            blocks.push({
                type: 'list',
                text: `• ${inline(line.replace(/^\s*[-*+]\s+/, '').replace(/^\s*\d+\.\s+/, '').trim())}`,
            });
            i += 1;
            continue;
        }

        if (line.trim() === '') {
            i += 1;
            continue;
        }

        const para: string[] = [line.trim()];
        i += 1;
        while (
            i < lines.length &&
            lines[i].trim() !== '' &&
            !lines[i].trim().startsWith('```') &&
            !/^#{1,6}\s+/.test(lines[i]) &&
            !/^\s*[-*+]\s+/.test(lines[i]) &&
            !/^\s*\d+\.\s+/.test(lines[i])
        ) {
            para.push(lines[i].trim());
            i += 1;
        }
        blocks.push({
            type: 'paragraph',
            text: inline(para.join(' ')),
        });
    }

    return blocks;
}

function renderBlocks(content: string): ReactElement[] {
    const blocks = parseContentBlocks(content);
    if (blocks.length === 0) {
        return [createElement(Text, { key: 'empty', style: styles.noContent }, 'No content.')];
    }

    return blocks.map((block, index) => {
        const key = `${block.type}-${index}`;
        switch (block.type) {
            case 'heading':
                return createElement(Text, { key, style: styles.heading }, block.text);
            case 'subheading':
                return createElement(Text, { key, style: styles.subheading }, block.text);
            case 'list':
                return createElement(Text, { key, style: styles.listItem }, block.text);
            case 'code':
                return createElement(Text, { key, style: styles.codeBlock }, block.text);
            default:
                return createElement(Text, { key, style: styles.paragraph }, block.text);
        }
    });
}

function isLikelyTextMedia(node: DocNode): boolean {
    if (node.mediaType?.startsWith('text/')) return true;
    if (node.mediaType === 'application/json' || node.mediaType === 'application/xml') return true;
    const name = (node.fileName || node.title || '').toLowerCase();
    return /\.(md|txt|json|xml|html|css|js|ts|jsx|tsx|yml|yaml|csv|sql|sh|py|log|toml|ini)$/.test(name);
}

function decodeDataUrlText(dataUrl: string): string {
    const comma = dataUrl.indexOf(',');
    if (comma < 0) return '';
    const meta = dataUrl.slice(0, comma);
    const data = dataUrl.slice(comma + 1);
    if (meta.includes(';base64')) {
        const binary = Buffer.from(data, 'base64');
        return binary.toString('utf8');
    }
    return decodeURIComponent(data);
}

/**
 * Resolve printable body text from a doc page or uploaded file.
 * Prefer stored `content`, then fetch/decode media when it looks like text.
 */
export async function resolveDocPdfContent(node: DocNode): Promise<{
    body: string;
    sourceLabel?: string;
    /** false when `body` is a placeholder (binary or unreachable file), not the document's text */
    readable: boolean;
}> {
    if (node.content && node.content.trim().length > 0) {
        return {
            body: node.content,
            sourceLabel: node.fileName ? `From uploaded file · ${node.fileName}` : undefined,
            readable: true,
        };
    }

    if (!node.mediaUrl) {
        return { body: '', readable: false };
    }

    if (!isLikelyTextMedia(node)) {
        const hint = [
            node.fileName ? `File: ${node.fileName}` : null,
            node.mediaType ? `Type: ${node.mediaType}` : null,
            node.fileSize ? `Size: ${Math.round(node.fileSize / 1024)} KB` : null,
            node.summary || null,
            '',
            'This attachment is binary media. Open it in Docs for preview or download.',
        ]
            .filter(Boolean)
            .join('\n');
        return { body: hint, sourceLabel: 'Attachment metadata', readable: false };
    }

    try {
        if (node.mediaUrl.startsWith('data:')) {
            return {
                body: decodeDataUrlText(node.mediaUrl),
                sourceLabel: node.fileName ? `From uploaded file · ${node.fileName}` : 'From uploaded file',
                readable: true,
            };
        }

        if (node.mediaUrl.startsWith('blob:')) {
            return {
                body: 'This file was saved with a temporary browser URL and can no longer be read. Re-upload the file, then download PDF again.',
                sourceLabel: 'Unavailable attachment',
                readable: false,
            };
        }

        const response = await fetch(node.mediaUrl);
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }
        const text = await response.text();
        return {
            body: text,
            sourceLabel: node.fileName ? `From uploaded file · ${node.fileName}` : 'From uploaded file',
            readable: true,
        };
    } catch (error) {
        console.error('Failed to resolve uploaded file for PDF:', error);
        return {
            body: node.summary || 'Could not load uploaded file content for this PDF.',
            sourceLabel: 'Attachment unavailable',
            readable: false,
        };
    }
}

function longDate(d: Date | string): string {
    return new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

function DocPdfDocument({
    node,
    updatedByName,
    body,
    sourceLabel,
    title = node.title,
    summary = node.summary,
    metaLine = `Updated ${longDate(node.updatedAt)}${updatedByName ? ` · ${updatedByName}` : ''}`,
    headerTag = 'Documentation',
    badges = [(node.nodeType ?? 'page').replace(/_/g, ' '), ...(node.status ? [node.status] : [])],
}: {
    node: DocNode;
    updatedByName?: string;
    body: string;
    sourceLabel?: string;
    title?: string;
    summary?: string;
    metaLine?: string;
    headerTag?: string;
    badges?: string[];
}) {
    return createElement(
        Document,
        {
            title,
            author: updatedByName ?? 'Taskboard',
            subject: 'Taskboard documentation',
            creator: 'Taskboard',
            producer: 'Taskboard',
        },
        createElement(
            Page,
            { size: 'A4', style: styles.page, wrap: true },
            createElement(
                View,
                { style: styles.headerBar, fixed: true },
                createElement(Text, { style: styles.headerBrand }, 'Taskboard'),
                createElement(Text, { style: styles.headerTag }, headerTag),
            ),
            createElement(View, { style: styles.accentStripe, fixed: true }),
            createElement(Text, { style: styles.watermark, fixed: true }, 'Taskboard'),

            createElement(
                View,
                null,
                createElement(
                    View,
                    { style: styles.badgeRow },
                    ...badges.map(b => createElement(Text, { key: b, style: styles.badge }, b)),
                ),
                createElement(Text, { style: styles.title }, title),
                createElement(Text, { style: styles.meta }, metaLine),
                ...(sourceLabel
                    ? [createElement(Text, { key: 'src', style: styles.sourceNote }, sourceLabel)]
                    : []),
            ),

            ...(summary
                ? [
                      createElement(
                          View,
                          { key: 'summary' },
                          createElement(Text, { style: styles.summary }, summary),
                      ),
                  ]
                : []),

            createElement(
                View,
                null,
                ...(body
                    ? renderBlocks(body)
                    : [createElement(Text, { key: 'none', style: styles.noContent }, 'No content.')]),
            ),

            createElement(
                View,
                { style: styles.footer, fixed: true },
                createElement(Text, { style: styles.footerBrand }, 'Taskboard'),
                createElement(
                    Text,
                    {
                        style: styles.footerText,
                        render: ({ pageNumber, totalPages }) =>
                            `Page ${pageNumber} of ${totalPages}`,
                    },
                ),
            ),
        ),
    );
}

export async function generateDocPdf(
    node: DocNode,
    updatedByName?: string,
): Promise<Buffer> {
    const { body, sourceLabel } = await resolveDocPdfContent(node);
    const element = createElement(DocPdfDocument, {
        node,
        updatedByName,
        body,
        sourceLabel,
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return renderToBuffer(element as any);
}

/** One-off PDF of a reviewed plain-language version; the text comes from the client and is never stored. */
export async function generatePlainLanguagePdf(
    node: DocNode,
    version: { title: string; summary?: string; content: string; glossary?: Array<{ term: string; meaning: string }> },
): Promise<Buffer> {
    const glossary = version.glossary?.length
        ? `\n\n## Key terms\n\n${version.glossary.map(g => `- ${g.term}: ${g.meaning}`).join('\n')}`
        : '';
    const element = createElement(DocPdfDocument, {
        node,
        body: version.content + glossary,
        title: version.title,
        summary: version.summary,
        metaLine: `Plain-language version of "${node.title}" · ${longDate(new Date())}`,
        sourceLabel: 'Rewritten with AI for non-technical readers and reviewed before download. The original document is the source of truth.',
        headerTag: 'Plain language',
        badges: ['plain language'],
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return renderToBuffer(element as any);
}
