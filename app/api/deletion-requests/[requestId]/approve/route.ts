import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { DeletionRequestService } from '@/lib/services/deletion-request.service';
import { AuthenticationError, formatErrorResponse } from '@/lib/utils/errors';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';

export async function POST(
    request: NextRequest,
    context: { params: Promise<{ requestId: string }> }
) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) throw new AuthenticationError();

        await validateCsrfFromRequest(request);

        const { requestId } = await context.params;
        const service = new DeletionRequestService();
        const result = await service.approveDeletionRequest(requestId, session.userId);

        return NextResponse.json({ request: result });
    } catch (error) {
        console.error('Error approving deletion request:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
