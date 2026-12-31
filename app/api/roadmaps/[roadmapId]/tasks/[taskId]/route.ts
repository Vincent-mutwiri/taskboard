import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';
import { formatErrorResponse, AuthenticationError, NotFoundError } from '@/lib/utils/errors';
import { RoadmapRepository } from '@/lib/db/repositories/roadmap.repository';
import { ItemRepository } from '@/lib/db/repositories/item.repository';
import { UpdateRoadmapTaskSchema } from '@/lib/schemas/roadmap.schema';
import { getRoadmapProgressStats } from '@/lib/utils/roadmap-progress';

const roadmapRepository = new RoadmapRepository();
const itemRepository = new ItemRepository();

function canAccess(roadmap: { createdByUserId: string; collaboratorUserIds: string[] }, userId: string): boolean {
    return roadmap.createdByUserId === userId || roadmap.collaboratorUserIds.includes(userId);
}

/**
 * PATCH /api/roadmaps/[roadmapId]/tasks/[taskId]
 *
 * Partially update a single roadmap task (title, objective, implementation,
 * testRequirements, demoDescription, estimatedHours, tags, completed).
 * The task is located by its `id` by scanning phases → milestones → tasks.
 * Returns the updated roadmap plus recomputed progress stats.
 */
export async function PATCH(
    request: NextRequest,
    { params }: { params: Promise<{ roadmapId: string; taskId: string }> }
) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) throw new AuthenticationError();

        await validateCsrfFromRequest(request);

        const { roadmapId, taskId } = await params;
        const roadmap = await roadmapRepository.findById(roadmapId);
        if (!roadmap) return NextResponse.json({ error: 'Roadmap not found' }, { status: 404 });

        if (!canAccess(roadmap, session.userId)) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const body = await request.json();
        const updates = UpdateRoadmapTaskSchema.parse(body);

        const updated = await roadmapRepository.updateTask(roadmapId, taskId, updates);
        if (!updated) throw new NotFoundError('Roadmap task');

        const linkedItems = await itemRepository.findByRoadmap(roadmapId, session.userId);
        const progressStats = getRoadmapProgressStats(updated, linkedItems);

        return NextResponse.json({ roadmap: updated, progressStats });
    } catch (error) {
        console.error('Error updating roadmap task:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
