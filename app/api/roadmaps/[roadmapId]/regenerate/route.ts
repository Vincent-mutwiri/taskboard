import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';
import { formatErrorResponse, AuthenticationError } from '@/lib/utils/errors';
import { RoadmapRepository } from '@/lib/db/repositories/roadmap.repository';
import { RoadmapGenerationService } from '@/lib/services/roadmap-generation.service';
import { isGeminiConfigured } from '@/lib/services/gemini-assistant.service';
import { RegenerateRoadmapSchema } from '@/lib/schemas/roadmap.schema';

const roadmapRepository = new RoadmapRepository();
const generationService = new RoadmapGenerationService();

/**
 * POST /api/roadmaps/[roadmapId]/regenerate
 * Regenerate a roadmap with user feedback. Preserves linked task references.
 */
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ roadmapId: string }> }
) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) throw new AuthenticationError();

        await validateCsrfFromRequest(request);

        if (!isGeminiConfigured()) {
            return NextResponse.json(
                { error: 'AI regeneration is not configured.' },
                { status: 503 }
            );
        }

        const { roadmapId } = await params;
        const roadmap = await roadmapRepository.findById(roadmapId);
        if (!roadmap) return NextResponse.json({ error: 'Roadmap not found' }, { status: 404 });

        const canAccess =
            roadmap.createdByUserId === session.userId ||
            roadmap.collaboratorUserIds.includes(session.userId);
        if (!canAccess) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

        const body = await request.json();
        const { feedback } = RegenerateRoadmapSchema.parse(body);

        const updated = await generationService.regenerateWithFeedback(roadmapId, feedback, session.userId);

        // Surface orphaned task IDs in the response so the client can warn the user
        const orphanedTaskIds = updated.tags
            .filter(t => t.startsWith('orphan:'))
            .map(t => t.replace('orphan:', ''));

        return NextResponse.json({ roadmap: updated, orphanedTaskIds });
    } catch (error) {
        console.error('Error regenerating roadmap:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
