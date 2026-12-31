import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { DeletionRequestService } from '@/lib/services/deletion-request.service';
import { AuthenticationError, AuthorizationError, formatErrorResponse } from '@/lib/utils/errors';

export async function GET(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) throw new AuthenticationError();
        if (session.role !== 'admin') throw new AuthorizationError('Only admins can view deletion requests');

        const searchParams = request.nextUrl.searchParams;
        const status = searchParams.get('status') || 'all';
        const page = parseInt(searchParams.get('page') || '1', 10);
        const limit = parseInt(searchParams.get('limit') || '50', 10);
        const skip = (page - 1) * limit;

        const service = new DeletionRequestService();
        const result = await service.getDeletionRequests({ status, skip, limit });

        return NextResponse.json(result);
    } catch (error) {
        console.error('Error listing deletion requests:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}

/**
 * POST /api/deletion-requests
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
