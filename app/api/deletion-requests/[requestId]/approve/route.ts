import { NextResponse } from 'next/server';

/**
 * POST /api/deletion-requests/[requestId]/approve
 *
 * @deprecated Owners delete their own projects with DELETE /api/projects/[projectId].
 * Kept only to return a clear 410 Gone, so nobody can delete another user's project.
 */
export function POST() {
    return NextResponse.json(
        { error: { message: 'Deletion requests are no longer used. Delete your own project directly.' } },
        { status: 410 },
    );
}
