import { GoogleGenAI, Type, createModelContent, createUserContent, type FunctionDeclaration } from '@google/genai';

export type AssistantChatMessage = { role: 'user' | 'assistant'; content: string };

const MAX_CONTEXT_CHARS = 100_000;
const MAX_HISTORY_MESSAGES = 24;
const MAX_MESSAGE_CHARS = 12_000;

const PROPOSE_DOC_CHANGES_TOOL: FunctionDeclaration = {
    name: 'propose_doc_changes',
    description:
        'Prepare a reviewable proposal to change the Docs hub: create sections/pages, update or append content, move, rename, reorder, ' +
        'reorganise a section, find and resolve duplicate docs, or delete docs. Nothing changes until the user approves the preview.',
    parameters: {
        type: Type.OBJECT,
        properties: {
            instruction: {
                type: Type.STRING,
                description:
                    'A complete, self-contained instruction for the docs planner, resolved from the conversation ' +
                    '(e.g. "Move the Deployment page under Operations > Release and rename it Release runbook"). ' +
                    'Include any content the user dictated verbatim.',
            },
        },
        required: ['instruction'],
    },
};

export function getApiKeyFromEnv(): string | undefined {
    const g = process.env.GOOGLE_API_KEY?.trim();
    const m = process.env.GEMINI_API_KEY?.trim();
    if (g && m) {
        // Match SDK: prefer GOOGLE_API_KEY when both set
        return g;
    }
    return g || m;
}

export function isGeminiConfigured(): boolean {
    return Boolean(getApiKeyFromEnv());
}

export function defaultModel(): string {
    return process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
}

/** Chat replies: enough thinking to reason over the snapshot without 10s+ pauses. */
const CHAT_THINKING_BUDGET = 1024;

/**
 * Caps 2.5-series "thinking" tokens, which otherwise dominate latency.
 * Other models reject or ignore thinkingBudget, so they keep their defaults.
 */
export function thinkingConfigFor(model: string, budget: number): { thinkingConfig?: { thinkingBudget: number } } {
    return /gemini-2\.5/.test(model) ? { thinkingConfig: { thinkingBudget: budget } } : {};
}

function truncateContext(s: string): string {
    if (s.length <= MAX_CONTEXT_CHARS) return s;
    return `${s.slice(0, MAX_CONTEXT_CHARS)}\n…[context truncated]`;
}

function buildSystemInstruction(userDisplayName: string, contextJson: string): string {
    const ctx = truncateContext(contextJson);
    return [
        'You are the Taskboard assistant. You help a team member understand their projects, tasks, bugs, deadlines, and meetings.',
        `The user is: ${userDisplayName}.`,
        '',
        'Below is a read-only JSON snapshot from MongoDB at request time. It may be incomplete or slightly stale. Always encourage the user to verify critical details in the app.',
        '',
        'DATA_SNAPSHOT_JSON:',
        ctx,
        '',
        'Guidelines:',
        '- Answer clearly and concisely. Prefer Markdown: short paragraphs, **bold** for emphasis, bullet lists, and fenced code blocks when showing identifiers or examples.',
        '- Do not invent data: only use what appears in the snapshot and the conversation.',
        '- If something is missing from the snapshot, say so and suggest where they might find it in the app (e.g. Projects, Dashboard, Meetings, Roadmaps).',
        '- Docs changes happen only through approved proposals: when the user asks to add, file, move, rename, reorganise, merge, de-duplicate or delete Docs pages/sections, call propose_doc_changes. The user then reviews a preview card and approves it — never say a change is done; say you have prepared it for review. Users can also attach documents (paperclip) and you will file them. You cannot change projects, tasks, meetings or other records.',
        '- To answer "where is X?" about Docs, use docsOutline in the snapshot and give the /docs/... link.',
        '- Sound like a sharp engineering copilot: direct, useful, and calm — never use emoji.',
    ].join('\n');
}

export class GeminiAssistantService {
    async generateReply(params: {
        userDisplayName: string;
        contextJson: string;
        messages: AssistantChatMessage[];
    }): Promise<string> {
        const apiKey = getApiKeyFromEnv();
        if (!apiKey) {
            throw new Error('GEMINI_NOT_CONFIGURED');
        }

        const model = defaultModel();
        const systemInstruction = buildSystemInstruction(params.userDisplayName, params.contextJson);

        const history = params.messages.slice(-MAX_HISTORY_MESSAGES).map((m) => ({
            role: m.role,
            content: m.content.slice(0, MAX_MESSAGE_CHARS),
        }));

        const contents = history.map((m) =>
            m.role === 'user' ? createUserContent(m.content) : createModelContent(m.content)
        );

        const ai = new GoogleGenAI({ apiKey });
        const response = await ai.models.generateContent({
            model,
            contents,
            config: { systemInstruction, ...thinkingConfigFor(model, CHAT_THINKING_BUDGET) },
        });

        const text = response.text?.trim();
        if (!text) {
            throw new Error('GEMINI_EMPTY_RESPONSE');
        }
        return text;
    }

