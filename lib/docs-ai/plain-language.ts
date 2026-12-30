import { Type, createUserContent, type Schema } from '@google/genai';
import { thinkingConfigFor } from '@/lib/services/gemini-assistant.service';
import { AppError } from '@/lib/utils/errors';
import { docsModel, getDocsGemini } from './gemini';

/** Longer documents produce rewrites that run past the model's output limit. */
export const PLAIN_MAX_INPUT_CHARS = 60_000;
const TIMEOUT_MS = 100_000;
const MAX_OUTPUT_TOKENS = 32_768;
const THINKING_BUDGET = 1024;

export interface PlainLanguageInput {
    title: string;
    summary?: string;
    body: string;
}

export interface PlainLanguageCheck {
    /** Number, link or email in the rewrite that the original doesn't contain */
    value: string;
    context: string;
}

export interface PlainLanguageVersion {
    title: string;
    summary: string;
    content: string;
    glossary: Array<{ term: string; meaning: string }>;
    /** What was deliberately left out (code, credentials, unclear passages) */
    omitted: string[];
    checks: PlainLanguageCheck[];
}

export interface PlainRawOutput {
    title?: string;
    summary?: string;
    content?: string;
    glossary?: Array<{ term?: string; meaning?: string }>;
    omitted?: string[];
}

export type PlainModel = (prompt: string) => Promise<PlainRawOutput>;

const RULES = [
    'You rewrite internal technical documents into plain language for readers with no technical background — managers, clients, support and sales staff.',
    '',
    'FAITHFULNESS — this matters more than anything else:',
    '- Use only information that is in the ORIGINAL. Never add facts, numbers, names, dates, prices, steps, deadlines, promises, opinions or recommendations that are not there.',
    '- Copy every number, date, amount, percentage, name, product name, URL and email address exactly as the original writes it.',
    '- Keep the strength of every statement: "must" stays must, "may" stays may, "planned" stays planned. Do not make anything sound more certain, more finished or more urgent than the original does.',
    '- If you are not sure what a technical passage means, do not guess. Say in one sentence that the original contains technical details for the development team, and list it under omitted.',
    '- Do not add an introduction, conclusion, advice or next steps that the original does not have.',
    '',
    'PLAIN LANGUAGE:',
    '- Short sentences, everyday words, active voice. Address the reader directly where the original gives instructions.',
    '- When a technical term cannot be avoided, explain it in a few words the first time and add it to glossary. Only add glossary terms that appear in your rewrite.',
    '- Keep the original order and structure. Use "## " headings and "- " bullet lists. No tables, no code blocks, no images, no emojis, no bold or italics.',
    '- Replace code, commands, configuration and logs with one sentence about what they are for, but only when the original makes that clear; otherwise leave them out and note it under omitted.',
    '- Leave out passwords, API keys, tokens, secrets, connection strings and private credentials completely, and note under omitted that credentials were removed.',
    '- Write links as: link text (https://full-url).',
    '',
    'FIELDS:',
    '- title: plain title, at most 80 characters. Keep the original title if it is already plain.',
    '- summary: one or two sentences — what this document is about and who it is useful for — using only the original.',
    '- content: the full rewritten body in markdown, without the title.',
    '- glossary: the technical terms you kept, each with a short plain meaning.',
    '- omitted: short notes on anything left out. Empty if nothing was.',
].join('\n');

const RESPONSE_SCHEMA: Schema = {
    type: Type.OBJECT,
    properties: {
        title: { type: Type.STRING },
        summary: { type: Type.STRING },
        content: { type: Type.STRING },
        glossary: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: { term: { type: Type.STRING }, meaning: { type: Type.STRING } },
                required: ['term', 'meaning'],
            },
        },
        omitted: { type: Type.ARRAY, items: { type: Type.STRING } },
    },
    required: ['title', 'summary', 'content'],
};

