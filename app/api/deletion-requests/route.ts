import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { DeletionRequestService } from '@/lib/services/deletion-request.service';
import { CreateDeletionRequestSchema } from '@/lib/schemas/deletion-request.schema';
import { AuthenticationError, AuthorizationError, formatErrorResponse } from '@/lib/utils/errors';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';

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

export async function POST(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) throw new AuthenticationError();
        if (session.role === 'pending') throw new AuthorizationError('Pending users cannot request deletions');

        await validateCsrfFromRequest(request);

        const body = await request.json();
        const input = CreateDeletionRequestSchema.parse(body);

        const service = new DeletionRequestService();
        const result = await service.createDeletionRequest({
            ...input,
            requestedByUserId: session.userId,
        });

        return NextResponse.json(result, { status: 201 });
    } catch (error) {
        console.error('Error creating deletion request:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
