import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { PeopleService } from '@/lib/services/people.service';
import type { LeaderboardPeriod } from '@/lib/types/gamification.types';
import type { ItemStatus, ItemType } from '@/lib/types/item.types';
import type { PeopleItemsTab } from '@/lib/types/people.types';
import { AuthenticationError, AuthorizationError, formatErrorResponse } from '@/lib/utils/errors';
import { parsePaginationParams } from '@/lib/utils/pagination';

const PERIODS: LeaderboardPeriod[] = ['weekly', 'monthly', 'allTime'];
const STATUSES: ItemStatus[] = ['backlog', 'todo', 'in_progress', 'blocked', 'done'];
const TYPES: ItemType[] = ['task', 'bug'];
const TABS: PeopleItemsTab[] = ['all', 'created', 'assigned'];

export async function GET(
    request: NextRequest,
    context: { params: Promise<{ userId: string }> }
) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) throw new AuthenticationError();

        const { userId } = await context.params;
        if (session.role === 'pending' && session.userId !== userId) {
            throw new AuthorizationError('Pending users can only view their own items');
        }

        const params = request.nextUrl.searchParams;
        const periodParam = params.get('period') as LeaderboardPeriod | null;
        const statusParam = params.get('status') as ItemStatus | null;
        const typeParam = params.get('type') as ItemType | null;
        const projectIdParam = params.get('projectId');
        const tabParam = params.get('tab') as PeopleItemsTab | null;
        const { page, limit } = parsePaginationParams(params);

        const result = await new PeopleService().getUserItems(userId, {
            tab: tabParam && TABS.includes(tabParam) ? tabParam : 'assigned',
            period: periodParam && PERIODS.includes(periodParam) ? periodParam : 'allTime',
            status: statusParam && STATUSES.includes(statusParam) ? statusParam : undefined,
            type: typeParam && TYPES.includes(typeParam) ? typeParam : undefined,
            projectId: projectIdParam || undefined,
            page,
            limit,
        });

        return NextResponse.json(result);
    } catch (error) {
        console.error('Error fetching person items:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