async function callGemini(prompt: string): Promise<PlainRawOutput> {
    const ai = getDocsGemini();
    const model = docsModel();
    let response: Awaited<ReturnType<typeof ai.models.generateContent>>;
    try {
        response = await ai.models.generateContent({
            model,
            contents: [createUserContent(prompt)],
            config: {
                systemInstruction: RULES,
                responseMimeType: 'application/json',
                responseSchema: RESPONSE_SCHEMA,
                temperature: 0.1,
                maxOutputTokens: MAX_OUTPUT_TOKENS,
                abortSignal: AbortSignal.timeout(TIMEOUT_MS),
                ...thinkingConfigFor(model, THINKING_BUDGET),
            },
        });
    } catch (e) {
        if (e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')) {
            throw new AppError('The AI took too long to rewrite this document — try again', 504, 'PLAIN_TIMEOUT');
        }
        throw e;
    }
    const text = response.text?.trim();
    if (!text) throw new AppError('The AI returned an empty rewrite — try again', 502, 'PLAIN_EMPTY');
    try {
        return JSON.parse(text) as PlainRawOutput;
    } catch {
        if (response.candidates?.[0]?.finishReason === 'MAX_TOKENS') {
            throw new AppError('This document is too long to rewrite in one go — split it into smaller pages first', 422, 'PLAIN_TOO_LONG');
        }
        throw new AppError('The AI returned an unreadable rewrite — try again', 502, 'PLAIN_BAD_JSON');
    }
}

// ---------------------------------------------------------------------------
// Post-processing (deterministic — never trusts the model on these)
// ---------------------------------------------------------------------------

const EMOJI_RE = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}\u{20E3}]+[ \t]?/gu;

const KEEP_SYMBOLS_RE = /^[\u00A9\u00AE\u2122][ \t]?$/;

export function stripEmojis(s: string): string {
    return s
        .replace(EMOJI_RE, m => (KEEP_SYMBOLS_RE.test(m) ? m : ''))
        .replace(/(\S)[ \t]{2,}/g, '$1 ')
        .replace(/[ \t]+$/gm, '');
}

/** Code blocks, tables and emphasis don't belong in the plain version (and the PDF can't draw them). */
function tidyMarkdown(md: string): { text: string; removedCode: boolean } {
    let removedCode = false;
    const text = md
        .replace(/```[\s\S]*?(```|$)/g, () => {
            removedCode = true;
            return '';
        })
        .replace(/^\s*\|?\s*:?-{3,}.*$/gm, '')
        .replace(/^\s*\|(.+)\|\s*$/gm, (_, row: string) => `- ${row.split('|').map(c => c.trim()).filter(Boolean).join(' — ')}`)
        .replace(/\*\*(.+?)\*\*|__(.+?)__/g, (_, a?: string, b?: string) => a ?? b ?? '')
        .replace(/(^|[^*\w])\*(?!\s)([^*\n]+?)\*(?!\w)/g, '$1$2')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    return { text, removedCode };
}

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

const URL_RE = /https?:\/\/[^\s)>\]"']+/gi;
const EMAIL_RE = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const NUMBER_RE = /\d[\d,]*(?:\.\d+)?/g;

const cleanUrl = (u: string) => u.replace(/[.,;:!?]+$/, '').replace(/\/$/, '').toLowerCase();
const cleanNumber = (n: string) => n.replace(/,/g, '').replace(/\.$/, '');

