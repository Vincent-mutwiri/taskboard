// ---------------------------------------------------------------------------
// Docs writing guidance config
// Add an entry per section slug. Any slug not found falls back to
// `fallbackGuidance` — no errors, no hardcoding per component.
// ---------------------------------------------------------------------------

export type GuidanceEntry = {
    title: string;
    description: string;
    suggestedOutline: string[];
    doTips: string[];
    dontTips: string[];
};

export const docsGuidance: Record<string, GuidanceEntry> = {
    onboarding: {
        title: 'Writing an Onboarding doc',
        description: 'Help new users reach their first success quickly — account setup, first steps, and orientation.',
        suggestedOutline: [
            'Prerequisites (what the reader needs before starting)',
            'Step-by-step walkthrough (numbered, short steps)',
            'Expected outcome / success state',
            'Common pitfalls & how to resolve them',
            'Next steps / related guides',
        ],
        doTips: [
            'Number every action step — readers scan, not read',
            'Show screenshots or code snippets for each non-obvious step',
            'State the expected outcome at the end of each section',
            'Call out any role or permission requirements up front',
        ],
        dontTips: [
            'Don\'t assume prior knowledge — spell out every click',
            'Don\'t mix conceptual background into step-by-step sections',
            'Don\'t leave "TODO" placeholders in published docs',
        ],
    },

    architecture: {
        title: 'Writing an Architecture doc',
        description: 'Explain system design decisions, component relationships, and data flows for engineers.',
        suggestedOutline: [
            'Context & goals (why this architecture exists)',
            'High-level diagram (ASCII or linked image)',
            'Key components & their responsibilities',
            'Data flow / sequence diagram',
            'Design decisions & trade-offs',
            'Known limitations & future evolution',
        ],
        doTips: [
            'Lead with a diagram — a picture saves 500 words',
            'Explain *why* decisions were made, not just *what*',
            'Link to ADRs (Architecture Decision Records) when relevant',
            'Call out external dependencies and their versions',
        ],
        dontTips: [
            'Don\'t paste raw infrastructure code without prose context',
            'Don\'t omit the trade-off discussion — it\'s the most useful part',
            'Don\'t keep outdated diagrams — stale diagrams are worse than none',
        ],
    },

    authentication: {
        title: 'Writing an Authentication doc',
        description: 'Login flows, session management, roles, CSRF, and OAuth configuration.',
        suggestedOutline: [
            'Overview',
            'Flow diagram',
            'Request / response shape',
            'Error codes',
            'Example',
        ],
        doTips: [
            'Include a real request/response example',
            'Link related endpoints',
            'Note required scopes / roles',
            'Document token expiry and refresh behaviour',
        ],
        dontTips: [
            'Don\'t paste raw code without explaining params',
            'Don\'t skip error / edge cases',
            'Don\'t embed secrets or real tokens in examples',
        ],
    },

    'api-reference': {
        title: 'Writing an API Reference doc',
        description: 'Endpoint details, request/response schemas, auth requirements, and error codes.',
        suggestedOutline: [
            'Endpoint summary (method + path + one-line description)',
            'Authentication & required permissions',
            'Path / query / body parameters (table)',
            'Response schema with example',
            'Error responses (code + message + when it occurs)',
            'Code example (curl or SDK)',
        ],
        doTips: [
            'Document every parameter — name, type, required/optional, description',
            'Show a real successful response body, not a schema stub',
            'Include at least one curl example',
            'List every possible error code this endpoint can return',
        ],
        dontTips: [
            'Don\'t omit the auth requirements section',
            'Don\'t use ambiguous field names like "data" — be specific',
            'Don\'t skip pagination details for list endpoints',
        ],
    },

    components: {
        title: 'Writing a Components doc',
        description: 'UI component API, usage examples, props, variants, and accessibility notes.',
        suggestedOutline: [
            'Component purpose (1–2 sentences)',
            'Live usage example',
            'Props table (name · type · default · description)',
            'Variants / sizes / states',
            'Accessibility considerations',
            'Do\'s and Don\'ts usage patterns',
        ],
        doTips: [
            'Show the minimal usage example first, then advanced ones',
            'Document every prop — include the type and default value',
            'Note ARIA roles and keyboard behaviour',
            'Link to related components',
        ],
        dontTips: [
            'Don\'t skip accessibility — it\'s not optional',
            'Don\'t show only happy-path examples; show error / disabled states too',
            'Don\'t copy-paste the entire source file as "documentation"',
        ],
    },

    features: {
        title: 'Writing a Features doc',
        description: 'End-user feature guides — what it does, how to use it, configuration options.',
        suggestedOutline: [
            'Feature overview (what problem it solves)',
            'Enabling / accessing the feature',
            'Step-by-step usage walkthrough',
            'Configuration options',
            'Limitations & known issues',
            'Related features / further reading',
        ],
        doTips: [
            'Start with the user benefit, not the implementation detail',
            'Use screenshots for UI-heavy features',
            'Document every toggle/setting with its effect',
            'Include a "When to use this" vs "When not to" section for complex features',
        ],
        dontTips: [
            'Don\'t write from the developer\'s perspective — write for the end user',
            'Don\'t bury the main action in a wall of background text',
            'Don\'t skip the "limitations" section — users need to know the edges',
        ],
    },

    operations: {
        title: 'Writing an Operations doc',
        description: 'Deployment, monitoring, incident response, and runbooks for on-call engineers.',
        suggestedOutline: [
            'Service overview (owner, SLA, dependencies)',
            'Deployment procedure (step-by-step)',
            'Configuration & environment variables',
            'Health checks & monitoring dashboards',
            'Incident runbook (symptoms → diagnosis → fix)',
            'Rollback procedure',
        ],
        doTips: [
            'Write runbooks for the 3am brain — steps must be unambiguous',
            'Link to real dashboards and alert definitions',
            'Document rollback steps alongside every deployment step',
            'Keep the "owner" field current',
        ],
        dontTips: [
            'Don\'t rely on tribal knowledge — if it\'s not written, it doesn\'t exist',
            'Don\'t omit environment variable names and where they live',
            'Don\'t skip the "when to escalate" guidance in incident runbooks',
        ],
    },

    'best-practices': {
        title: 'Writing a Best Practices doc',
        description: 'Opinionated guidance, patterns to follow, and anti-patterns to avoid.',
        suggestedOutline: [
            'Why this guidance exists (motivation / context)',
            'Core principles (3–5 bullets)',
            'Recommended patterns with examples',
            'Anti-patterns to avoid with examples',
            'Quick reference / cheat sheet',
            'Further reading',
        ],
        doTips: [
            'Back every rule with a concrete reason — "do X because Y"',
            'Show good and bad code/config side-by-side',
            'Keep the list of rules short; ruthless curation beats completeness',
            'Date the document so readers know when it was last reviewed',
        ],
        dontTips: [
            'Don\'t list rules without rationale — they\'ll be ignored',
            'Don\'t mix prescriptive rules with vague suggestions in the same list',
            'Don\'t let best-practices docs go stale — schedule a review cadence',
        ],
    },
};

// ---------------------------------------------------------------------------
// Fallback — applies to every document with no matching section entry.
// Intentionally generic but genuinely useful: good writing principles that
// hold regardless of topic, section name, or context.
// ---------------------------------------------------------------------------
export const fallbackGuidance: GuidanceEntry = {
    title: 'Writing tips',
    description: 'General guidance for this document — applies to any doc, any section.',
    suggestedOutline: [
        'Purpose — one sentence on what this doc covers and who it\'s for',
        'Context — where this fits (linked features, related docs)',
        'Main content',
        'Example (if applicable)',
        'Related links',
    ],
    doTips: [
        'Say what the doc is for in the very first sentence',
        'Use headings someone can scan in 5 seconds',
        'Add at least one concrete example to ground abstract ideas',
        'Link out to related docs instead of duplicating content',
    ],
    dontTips: [
        'Don\'t leave placeholder or TODO text in a published doc',
        'Don\'t bury the important information several paragraphs in',
        'Don\'t skip a summary — readers decide in the first two lines whether to keep reading',
    ],
};
