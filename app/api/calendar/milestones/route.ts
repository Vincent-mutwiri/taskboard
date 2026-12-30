import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/session';
import { CalendarMilestonesService } from '@/lib/services/calendar-milestones.service';
import { AuthenticationError, formatErrorResponse } from '@/lib/utils/errors';

const querySchema = z.object({
    from: z.coerce.date(),
    to: z.coerce.date(),
});

export async function GET(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        const { searchParams } = new URL(request.url);
        const parsed = querySchema.safeParse({
            from: searchParams.get('from') ?? undefined,
            to: searchParams.get('to') ?? undefined,
        });
        if (!parsed.success) {
            return NextResponse.json(
                { error: 'Invalid query: from and to must be valid date strings' },
                { status: 400 }
            );
        }

        const from = parsed.data.from;
        const to = parsed.data.to;
        if (from > to) {
            return NextResponse.json(
                { error: 'from must be before or equal to to' },
                { status: 400 }
            );
        }

        const service = new CalendarMilestonesService();
        const milestones = await service.getMilestonesForUser(session.userId, from, to);

        return NextResponse.json({ milestones });
    } catch (error) {
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
