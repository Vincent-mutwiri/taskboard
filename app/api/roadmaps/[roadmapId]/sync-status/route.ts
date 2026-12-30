import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { formatErrorResponse, AuthenticationError } from '@/lib/utils/errors';
import { RoadmapRepository } from '@/lib/db/repositories/roadmap.repository';

const roadmapRepository = new RoadmapRepository();

function canAccess(roadmap: { createdByUserId: string; collaboratorUserIds: string[] }, userId: string): boolean {
    return roadmap.createdByUserId === userId || roadmap.collaboratorUserIds.includes(userId);
}

/**
 * GET /api/roadmaps/[roadmapId]/sync-status
 *
 * Lightweight polling endpoint for collaborative sync.
 * Clients send their last known `lastSyncedAt` ISO timestamp.
 * Returns whether the roadmap has been updated since then.
 */
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ roadmapId: string }> }
) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) throw new AuthenticationError();

        const { roadmapId } = await params;
        const lastSyncedAtParam = request.nextUrl.searchParams.get('lastSyncedAt');

        const roadmap = await roadmapRepository.findById(roadmapId);
        if (!roadmap) {
            return NextResponse.json({ error: 'Roadmap not found' }, { status: 404 });
        }
        if (!canAccess(roadmap, session.userId)) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const updatedAt = roadmap.updatedAt;

        if (!lastSyncedAtParam) {
            return NextResponse.json({
                hasChanges: false,
                updatedAt: updatedAt.toISOString(),
            });
        }

        const clientTimestamp = new Date(lastSyncedAtParam);
        const hasChanges = updatedAt > clientTimestamp;

        return NextResponse.json({
            hasChanges,
            updatedAt: updatedAt.toISOString(),
            ...(hasChanges
                ? { summary: 'Roadmap was updated' }
                : {}),
        });
    } catch (error) {
        console.error('Error checking sync status:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
