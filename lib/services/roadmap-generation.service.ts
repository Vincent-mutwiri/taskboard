import { GoogleGenAI, createUserContent } from '@google/genai';
import { RoadmapRepository } from '@/lib/db/repositories/roadmap.repository';
import { buildRoadmapGenerationContext } from '@/lib/assistant/build-roadmap-context';
import {
    ROADMAP_GENERATION_SYSTEM_PROMPT,
    buildRoadmapGenerationPrompt,
    buildRoadmapRegenerationPrompt,
} from '@/lib/prompts/roadmap-generation';
import type { Roadmap, RoadmapPhase } from '@/lib/types/roadmap.types';

function getApiKey(): string | undefined {
    const g = process.env.GOOGLE_API_KEY?.trim();
    const m = process.env.GEMINI_API_KEY?.trim();
    if (g && m) return g;
    return g || m;
}

function defaultModel(): string {
    return process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
}

function sleep(ms: number): Promise<void> {
    return new Promise(r => setTimeout(r, ms));
}

/**
 * Strip markdown code fences and extract the first top-level JSON object.
 */
function extractJson(text: string): string {
    const cleaned = text
        .replace(/^```(?:json)?/im, '')
        .replace(/```$/im, '')
        .trim();

    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
        return cleaned.slice(firstBrace, lastBrace + 1);
    }
    return cleaned;
}

/**
 * Validates that the parsed JSON has the minimum required structure.
 * Throws with a descriptive message if invalid.
 */
function validateRoadmapShape(parsed: unknown): asserts parsed is { title: string; description: string; phases: RoadmapPhase[] } {
    if (!parsed || typeof parsed !== 'object') {
        throw new Error('AI returned non-object response');
    }
    const obj = parsed as Record<string, unknown>;
    if (typeof obj.title !== 'string' || !obj.title) {
        throw new Error('AI response missing title');
    }
    if (!Array.isArray(obj.phases)) {
        throw new Error('AI response missing phases array');
    }
}

export class RoadmapGenerationService {
    private roadmapRepository = new RoadmapRepository();

    /**
     * Generates a new roadmap from a feature description using Gemini.
     * Context (projects, team, tech stack) is automatically built from the DB.
     */
    async generateRoadmap(input: {
        featureDescription: string;
        userId: string;
        title?: string;
        additionalContext?: string;
    }): Promise<Roadmap> {
        const apiKey = getApiKey();
        if (!apiKey) throw new Error('GEMINI_NOT_CONFIGURED');

        const contextJson = await buildRoadmapGenerationContext(
            input.userId,
            input.featureDescription
        );

        const userPrompt = buildRoadmapGenerationPrompt({
            featureDescription: input.featureDescription,
            contextJson,
            title: input.title,
            additionalContext: input.additionalContext,
        });

        const aiResponse = await this.callGeminiWithRetry(apiKey, userPrompt);
        const parsed = JSON.parse(extractJson(aiResponse));
        validateRoadmapShape(parsed);

        const roadmap = await this.roadmapRepository.create({
            title: input.title ?? parsed.title,
            description: parsed.description,
            featureDescription: input.featureDescription,
            phases: parsed.phases,
            createdByUserId: input.userId,
            status: 'draft',
            tags: [],
        });

        return roadmap;
    }

    /**
     * Regenerates an existing roadmap incorporating user feedback.
     * Existing linked task references (linkedTaskIds) are preserved for
     * tasks whose IDs survive the regeneration; orphaned references are
     * surfaced in the `orphanedTaskIds` field of the returned roadmap
     * (stored in tags as `orphan:<id>` markers for the UI to surface).
     */
    async regenerateWithFeedback(
        roadmapId: string,
        userFeedback: string,
        userId: string
    ): Promise<Roadmap> {
        const apiKey = getApiKey();
        if (!apiKey) throw new Error('GEMINI_NOT_CONFIGURED');

        const existing = await this.roadmapRepository.findById(roadmapId);
        if (!existing) throw new Error('Roadmap not found');

        const contextJson = await buildRoadmapGenerationContext(
            userId,
            existing.featureDescription
        );

        // Build a map of existing task IDs → linkedTaskIds for preservation
        const existingLinkedMap = new Map<string, string[]>();
        for (const phase of existing.phases) {
            for (const milestone of phase.milestones) {
                for (const task of milestone.tasks) {
                    if (task.linkedTaskIds.length > 0) {
                        existingLinkedMap.set(task.id, task.linkedTaskIds);
                    }
                }
            }
        }

        const existingRoadmapJson = JSON.stringify({
            title: existing.title,
            description: existing.description,
            phases: existing.phases,
        });

        const userPrompt = buildRoadmapRegenerationPrompt({
            featureDescription: existing.featureDescription,
            existingRoadmapJson,
            userFeedback,
            contextJson,
        });

        const aiResponse = await this.callGeminiWithRetry(apiKey, userPrompt);
        const parsed = JSON.parse(extractJson(aiResponse));
        validateRoadmapShape(parsed);

        // Re-attach linkedTaskIds where task IDs were preserved
        const newTaskIds = new Set<string>();
        for (const phase of parsed.phases as RoadmapPhase[]) {
            for (const milestone of phase.milestones) {
                for (const task of milestone.tasks) {
                    newTaskIds.add(task.id);
                    const previousLinks = existingLinkedMap.get(task.id);
                    if (previousLinks) {
                        task.linkedTaskIds = previousLinks;
                    } else {
                        task.linkedTaskIds = task.linkedTaskIds ?? [];
                    }
                }
            }
        }

        // Detect orphaned linked tasks (task IDs that had links but are gone)
        const orphanedTaskIds: string[] = [];
        for (const [taskId] of existingLinkedMap) {
            if (!newTaskIds.has(taskId)) {
                orphanedTaskIds.push(taskId);
            }
        }

        // Store orphan markers as tags so the UI can surface them
        const existingTags = existing.tags.filter(t => !t.startsWith('orphan:'));
        const orphanTags = orphanedTaskIds.map(id => `orphan:${id}`);

        const updatedRoadmap = await this.roadmapRepository.update(roadmapId, {
            title: parsed.title,
            description: parsed.description,
            phases: parsed.phases,
            tags: [...existingTags, ...orphanTags],
        });

        if (!updatedRoadmap) throw new Error('Failed to update roadmap after regeneration');
        return updatedRoadmap;
    }

    // ─── Private helpers ────────────────────────────────────────────────────────

    private async callGeminiWithRetry(apiKey: string, userPrompt: string, maxRetries = 2): Promise<string> {
        const ai = new GoogleGenAI({ apiKey });
        const model = defaultModel();

        for (let attempt = 0; attempt <= maxRetries; attempt++) {
            try {
                const response = await ai.models.generateContent({
                    model,
                    contents: [createUserContent(userPrompt)],
                    config: {
                        systemInstruction: ROADMAP_GENERATION_SYSTEM_PROMPT,
                    },
                });

                const text = response.text?.trim();
                if (!text) throw new Error('GEMINI_EMPTY_RESPONSE');
                return text;
            } catch (err) {
                if (attempt < maxRetries && this.isRetryable(err)) {
                    await sleep(500 * 2 ** attempt);
                    continue;
                }
                throw err;
            }
        }

        throw new Error('Gemini generation failed after retries');
    }

    private isRetryable(err: unknown): boolean {
        const msg = err instanceof Error ? err.message : String(err);
        return /timeout|rate.?limit|503|UNAVAILABLE/i.test(msg);
    }
}
