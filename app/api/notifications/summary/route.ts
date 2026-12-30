import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { NotificationSummaryService } from '@/lib/services/notification-summary.service';
import { formatErrorResponse, AuthenticationError } from '@/lib/utils/errors';

export async function GET() {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        const service = new NotificationSummaryService();
        const summary = await service.getSummaryForUser(session.userId);

        return NextResponse.json(summary);
    } catch (error) {
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
