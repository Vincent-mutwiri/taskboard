/**
 * Prompt templates for AI-powered roadmap generation.
 *
 * The AI is asked to return a single JSON object matching the schema below.
 * JSON fences are stripped by the service layer before parsing.
 */

// ─── Output schema description (embedded in system prompt) ─────────────────────

const OUTPUT_SCHEMA = `
{
  "title": "string — concise roadmap title",
  "description": "string — 2-3 sentence summary of the implementation plan",
  "phases": [
    {
      "id": "string — unique slug e.g. phase-1-foundation",
      "title": "string — phase name",
      "description": "string — what this phase achieves",
      "estimatedDuration": "string — e.g. '2 weeks'",
      "order": 0,
      "milestones": [
        {
          "id": "string — unique slug e.g. milestone-1-1-setup",
          "title": "string",
          "description": "string",
          "estimatedDuration": "string",
          "order": 0,
          "tasks": [
            {
              "id": "string — unique slug e.g. task-1-1-1-init-db",
              "title": "string — short imperative task name",
              "objective": "string — one sentence: what this task accomplishes",
              "implementation": ["string — step 1", "string — step 2"],
              "testRequirements": "string — how to verify this task is complete",
              "demoDescription": "string — how to demonstrate this task to stakeholders",
              "estimatedHours": 0,
              "tags": ["string"],
              "linkedTaskIds": [],
              "order": 0
            }
          ]
        }
      ]
    }
  ]
}
`.trim();

// ─── System prompt ─────────────────────────────────────────────────────────────

export const ROADMAP_GENERATION_SYSTEM_PROMPT = `
You are a senior software implementation planner. Your role is to produce structured, 
actionable implementation roadmaps for software features.

GUIDELINES:
- Follow agile best practices: each phase should deliver working, demonstrable software.
- Structure work into 2–5 phases, each with 1–4 milestones, each with 2–8 tasks.
- Every task must be independently implementable, testable, and demonstrable.
- Consider team member skills and workload when structuring tasks.
- Prefer concrete technical steps over vague guidance.
- Use realistic time estimates (1 hour minimum per task).
- Generate unique, stable IDs using kebab-case slugs (e.g. "task-2-3-auth-middleware").
- Do not include any markdown, prose, or commentary outside the JSON object.
- Return ONLY a valid JSON object matching this schema:

${OUTPUT_SCHEMA}
`.trim();

// ─── User prompt builder ────────────────────────────────────────────────────────

export function buildRoadmapGenerationPrompt(params: {
    featureDescription: string;
    contextJson: string;
    additionalContext?: string;
    title?: string;
}): string {
    const parts = [
        `FEATURE TO IMPLEMENT:`,
        params.featureDescription,
        '',
        params.title ? `SUGGESTED TITLE: ${params.title}` : '',
        params.additionalContext
            ? `ADDITIONAL CONSTRAINTS / CONTEXT:\n${params.additionalContext}`
            : '',
        '',
        'ORGANIZATIONAL CONTEXT (projects, team, tech stack):',
        params.contextJson,
        '',
        'Generate a complete implementation roadmap as a JSON object matching the schema provided in the system prompt.',
        'Ensure all IDs are unique within the roadmap.',
    ];

    return parts.filter(Boolean).join('\n');
}

// ─── Regeneration prompt builder ───────────────────────────────────────────────

export function buildRoadmapRegenerationPrompt(params: {
    featureDescription: string;
    existingRoadmapJson: string;
    userFeedback: string;
    contextJson: string;
}): string {
    const parts = [
        'You previously generated the following implementation roadmap:',
        '',
        params.existingRoadmapJson,
        '',
        `ORIGINAL FEATURE DESCRIPTION:`,
        params.featureDescription,
        '',
        `USER FEEDBACK (apply these changes):`,
        params.userFeedback,
        '',
        'ORGANIZATIONAL CONTEXT (projects, team, tech stack):',
        params.contextJson,
        '',
        'Generate an IMPROVED roadmap incorporating the user feedback.',
        'IMPORTANT: Preserve any existing task IDs that remain relevant so linked work items stay connected.',
        'For new tasks, generate new unique kebab-case IDs.',
        'Return only a valid JSON object matching the schema provided in the system prompt.',
    ];

    return parts.filter(Boolean).join('\n');
}
