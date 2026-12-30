import { createPartFromBase64, createPartFromText, createPartFromUri, createUserContent } from '@google/genai';
import mammoth from 'mammoth';
import TurndownService from 'turndown';
import { docsModel, getDocsGemini } from './gemini';
import { AppError } from '@/lib/utils/errors';
import { MAX_INTAKE_FILE_BYTES } from './constants';

export interface IncomingFile {
    name: string;
    type: string;
    size: number;
    buffer: Buffer;
}

export interface ExtractedDoc {
    fileName: string;
    mediaType: string;
    fileSize: number;
    markdown: string;
    extractedBy: 'text' | 'html' | 'docx' | 'gemini';
    suggestedTitle: string;
    warnings: string[];
}

/** Uploads an embedded image (e.g. from a .docx) and returns its public URL. */
export type ImageUploader = (image: { buffer: Buffer; contentType: string; name: string }) => Promise<string>;

export { MAX_INTAKE_FILE_BYTES };
/** Inline-data requests to Gemini are capped around 20MB; above that use the Files API. */
const GEMINI_INLINE_LIMIT = 15 * 1024 * 1024;
const MAX_EMBEDDED_IMAGES = 25;

const CODE_LANGS: Record<string, string> = {
    json: 'json', xml: 'xml', yml: 'yaml', yaml: 'yaml', toml: 'toml', ini: 'ini', sql: 'sql', sh: 'bash',
    py: 'python', js: 'javascript', ts: 'typescript', jsx: 'jsx', tsx: 'tsx', css: 'css', java: 'java',
    c: 'c', cpp: 'cpp', h: 'c', go: 'go', rs: 'rust', php: 'php', rb: 'ruby', log: 'text', csv: 'csv',
};
const PLAIN_TEXT_EXTS = new Set(['md', 'markdown', 'mdx', 'txt', 'text', 'rst']);
const HTML_EXTS = new Set(['html', 'htm']);
const GEMINI_MIME: Record<string, string> = {
    pdf: 'application/pdf',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    gif: 'image/gif',
    heic: 'image/heic',
};

export const SUPPORTED_INTAKE_EXTENSIONS = [
    ...PLAIN_TEXT_EXTS, ...HTML_EXTS, 'docx', ...Object.keys(GEMINI_MIME), ...Object.keys(CODE_LANGS),
].map(e => `.${e}`);

function extOf(name: string): string {
    const m = /\.([a-z0-9]+)$/i.exec(name);
    return m ? m[1].toLowerCase() : '';
}

function titleFromFileName(name: string): string {
    const base = name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
    return base ? base.charAt(0).toUpperCase() + base.slice(1) : 'Untitled document';
}

