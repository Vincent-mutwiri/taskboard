import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { formatErrorResponse, AuthenticationError } from '@/lib/utils/errors';
import { RoadmapRepository } from '@/lib/db/repositories/roadmap.repository';
import { RoadmapQuerySchema } from '@/lib/schemas/roadmap.schema';
import { parsePaginationParams, calculateSkip, createPaginationResult } from '@/lib/utils/pagination';

const roadmapRepository = new RoadmapRepository();

/**
 * GET /api/roadmaps
 * List roadmaps accessible to the current user (creator or collaborator).
 */
export async function GET(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) throw new AuthenticationError();

        const searchParams = request.nextUrl.searchParams;
        const { page, limit } = parsePaginationParams(searchParams);
        const skip = calculateSkip(page, limit);

        const queryInput = RoadmapQuerySchema.parse({
            status: searchParams.get('status') ?? undefined,
            createdBy: searchParams.get('createdBy') ?? 'me',
            q: searchParams.get('q') ?? undefined,
            page,
            limit,
        });

        let roadmaps;
        let total = 0;

        roadmaps = await roadmapRepository.findByCreatorOrCollaborator(session.userId, {
            status: queryInput.status,
            skip,
            limit,
        });
        total = await roadmapRepository.countByCreatorOrCollaborator(session.userId, {
            status: queryInput.status,
        });

        // Client-side search filter (q) — MongoDB text index not set up; simple in-memory filter
        if (queryInput.q) {
            const qLower = queryInput.q.toLowerCase();
            roadmaps = roadmaps.filter(
                r =>
                    r.title.toLowerCase().includes(qLower) ||
                    r.description.toLowerCase().includes(qLower)
            );
        }

        // Strip large phases array from list view — clients fetch full detail via [roadmapId]
        const roadmapSummaries = roadmaps.map(roadmap => {
            const summary = { ...roadmap };
            Reflect.deleteProperty(summary, 'phases');
            return summary;
        });

        const result = createPaginationResult(roadmapSummaries, page, limit, total);
        return NextResponse.json(result);
    } catch (error) {
        console.error('Error listing roadmaps:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
