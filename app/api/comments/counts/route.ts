import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { CommentRepository } from '@/lib/db/repositories/comment.repository';
import { requireOwnedItem } from '@/lib/auth/ownership';
import { formatErrorResponse, AuthenticationError } from '@/lib/utils/errors';

const commentRepository = new CommentRepository();

/**
 * GET /api/comments/counts?itemIds=id1,id2,id3
 * Get comment counts for multiple items
 */
export async function GET(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        const itemIdsParam = request.nextUrl.searchParams.get('itemIds');
        if (!itemIdsParam) {
            return NextResponse.json({ counts: {} });
        }

        const itemIds = itemIdsParam.split(',').filter(Boolean);
        if (itemIds.length === 0) {
            return NextResponse.json({ counts: {} });
        }

        const counts: Record<string, number> = {};
        
        await Promise.all(
            itemIds.map(async (itemId) => {
                try {
                    await requireOwnedItem(itemId, session.userId);
                    const comments = await commentRepository.findByItem(itemId);
                    counts[itemId] = comments.length;
                } catch {
                    counts[itemId] = 0;
                }
            })
        );

        return NextResponse.json({ counts });
    } catch (error) {
        console.error('Error fetching comment counts:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