function firstHeading(markdown: string): string | null {
    const m = /^#{1,2}\s+(.+?)\s*#*\s*$/m.exec(markdown);
    return m ? m[1].replace(/[*_`]/g, '').trim().slice(0, 140) : null;
}

export function cleanMarkdown(md: string): string {
    return md
        .replace(/\r\n?/g, '\n')
        .replace(/\u00a0/g, ' ')
        .replace(/!\[[^\]]*\]\(\s*\)/g, '')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

function createTurndown(): TurndownService {
    const td = new TurndownService({
        headingStyle: 'atx',
        codeBlockStyle: 'fenced',
        bulletListMarker: '-',
        emDelimiter: '_',
    });
    td.remove(['script', 'style', 'noscript', 'iframe']);

    td.addRule('dropEmptyImages', {
        filter: node => node.nodeName === 'IMG' && !(node as HTMLImageElement).getAttribute('src'),
        replacement: () => '',
    });

    // GFM pipe tables (turndown's core flattens tables to plain text).
    td.addRule('tableCell', {
        filter: ['th', 'td'],
        replacement: content => ` ${content.replace(/\n+/g, ' ').replace(/\|/g, '\\|').trim()} |`,
    });
    td.addRule('tableRow', {
        filter: 'tr',
        replacement: (content, node) => {
            const row = `|${content}\n`;
            let table: Node | null = node.parentNode;
            while (table && table.nodeName !== 'TABLE') table = table.parentNode;
            const isFirstRow = !!table && (table as HTMLElement).querySelector('tr') === node;
            if (!isFirstRow) return row;
            const cells = (node as HTMLElement).children.length || 1;
            return `${row}|${' --- |'.repeat(cells)}\n`;
        },
    });
    td.addRule('table', {
        filter: 'table',
        replacement: content => `\n\n${content.trim()}\n\n`,
    });
    td.addRule('tableSections', {
        filter: ['thead', 'tbody', 'tfoot'],
        replacement: content => content,
    });
    return td;
}

export function htmlToMarkdown(html: string): string {
    return cleanMarkdown(createTurndown().turndown(html));
}

async function docxToMarkdown(file: IncomingFile, uploadImage?: ImageUploader): Promise<{ markdown: string; warnings: string[] }> {
    const warnings: string[] = [];
    let imageCount = 0;
    const convertImage = mammoth.images.imgElement(async image => {
        imageCount++;
        if (!uploadImage || imageCount > MAX_EMBEDDED_IMAGES) return { src: '' };
        try {
            const buffer = await image.readAsBuffer();
            const ext = image.contentType.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
            const src = await uploadImage({
                buffer,
                contentType: image.contentType,
                name: `${file.name.replace(/\.[^.]+$/, '')}-image-${imageCount}.${ext}`,
            });
            return { src };
        } catch {
            return { src: '' };
        }
    });

    const result = await mammoth.convertToHtml({ buffer: file.buffer }, { convertImage, ignoreEmptyParagraphs: true });
    if (imageCount > MAX_EMBEDDED_IMAGES) {
        warnings.push(`${file.name}: only the first ${MAX_EMBEDDED_IMAGES} embedded images were kept`);
    } else if (imageCount > 0 && !uploadImage) {
        warnings.push(`${file.name}: embedded images were not kept`);
    }
    return { markdown: htmlToMarkdown(result.value), warnings };
}

const GEMINI_EXTRACT_PROMPT = [
    'Convert this document into clean GitHub-flavoured Markdown for an internal documentation site.',
    'Rules:',
    '- Preserve ALL substantive text, in the original order. Do not summarise, translate, or add commentary.',
    '- Use #/##/### headings that mirror the document structure; use lists, tables and fenced code blocks where the source has them.',
    '- Drop page numbers, running headers/footers and watermarks.',
    '- For images/diagrams/screenshots, describe the visible content briefly in italics, e.g. _Diagram: request flow from client to API_.',
    '- If the file is a photo or screenshot of text, transcribe the text.',
    'Return only the Markdown, with no surrounding code fence.',
].join('\n');

async function geminiToMarkdown(file: IncomingFile, mimeType: string): Promise<string> {
    const ai = getDocsGemini();
    let filePart;
    if (file.buffer.byteLength <= GEMINI_INLINE_LIMIT) {
        filePart = createPartFromBase64(file.buffer.toString('base64'), mimeType);
    } else {
        const uploaded = await ai.files.upload({
            file: new Blob([new Uint8Array(file.buffer)], { type: mimeType }),
            config: { mimeType, displayName: file.name },
        });
        if (!uploaded.uri) throw new AppError(`Could not send ${file.name} to the AI`, 502, 'EXTRACT_FAILED');
        filePart = createPartFromUri(uploaded.uri, uploaded.mimeType || mimeType);
    }

    const response = await ai.models.generateContent({
        model: docsModel(),
        contents: [createUserContent([filePart, createPartFromText(GEMINI_EXTRACT_PROMPT)])],
        config: { temperature: 0.1 },
    });
    const text = response.text?.trim() ?? '';
    return cleanMarkdown(text.replace(/^```(?:markdown|md)?\s*\n/i, '').replace(/\n```\s*$/i, ''));
}

/**
 * Turn an uploaded file into markdown. Throws AppError with a user-facing
 * message for unsupported or unreadable files.
 */
export async function extractDocument(file: IncomingFile, uploadImage?: ImageUploader): Promise<ExtractedDoc> {
    if (file.size === 0 || file.buffer.byteLength === 0) {
        throw new AppError(`${file.name} is empty`, 400, 'EXTRACT_EMPTY');
    }
    if (file.size > MAX_INTAKE_FILE_BYTES) {
        throw new AppError(`${file.name} is larger than ${MAX_INTAKE_FILE_BYTES / 1024 / 1024}MB`, 413, 'EXTRACT_TOO_LARGE');
    }

    const ext = extOf(file.name);
    const base = { fileName: file.name, mediaType: file.type || 'application/octet-stream', fileSize: file.size };
    let markdown: string;
    let extractedBy: ExtractedDoc['extractedBy'];
    const warnings: string[] = [];

    if (PLAIN_TEXT_EXTS.has(ext)) {
        markdown = cleanMarkdown(file.buffer.toString('utf8'));
        extractedBy = 'text';
    } else if (HTML_EXTS.has(ext)) {
        markdown = htmlToMarkdown(file.buffer.toString('utf8'));
        extractedBy = 'html';
    } else if (ext === 'docx') {
        const out = await docxToMarkdown(file, uploadImage);
        markdown = out.markdown;
        warnings.push(...out.warnings);
        extractedBy = 'docx';
    } else if (GEMINI_MIME[ext]) {
        markdown = await geminiToMarkdown(file, GEMINI_MIME[ext]);
        extractedBy = 'gemini';
    } else if (CODE_LANGS[ext]) {
        const text = file.buffer.toString('utf8').replace(/\r\n?/g, '\n').trimEnd();
        markdown = `\`\`\`${CODE_LANGS[ext]}\n${text}\n\`\`\``;
        extractedBy = 'text';
    } else if (ext === 'doc' || ext === 'ppt' || ext === 'pptx' || ext === 'xls' || ext === 'xlsx') {
        throw new AppError(
            `${file.name}: .${ext} files can't be read yet — save it as PDF or DOCX and upload again`,
            415,
            'EXTRACT_UNSUPPORTED',
        );
    } else {
        throw new AppError(`${file.name}: unsupported file type`, 415, 'EXTRACT_UNSUPPORTED');
    }

    if (!markdown.trim()) {
        throw new AppError(`${file.name}: no readable text was found`, 422, 'EXTRACT_EMPTY');
    }

    return {
        ...base,
        markdown,
        extractedBy,
        suggestedTitle: firstHeading(markdown) ?? titleFromFileName(file.name),
        warnings,
    };
}

/** Plain-text/markdown pasted straight into the chat. */
export function extractFromText(text: string, title?: string): ExtractedDoc {
    const markdown = cleanMarkdown(text);
    return {
        fileName: 'pasted-text.md',
        mediaType: 'text/markdown',
        fileSize: Buffer.byteLength(markdown),
        markdown,
        extractedBy: 'text',
        suggestedTitle: title?.trim() || firstHeading(markdown) || 'Untitled document',
        warnings: [],
    };
}
