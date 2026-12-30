// ---------------------------------------------------------------------------
// Seed tree for the documentation system.
// 8 root sections modelled on the docs pattern.
// ---------------------------------------------------------------------------

export interface SeedNode {
    title: string;
    slug: string;
    nodeType?: string;
    status?: string;
    productArea?: string;
    summary?: string;
    content?: string;
    order: number;
    children?: SeedNode[];
}

export const SEED_TREE: SeedNode[] = [
    // ── 1. ONBOARDING ──────────────────────────────────────────────────
    {
        title: 'Onboarding',
        slug: 'onboarding',
        nodeType: 'section',
        status: 'stable',
        productArea: 'Onboarding',
        summary: 'Get set up and productive. Local environment, first run, and orientation.',
        order: 0,
        content: '# Onboarding\n\nWelcome to the platform docs. Follow this path to go from zero to fully set up.',
        children: [
            {
                title: 'Introduction',
                slug: 'introduction',
                nodeType: 'page',
                status: 'stable',
                summary: 'Platform overview, tech stack, and team orientation.',
                order: 0,
                content: '# Introduction\n\nThis is an internal project management platform built for teams to plan, track, and document their work.\n\n## Tech Stack\n\n- **Next.js 16** — App Router, React Server Components\n- **MongoDB** — Primary database via custom repository pattern\n- **Iron Session** — Cookie-based authentication\n- **Tailwind CSS** — Styling\n- **AWS S3** — File and image uploads\n- **SMTP** — Email delivery\n\n## Key Concepts\n\n- **Projects** — Top-level containers for work. Projects have items, sub-projects, members, and docs.\n- **Items** — Tasks, bugs, or features within a project.\n- **Docs** — This documentation system. Sections → Pages → Content.\n- **People** — User directory with roles and permissions.',
            },
            {
                title: 'Local Setup',
                slug: 'local-setup',
                nodeType: 'page',
                status: 'stable',
                summary: 'Clone, install, configure and run the dev server.',
                order: 1,
                content: '# Local Development Setup\n\n## Prerequisites\n\n- **Node.js 20+**\n- **pnpm** (preferred) or npm\n- **MongoDB** — local or Atlas connection\n- **Git**\n\n## Steps\n\n```bash\n# 1. Clone the repo\ngit clone <repo-url>\ncd ProjectManagement\n\n# 2. Install dependencies\npnpm install\n\n# 3. Copy environment file\ncp .env.example .env.local\n# Edit .env.local with your values\n\n# 4. Start the dev server\npnpm dev\n# → http://localhost:3000\n```\n\n## First login\n\nThe first user to register becomes an admin. Use `/login` to sign in.',
            },
            {
                title: 'Environment Variables',
                slug: 'environment-variables',
                nodeType: 'page',
                status: 'stable',
                summary: 'All required and optional environment variables with descriptions.',
                order: 2,
                content: '# Environment Variables\n\nAll values go in `.env.local` (never committed to git).\n\n## Required\n\n```bash\n# Database\nMONGODB_URI=mongodb+srv://...\nMONGODB_DB=your-db-name\n\n# Auth\nNEXTAUTH_URL=http://localhost:3000\nNEXTAUTH_SECRET=generate-with-openssl-rand-base64-32\n\n# Google OAuth (optional)\nGOOGLE_CLIENT_ID=\nGOOGLE_CLIENT_SECRET=\n\n# CSRF\nCSRF_SECRET=generate-with-openssl-rand-base64-32\n```\n\n## Optional\n\n```bash\n# File uploads\nAWS_ACCESS_KEY_ID=\nAWS_SECRET_ACCESS_KEY=\nAWS_REGION=af-south-1\nAWS_S3_BUCKET=\n\n# Email\nSMTP_HOST=\nSMTP_PORT=587\nSMTP_USER=\nSMTP_PASS=\n\n# Timezone\nAPP_TIME_ZONE=Africa/Nairobi\n```',
            },
        ],
    },

    // ── 2. ARCHITECTURE ────────────────────────────────────────────────
    {
        title: 'Architecture',
        slug: 'architecture',
        nodeType: 'section',
        status: 'stable',
        productArea: 'Engineering',
        summary: 'System design, folder structure, data layer, and key patterns.',
        order: 1,
        content: '# Architecture\n\nOverview of the platform\'s structure and design decisions.',
        children: [
            {
                title: 'Folder Structure',
                slug: 'folder-structure',
                nodeType: 'page',
                status: 'stable',
                summary: 'Top-level directory layout and what lives where.',
                order: 0,
                content: '# Folder Structure\n\n```\napp/\n  (auth)/           # Login / unauthenticated routes\n  (dashboard)/      # Authenticated dashboard routes\n  (print)/          # Print-optimised views\n  api/              # API route handlers\n\ncomponents/         # Shared UI components\n  docs/             # Documentation system components\n  providers/        # React context providers\n  ui/               # Generic design system components\n\nlib/\n  auth/             # Session, CSRF helpers\n  db/\n    repositories/   # MongoDB repository classes\n  services/         # Business logic services\n  types/            # TypeScript interfaces\n  utils/            # Shared utilities\n\nscripts/            # One-off scripts (DB checks, migrations)\n```',
            },
            {
                title: 'Data Layer',
                slug: 'data-layer',
                nodeType: 'page',
                status: 'stable',
                summary: 'Repository pattern, MongoDB client, and query conventions.',
                order: 1,
                content: '# Data Layer\n\n## Repository Pattern\n\nEach MongoDB collection has a repository class in `lib/db/repositories/`.\n\nRepositories extend `BaseRepository<T>` which provides:\n- `ensureCollection()` — lazy collection reference\n- `toObjectId()` — string → ObjectId conversion\n- Common index creation helpers\n\n## Services\n\nServices in `lib/services/` wrap repositories with business logic, validation, and cross-entity operations.\n\n## Conventions\n\n- Always use repositories from services — never directly from route handlers.\n- Use `countChildrenBatch()` instead of N individual count queries.\n- Paginate large collections using `parsePaginationParams()`.',
            },
            {
                title: 'Routing Conventions',
                slug: 'routing-conventions',
                nodeType: 'page',
                status: 'stable',
                summary: 'Next.js App Router patterns used in this project.',
                order: 2,
                content: '# Routing Conventions\n\n## Route Groups\n\n| Group | Purpose |\n|---|---|\n| `(auth)` | Public routes — login, OAuth callbacks |\n| `(dashboard)` | Protected routes — all main app pages |\n| `(print)` | Print-optimised views without the shell |\n\n## Protected Routes\n\nEvery page inside `(dashboard)` checks session at the server:\n\n```ts\nconst session = await getSession();\nif (!session.isAuthenticated) redirect(\'/login\');\n```\n\n## API Routes\n\nAll API routes live in `app/api/`. Each route validates CSRF, checks session, and returns consistent error shapes via `formatErrorResponse()`.',
            },
        ],
    },

    // ── 3. AUTHENTICATION ──────────────────────────────────────────────
    {
        title: 'Authentication',
        slug: 'authentication',
        nodeType: 'section',
        status: 'stable',
        productArea: 'Security',
        summary: 'Login flows, session management, roles, CSRF, and OAuth configuration.',
        order: 2,
        content: '# Authentication\n\nCovers all auth-related endpoints, session behaviour, and role configuration.',
        children: [
            {
                title: 'Endpoints',
                slug: 'auth-endpoints',
                nodeType: 'api',
                status: 'stable',
                summary: 'Login, logout, OAuth callback, and CSRF token endpoints.',
                order: 0,
                content: '# Auth Endpoints\n\n## POST /api/auth/login\n\n**Body**\n```json\n{ "email": "user@example.com", "password": "secret" }\n```\n\n**Response 200**\n```json\n{ "ok": true }\n```\n\n**Response 401**\n```json\n{ "error": { "message": "Invalid credentials" } }\n```\n\n---\n\n## POST /api/auth/logout\n\nDestroys the iron-session cookie. No body required.\n\n---\n\n## GET /api/auth/google\n\nRedirects to Google OAuth consent screen.\n\n---\n\n## GET /api/csrf\n\nReturns a CSRF token.\n\n```json\n{ "token": "abc123..." }\n```',
            },
            {
                title: 'Session Management',
                slug: 'session-management',
                nodeType: 'page',
                status: 'stable',
                summary: 'How sessions are created, persisted, and destroyed.',
                order: 1,
                content: '# Session Management\n\nSessions are stored as encrypted cookies using **iron-session**.\n\n## Session Shape\n\n```ts\ninterface SessionData {\n    isAuthenticated: boolean;\n    userId: string;\n    role: \'admin\' | \'member\' | \'viewer\';\n}\n```\n\n## Cookie Config\n\n| Property | Value |\n|---|---|\n| Name | `pm-session` |\n| Secure | `true` in production |\n| HttpOnly | `true` |\n| SameSite | `lax` |\n| Max-Age | 7 days |',
            },
            {
                title: 'Roles & Permissions',
                slug: 'roles-permissions',
                nodeType: 'page',
                status: 'stable',
                summary: 'Role definitions and what each role can access.',
                order: 2,
                content: '# Roles & Permissions\n\n## Roles\n\n| Role | Description |\n|---|---|\n| `admin` | Full access — can manage users, settings, and all projects |\n| `member` | Can create and edit projects and items they have access to |\n| `viewer` | Read-only access to assigned projects |\n\n## Checking Roles\n\n```ts\nconst session = await getSession();\nif (session.role !== \'admin\') {\n    return NextResponse.json({ error: { message: \'Forbidden\' } }, { status: 403 });\n}\n```',
            },
            {
                title: 'CSRF Protection',
                slug: 'csrf-protection',
                nodeType: 'page',
                status: 'stable',
                summary: 'How CSRF tokens work and how to include them in requests.',
                order: 3,
                content: '# CSRF Protection\n\nAll state-changing API requests must include a valid CSRF token.\n\n## How it works\n\n1. Client fetches a token: `GET /api/csrf → { token: "..." }`\n2. Token is sent in the `x-csrf-token` header on mutations\n3. Server validates the token via `validateCsrfFromRequest(req)`\n\n## Using fetchWithCsrf\n\n```ts\nimport { fetchWithCsrf } from \'@/lib/utils/client-fetch\';\n\nconst res = await fetchWithCsrf(\'/api/projects\', {\n    method: \'POST\',\n    headers: { \'Content-Type\': \'application/json\' },\n    body: JSON.stringify({ name: \'New Project\' }),\n});\n```',
            },
        ],
    },

    // ── 4. API REFERENCE ───────────────────────────────────────────────
    {
        title: 'API Reference',
        slug: 'api-reference',
        nodeType: 'section',
        status: 'stable',
        productArea: 'Engineering',
        summary: 'All internal REST API endpoints, request/response shapes, and status codes.',
        order: 3,
        content: '# API Reference\n\nBase path: `/api`\n\nAll endpoints require authentication unless marked public. All mutations require `x-csrf-token` header.\n\n## Error format\n\n```json\n{\n  "error": {\n    "message": "Human-readable message",\n    "code": "ERROR_CODE"\n  }\n}\n```',
        children: [
            {
                title: 'Projects API',
                slug: 'projects-api',
                nodeType: 'api',
                status: 'stable',
                summary: 'Create, read, update, archive, and delete projects.',
                order: 0,
                content: '# Projects API\n\n## GET /api/projects\n\nReturns a paginated list of projects.\n\n**Query params:** `page`, `limit`, `status`, `search`\n\n---\n\n## POST /api/projects\n\n```json\n{\n  "name": "My Project",\n  "description": "Optional description",\n  "status": "active",\n  "tags": ["backend", "q4"]\n}\n```\n\n---\n\n## PATCH /api/projects/:projectId\n\nUpdates a project. All fields are optional.\n\n---\n\n## DELETE /api/projects/:projectId\n\nSoft-deletes a project by creating a deletion request.',
            },
            {
                title: 'Items API',
                slug: 'items-api',
                nodeType: 'api',
                status: 'stable',
                summary: 'Task and issue management endpoints.',
                order: 1,
                content: '# Items API\n\nItems are tasks, bugs, or features within a project.\n\n## POST /api/items\n\n```json\n{\n  "title": "Fix login redirect",\n  "projectId": "abc123",\n  "status": "todo",\n  "priority": "high",\n  "assigneeId": "user_xyz",\n  "dueDate": "2026-10-01"\n}\n```\n\n---\n\n## PATCH /api/items/:itemId\n\nUpdate any item field. Used for status changes and assignments.\n\n---\n\n## DELETE /api/items/:itemId\n\nPermanently deletes an item.',
            },
            {
                title: 'Users API',
                slug: 'users-api',
                nodeType: 'api',
                status: 'stable',
                summary: 'User profile, search, and admin user management.',
                order: 2,
                content: '# Users API\n\n## GET /api/users\n\nAdmin only. Returns paginated user list.\n\n---\n\n## GET /api/users/:userId\n\nReturns a user\'s public profile.\n\n---\n\n## PATCH /api/users/:userId\n\nUpdate profile fields (name, avatar, timezone). Admins can update `role` and `suspended`.\n\n---\n\n## GET /api/users/search?q=\n\nSearches users by name or email.',
            },
            {
                title: 'Docs API',
                slug: 'docs-api',
                nodeType: 'api',
                status: 'stable',
                summary: 'Documentation tree CRUD — create, update, move, and delete nodes.',
                order: 3,
                content: '# Docs API\n\n## POST /api/docs\n\n```json\n{\n  "title": "Authentication",\n  "parentId": "section_abc",\n  "nodeType": "page",\n  "status": "stable",\n  "draft": false,\n  "summary": "Session management and login flows",\n  "content": "# Authentication\\n\\n..."\n}\n```\n\n---\n\n## PATCH /api/docs/:nodeId\n\nUpdates a doc node. Supports moving (changing `parentId`).\n\n---\n\n## DELETE /api/docs/:nodeId\n\nDeletes a leaf node. Returns `409` if node has children.',
            },
            {
                title: 'Status Codes',
                slug: 'status-codes',
                nodeType: 'page',
                status: 'stable',
                summary: 'HTTP status codes used across all endpoints.',
                order: 4,
                content: '# HTTP Status Codes\n\n| Code | Meaning | When used |\n|---|---|---|\n| `200` | OK | Successful GET, PATCH, DELETE |\n| `201` | Created | Successful POST |\n| `400` | Bad Request | Validation failure |\n| `401` | Unauthorized | Missing or invalid session |\n| `403` | Forbidden | CSRF failure or insufficient role |\n| `404` | Not Found | Resource doesn\'t exist |\n| `409` | Conflict | Duplicate slug, has children, etc. |\n| `500` | Server Error | Unexpected exception |',
            },
        ],
    },

    // ── 5. COMPONENTS ──────────────────────────────────────────────────
    {
        title: 'Components',
        slug: 'components',
        nodeType: 'section',
        status: 'stable',
        productArea: 'Frontend',
        summary: 'Shared UI components — props, variants, and usage examples.',
        order: 4,
        content: '# Components\n\nReusable React components organised by domain. All components use Tailwind CSS and support dark mode.',
        children: [
            {
                title: 'DocTree',
                slug: 'doc-tree-component',
                nodeType: 'component',
                status: 'stable',
                summary: 'VS Code-style sidebar tree with inline create, rename, and delete.',
                order: 0,
                content: '# DocTree\n\nA recursive sidebar tree that renders a documentation hierarchy with VS Code-style inline actions.\n\n## Props\n\n| Prop | Type | Description |\n|---|---|---|\n| `nodes` | `DocNodeWithMeta[]` | All nodes in the current tree |\n| `activeId` | `string` | ID of the currently active node |\n| `basePath` | `string[]` | URL segments up to and including the root |\n| `depth` | `number` | Current depth (root = 0) |\n| `parentId` | `string \\| null` | Parent ID to render children of |\n| `expandedIds` | `Set<string>` | Pre-expanded node IDs |',
            },
            {
                title: 'ToastProvider',
                slug: 'toast-provider',
                nodeType: 'component',
                status: 'stable',
                summary: 'Global toast notification system.',
                order: 1,
                content: '# ToastProvider\n\nProvides a `useToast()` hook for displaying toast messages.\n\n## Usage\n\n```tsx\nimport { useToast } from \'@/components/providers/ToastProvider\';\n\nconst toast = useToast();\ntoast(\'Saved successfully\', \'success\');\ntoast(\'Something went wrong\', \'error\');\n```\n\n## Variants\n\n| Variant | Color |\n|---|---|\n| `success` | Green |\n| `error` | Red |\n| `info` | Blue |\n| `warning` | Amber |',
            },
            {
                title: 'MarkdownContent',
                slug: 'markdown-content',
                nodeType: 'component',
                status: 'stable',
                summary: 'Renders markdown with GFM tables, code highlighting, and custom styles.',
                order: 2,
                content: '# MarkdownContent\n\nRenders raw markdown strings as styled HTML.\n\n## Props\n\n| Prop | Type | Description |\n|---|---|---|\n| `content` | `string` | Raw markdown string |\n| `className` | `string?` | Optional extra class |\n\n## Supported syntax\n\n- GitHub Flavored Markdown (tables, strikethrough, task lists)\n- Fenced code blocks with language highlighting\n- Headings with auto-generated anchor IDs',
            },
        ],
    },

    // ── 6. FEATURES ────────────────────────────────────────────────────
    {
        title: 'Features',
        slug: 'features',
        nodeType: 'section',
        status: 'stable',
        productArea: 'Product',
        summary: 'In-depth feature guides — projects, docs, meetings, leaderboard, and more.',
        order: 5,
        content: '# Features\n\nDetailed guides for each platform feature.',
        children: [
            {
                title: 'Projects',
                slug: 'feature-projects',
                nodeType: 'page',
                status: 'stable',
                summary: 'Creating, managing, archiving, and navigating projects.',
                order: 0,
                content: '# Projects Feature\n\nProjects are the primary container for work on the platform.\n\n## Creating a project\n\n1. Go to `/projects/new`\n2. Fill in name, description, and optional tags\n3. Add team members and set their roles\n\n## Sub-projects\n\nProjects can have sub-projects for breaking large initiatives into workstreams.\n\n## Archiving\n\nArchived projects move to `/projects/archived`. They remain readable but cannot receive new items.\n\n## Deletion\n\nDeletion requires admin approval via `/admin/deletion-requests`.',
            },
            {
                title: 'Documentation',
                slug: 'feature-docs',
                nodeType: 'page',
                status: 'stable',
                summary: 'Writing, organising, and navigating the docs system.',
                order: 1,
                content: '# Documentation Feature\n\nThe docs system is a standalone knowledge base structured as a tree of sections and pages.\n\n## Hierarchy\n\n```\nSection (root)\n└── Folder / Sub-section\n    ├── File / Page (has content)\n    └── File / Page\n```\n\n## Node types\n\n| Type | Icon | Use for |\n|---|---|---|\n| Section | # | Top-level groups |\n| Page | Document | Standard content pages |\n| API | Code | Endpoint references |\n| Component | Box | UI component docs |',
            },
            {
                title: 'Meetings',
                slug: 'feature-meetings',
                nodeType: 'page',
                status: 'stable',
                summary: 'Scheduling, agendas, and meeting notes.',
                order: 2,
                content: '# Meetings Feature\n\nSchedule and track meetings with agendas and notes.\n\n## Creating a meeting\n\nGo to `/meetings` and click **New meeting**.\n\n## Notifications\n\nAttendees receive email notifications when a meeting is scheduled or updated.',
            },
            {
                title: 'Leaderboard',
                slug: 'feature-leaderboard',
                nodeType: 'page',
                status: 'beta',
                summary: 'Points, rankings, and activity-based gamification.',
                order: 3,
                content: '# Leaderboard\n\nThe leaderboard tracks user activity and awards points.\n\n> **Beta** — Scoring rules may change.\n\n## Points\n\n| Action | Points |\n|---|---|\n| Create item | 5 |\n| Complete item | 10 |\n| Create doc | 8 |\n| Comment | 2 |',
            },
        ],
    },

    // ── 7. OPERATIONS ──────────────────────────────────────────────────
    {
        title: 'Operations',
        slug: 'operations',
        nodeType: 'section',
        status: 'stable',
        productArea: 'DevOps',
        summary: 'Deployment, releases, monitoring, and incident response.',
        order: 6,
        content: '# Operations\n\nDeployment procedures, release checklists, and operational runbooks.',
        children: [
            {
                title: 'Deployment',
                slug: 'deployment',
                nodeType: 'page',
                status: 'stable',
                summary: 'How to deploy to staging and production.',
                order: 0,
                content: '# Deployment\n\n## Production deploy checklist\n\n- [ ] All TypeScript errors resolved\n- [ ] `.env.local` values confirmed in production secrets\n- [ ] MongoDB indexes verified\n- [ ] Email delivery tested\n\n## Deploy command\n\n```bash\npnpm build\npnpm start\n```',
            },
            {
                title: 'Database Indexes',
                slug: 'database-indexes',
                nodeType: 'page',
                status: 'stable',
                summary: 'MongoDB indexes maintained by each repository.',
                order: 1,
                content: '# Database Indexes\n\n## Docs collection\n\n| Index | Type | Purpose |\n|---|---|---|\n| `{ parentId, slug }` | Unique compound | Sibling slug uniqueness |\n| `{ parentId, order, title }` | Compound | Children lookup |\n| `{ title, summary, content }` | Text (weighted) | Full-text search |\n| `{ updatedAt }` | Single | Recent updates sort |',
            },
            {
                title: 'Release Notes',
                slug: 'release-notes',
                nodeType: 'page',
                status: 'stable',
                summary: 'Changelog of platform updates and breaking changes.',
                order: 2,
                content: '# Release Notes\n\n## v2.0 — Docs Overhaul\n\n- Docs system rewritten — now standalone, not project-linked\n- Added node types: section, page, api, component\n- Added status badges: stable, beta, deprecated\n- VS Code-style sidebar with inline create/rename/delete\n\n## v1.0 — Initial Release\n\n- Projects, items, sub-projects\n- User management with roles\n- File resource uploads via S3\n- Session-based auth with Google OAuth',
            },
        ],
    },

    // ── 8. BEST PRACTICES ──────────────────────────────────────────────
    {
        title: 'Best Practices',
        slug: 'best-practices',
        nodeType: 'section',
        status: 'stable',
        productArea: 'Engineering',
        summary: 'Code conventions, security rules, and platform norms.',
        order: 7,
        content: '# Best Practices\n\nEngineering and product conventions for working safely inside the platform.',
        children: [
            {
                title: 'Code Conventions',
                slug: 'code-conventions',
                nodeType: 'page',
                status: 'stable',
                summary: 'TypeScript, naming, and file organisation standards.',
                order: 0,
                content: '# Code Conventions\n\n## TypeScript\n\n- All new files must be `.ts` or `.tsx`\n- No `any` unless explicitly justified with a comment\n- Prefer `interface` over `type` for object shapes\n\n## Naming\n\n| Thing | Convention |\n|---|---|\n| Components | PascalCase |\n| Functions | camelCase |\n| Constants | SCREAMING_SNAKE_CASE |\n| Files | kebab-case |\n\n## Imports\n\nUse `@/` alias for all internal imports.',
            },
            {
                title: 'Security Guidelines',
                slug: 'security-guidelines',
                nodeType: 'page',
                status: 'stable',
                summary: 'Rules for safe input handling, auth, and data access.',
                order: 1,
                content: '# Security Guidelines\n\n## Input validation\n\n- Use `sanitizeString()` on all user-provided text before saving to DB\n- Validate request bodies with Zod schemas in API routes\n- Never trust client-supplied IDs without verifying ownership\n\n## Authentication\n\n- Always call `getSession()` at the top of every API route\n- Never skip CSRF validation on mutations\n\n## Data access\n\n- Use repositories — never write raw MongoDB queries in route handlers\n- Check ownership before returning or mutating user data',
            },
            {
                title: 'Performance Tips',
                slug: 'performance-tips',
                nodeType: 'page',
                status: 'stable',
                summary: 'Query optimisation, batching, and caching guidance.',
                order: 2,
                content: '# Performance Tips\n\n## Batch queries\n\nUse batch methods instead of loops:\n\n```ts\n// ✅ Single aggregation\nawait docService.countChildrenBatch(ids);\n```\n\n## Use graphLookup for trees\n\nFor deep tree operations, `$graphLookup` fetches all descendants in one query.\n\n## Prefer router.refresh()\n\n`router.refresh()` re-runs server components without a full page navigation.',
            },
        ],
    },
];
