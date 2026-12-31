import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { CommentService } from '@/lib/services/comment.service';
import { CreateCommentInput } from '@/lib/types/comment.types';
import { formatErrorResponse, AuthenticationError } from '@/lib/utils/errors';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';

const commentService = new CommentService();

/**
 * GET /api/comments?itemId=xxx
 * Get all comments for an item
 */
export async function GET(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        const itemId = request.nextUrl.searchParams.get('itemId');
        if (!itemId) {
            return NextResponse.json(
                { error: 'itemId is required' },
                { status: 400 }
            );
        }

        const comments = await commentService.getCommentsByItem(itemId, session.userId);

        return NextResponse.json({ comments });
    } catch (error) {
        console.error('Error fetching comments:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}

/**
 * POST /api/comments
 * Create a new comment
 */
export async function POST(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        await validateCsrfFromRequest(request);

        const input: CreateCommentInput = await request.json();

        const comment = await commentService.createComment(input, session.userId);

        return NextResponse.json({ comment }, { status: 201 });
    } catch (error) {
        console.error('Error creating comment:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}

/**
 * DELETE /api/comments?commentId=xxx
 * Delete a comment (only by the author)
 */
export async function DELETE(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        await validateCsrfFromRequest(request);

        const commentId = request.nextUrl.searchParams.get('commentId');
        if (!commentId) {
            return NextResponse.json(
                { error: 'commentId is required' },
                { status: 400 }
            );
        }

        const deleted = await commentService.deleteComment(commentId, session.userId);

        if (!deleted) {
            return NextResponse.json(
                { error: 'Comment not found or unauthorized' },
                { status: 404 }
            );
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error deleting comment:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