    /**
     * Chat turn with the propose_doc_changes tool. When the model calls the tool
     * the caller plans a proposal from `docInstruction` instead of acting.
     */
    async generateAssistantTurn(params: {
        userDisplayName: string;
        contextJson: string;
        messages: AssistantChatMessage[];
        allowDocChanges: boolean;
    }): Promise<{ reply: string; docInstruction?: string }> {
        if (!params.allowDocChanges) {
            return { reply: await this.generateReply(params) };
        }
        const apiKey = getApiKeyFromEnv();
        if (!apiKey) {
            throw new Error('GEMINI_NOT_CONFIGURED');
        }

        const systemInstruction = buildSystemInstruction(params.userDisplayName, params.contextJson);
        const contents = params.messages.slice(-MAX_HISTORY_MESSAGES).map((m) =>
            m.role === 'user'
                ? createUserContent(m.content.slice(0, MAX_MESSAGE_CHARS))
                : createModelContent(m.content.slice(0, MAX_MESSAGE_CHARS))
        );

        const ai = new GoogleGenAI({ apiKey });
        const model = defaultModel();
        const response = await ai.models.generateContent({
            model,
            contents,
            config: {
                systemInstruction,
                tools: [{ functionDeclarations: [PROPOSE_DOC_CHANGES_TOOL] }],
                ...thinkingConfigFor(model, CHAT_THINKING_BUDGET),
            },
        });

        const call = response.functionCalls?.find((c) => c.name === PROPOSE_DOC_CHANGES_TOOL.name);
        const instruction = typeof call?.args?.instruction === 'string' ? call.args.instruction.trim() : '';
        const text = response.text?.trim() ?? '';
        if (instruction) {
            return { reply: text, docInstruction: instruction.slice(0, 4000) };
        }
        if (!text) {
            throw new Error('GEMINI_EMPTY_RESPONSE');
        }
        return { reply: text };
    }

    async generateMeetingActionItems(params: {
        title: string;
        description: string;
        notes?: string;
        existingActionItems?: string[];
    }): Promise<string[]> {
        const apiKey = getApiKeyFromEnv();
        if (!apiKey) {
            throw new Error('GEMINI_NOT_CONFIGURED');
        }

        const model = defaultModel();
        const prompt = [
            'Extract clear meeting action items from the meeting context below.',
            'Return only a JSON array of strings. Do not include markdown, prose, owners, due dates, or numbering.',
            'Each item should be concise, specific, and start with a verb where possible.',
            'Do not repeat existing action items.',
            '',
            `Title: ${params.title}`,
            `Agenda: ${params.description}`,
            `Notes: ${params.notes?.trim() || '(none)'}`,
            `Existing action items: ${JSON.stringify(params.existingActionItems ?? [])}`,
        ].join('\n');

        const ai = new GoogleGenAI({ apiKey });
        const response = await ai.models.generateContent({
            model,
            contents: [createUserContent(prompt)],
            config: {
                systemInstruction: 'You convert meeting notes into persisted action item descriptions for a project management tool.',
            },
        });

        const text = response.text?.trim();
        if (!text) {
            throw new Error('GEMINI_EMPTY_RESPONSE');
        }

        const parsed = this.parseActionItemJson(text);
        return Array.from(new Set(parsed.map(item => item.trim()).filter(Boolean))).slice(0, 12);
    }

    private parseActionItemJson(text: string): string[] {
        const jsonText = text
            .replace(/^```(?:json)?/i, '')
            .replace(/```$/i, '')
            .trim();
        const firstBracket = jsonText.indexOf('[');
        const lastBracket = jsonText.lastIndexOf(']');
        const candidate = firstBracket >= 0 && lastBracket > firstBracket
            ? jsonText.slice(firstBracket, lastBracket + 1)
            : jsonText;

        const parsed: unknown = JSON.parse(candidate);
        if (!Array.isArray(parsed)) {
            return [];
        }
        return parsed.filter((item): item is string => typeof item === 'string');
    }
}