function contextFor(text: string, index: number): string {
    const start = text.lastIndexOf('\n', index) + 1;
    const endNl = text.indexOf('\n', index);
    const line = text.slice(start, endNl === -1 ? undefined : endNl).replace(/^[#\-\s]+/, '').trim();
    return line.length > 160 ? `${line.slice(0, 159)}…` : line;
}

/**
 * Numbers, links and emails in the rewrite that never appear in the original —
 * the usual shape of a hallucinated detail. Shown to the user before download.
 */
export function findUnsupportedDetails(original: string, rewrite: string): PlainLanguageCheck[] {
    const origLower = original.toLowerCase();
    const origUrls = new Set((original.match(URL_RE) ?? []).map(cleanUrl));
    const origEmails = new Set((original.match(EMAIL_RE) ?? []).map(e => e.toLowerCase()));
    const origNumbers = new Set((original.match(NUMBER_RE) ?? []).map(cleanNumber));

    const checks: PlainLanguageCheck[] = [];
    const seen = new Set<string>();
    const flag = (value: string, index: number, text: string) => {
        if (seen.has(value)) return;
        seen.add(value);
        checks.push({ value, context: contextFor(text, index) });
    };

    // List numbering ("1. ") is formatting, not a fact.
    const text = rewrite.replace(/^(\s*)\d+[.)]\s/gm, '$1- ');
    const urlSpans: Array<[number, number]> = [];

    for (const m of text.matchAll(URL_RE)) {
        urlSpans.push([m.index, m.index + m[0].length]);
        const u = cleanUrl(m[0]);
        if (!origUrls.has(u) && !origLower.includes(u)) flag(m[0].replace(/[.,;:!?]+$/, ''), m.index, text);
    }
    for (const m of text.matchAll(EMAIL_RE)) {
        urlSpans.push([m.index, m.index + m[0].length]);
        if (!origEmails.has(m[0].toLowerCase())) flag(m[0], m.index, text);
    }
    const insideLink = (i: number) => urlSpans.some(([a, b]) => i >= a && i < b);
    for (const m of text.matchAll(NUMBER_RE)) {
        if (insideLink(m.index)) continue;
        const n = cleanNumber(m[0]);
        if (origNumbers.has(n)) continue;
        const asInt = Number(n);
        if (Number.isInteger(asInt) && asInt <= 12 && new RegExp(`\\b${NUMBER_WORDS[asInt]}\\b`).test(origLower)) continue;
        flag(m[0].replace(/[.,]$/, ''), m.index, text);
    }
    return checks.slice(0, 20);
}

// ---------------------------------------------------------------------------

export async function rewriteInPlainLanguage(input: PlainLanguageInput, callModel: PlainModel = callGemini): Promise<PlainLanguageVersion> {
    const body = input.body.trim();
    if (!body) throw new AppError('This document has no text to rewrite', 422, 'PLAIN_NO_TEXT');
    if (body.length > PLAIN_MAX_INPUT_CHARS) {
        throw new AppError(
            `This document is too long for a plain-language version (${body.length.toLocaleString()} characters, limit ${PLAIN_MAX_INPUT_CHARS.toLocaleString()}) — split it into smaller pages first`,
            422,
            'PLAIN_TOO_LONG',
        );
    }

    const prompt = [
        'Rewrite the ORIGINAL document below in plain language, following every rule.',
        '',
        `ORIGINAL TITLE: ${input.title}`,
        input.summary ? `ORIGINAL SUMMARY: ${input.summary}` : '',
        '',
        'ORIGINAL DOCUMENT:',
        '<<<',
        body,
        '>>>',
    ].join('\n');

    const raw = await callModel(prompt);
    const tidy = tidyMarkdown(stripEmojis(raw.content ?? ''));
    if (!tidy.text) throw new AppError('The AI returned an empty rewrite — try again', 502, 'PLAIN_EMPTY');

    const omitted = (raw.omitted ?? []).map(s => stripEmojis(s).trim()).filter(Boolean);
    if (tidy.removedCode && !omitted.some(o => /code|command|technical/i.test(o))) {
        omitted.push('Code samples were left out.');
    }
    const title = stripEmojis(raw.title ?? '').trim().slice(0, 140) || stripEmojis(input.title).trim();
    const summary = stripEmojis(raw.summary ?? '').trim().slice(0, 600);

    const rewriteLower = [title, summary, tidy.text].join('\n').toLowerCase();
    const glossary = (raw.glossary ?? [])
        .map(g => ({ term: stripEmojis(g.term ?? '').trim(), meaning: stripEmojis(g.meaning ?? '').trim() }))
        .filter(g => g.term && g.meaning && rewriteLower.includes(g.term.toLowerCase()))
        .slice(0, 40);
    const original = [input.title, input.summary ?? '', body].join('\n');

    return {
        title,
        summary,
        content: tidy.text,
        glossary,
        omitted: [...new Set(omitted)].slice(0, 20),
        checks: findUnsupportedDetails(original, [title, summary, tidy.text, ...glossary.map(g => `${g.term}: ${g.meaning}`)].join('\n')),
    };
}
