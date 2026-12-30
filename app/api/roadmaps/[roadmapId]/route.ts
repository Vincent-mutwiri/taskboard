import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';
import { formatErrorResponse, AuthenticationError } from '@/lib/utils/errors';
import { RoadmapRepository } from '@/lib/db/repositories/roadmap.repository';
import { ItemRepository } from '@/lib/db/repositories/item.repository';
import { UpdateRoadmapSchema } from '@/lib/schemas/roadmap.schema';
import { getRoadmapProgressStats } from '@/lib/utils/roadmap-progress';

const roadmapRepository = new RoadmapRepository();
const itemRepository = new ItemRepository();

function canAccess(roadmap: { createdByUserId: string; collaboratorUserIds: string[] }, userId: string): boolean {
    return roadmap.createdByUserId === userId || roadmap.collaboratorUserIds.includes(userId);
}

function isCreator(roadmap: { createdByUserId: string }, userId: string): boolean {
    return roadmap.createdByUserId === userId;
}

/**
 * GET /api/roadmaps/[roadmapId]
 * Fetch full roadmap with progress stats.
 */
export async function GET(
    _request: NextRequest,
    { params }: { params: Promise<{ roadmapId: string }> }
) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) throw new AuthenticationError();

        const { roadmapId } = await params;
        const roadmap = await roadmapRepository.findById(roadmapId);
        if (!roadmap) return NextResponse.json({ error: 'Roadmap not found' }, { status: 404 });

        if (!canAccess(roadmap, session.userId)) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const linkedItems = await itemRepository.findByRoadmap(roadmapId);
        const progressStats = getRoadmapProgressStats(roadmap, linkedItems);

        return NextResponse.json({ roadmap, progressStats, linkedItems });
    } catch (error) {
        console.error('Error fetching roadmap:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}

/**
 * PATCH /api/roadmaps/[roadmapId]
 * Update roadmap fields (title, description, phases, status, collaborators, tags).
 */
export async function PATCH(
    request: NextRequest,
    { params }: { params: Promise<{ roadmapId: string }> }
) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) throw new AuthenticationError();

        await validateCsrfFromRequest(request);

        const { roadmapId } = await params;
        const roadmap = await roadmapRepository.findById(roadmapId);
        if (!roadmap) return NextResponse.json({ error: 'Roadmap not found' }, { status: 404 });

        if (!canAccess(roadmap, session.userId)) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const body = await request.json();
        const updates = UpdateRoadmapSchema.parse(body);

        const updated = await roadmapRepository.update(roadmapId, {
            ...updates,
            lastSyncedAt: new Date(),
        });

        if (!updated) return NextResponse.json({ error: 'Update failed' }, { status: 500 });
        return NextResponse.json({ roadmap: updated });
    } catch (error) {
        console.error('Error updating roadmap:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}

/**
 * DELETE /api/roadmaps/[roadmapId]
 * Hard-delete the roadmap and cascade-null roadmapId/roadmapTaskId on linked items.
 */
export async function DELETE(
    request: NextRequest,
    { params }: { params: Promise<{ roadmapId: string }> }
) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) throw new AuthenticationError();

        await validateCsrfFromRequest(request);

        const { roadmapId } = await params;
        const roadmap = await roadmapRepository.findById(roadmapId);
        if (!roadmap) return NextResponse.json({ error: 'Roadmap not found' }, { status: 404 });

        // Only creator can delete
        if (!isCreator(roadmap, session.userId)) {
            return NextResponse.json({ error: 'Only the roadmap creator can delete it' }, { status: 403 });
        }

        // Cascade-null: clear roadmap references on all linked work items
        const linkedItems = await itemRepository.findByRoadmap(roadmapId);
        await Promise.all(
            linkedItems.map(item =>
                itemRepository.update(item._id, { roadmapId: undefined, roadmapTaskId: undefined })
            )
        );

        const deleted = await roadmapRepository.delete(roadmapId);
        if (!deleted) return NextResponse.json({ error: 'Delete failed' }, { status: 500 });

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error deleting roadmap:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
