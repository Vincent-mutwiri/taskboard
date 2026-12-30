import { GoogleGenAI } from '@google/genai';
import { defaultModel, getApiKeyFromEnv } from '@/lib/services/gemini-assistant.service';
import { AppError } from '@/lib/utils/errors';

export function docsModel(): string {
    return process.env.GEMINI_DOCS_MODEL?.trim() || defaultModel();
}

export function getDocsGemini(): GoogleGenAI {
    const apiKey = getApiKeyFromEnv();
    if (!apiKey) {
        throw new AppError('The AI is not configured (missing GEMINI_API_KEY)', 503, 'GEMINI_NOT_CONFIGURED');
    }
    return new GoogleGenAI({ apiKey });
}
