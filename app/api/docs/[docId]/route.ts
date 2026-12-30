import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { DocService } from '@/lib/services/doc.service';
import { UpdateDocNodeSchema } from '@/lib/schemas/doc.schema';
import { AuthenticationError, formatErrorResponse, NotFoundError } from '@/lib/utils/errors';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';
import { requireApprovedMember } from '@/lib/auth/permissions';

const docService = new DocService();

type Context = { params: Promise<{ docId: string }> };

/**
 * GET /api/docs/[docId]
 * Returns a single node plus its direct children and child count.
 */
export async function GET(_request: NextRequest, { params }: Context) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) throw new AuthenticationError();

        const { docId } = await params;
        const node = await docService.getNode(docId);
        if (!node) throw new NotFoundError('Doc node');

        const [children, ancestors] = await Promise.all([
            docService.getChildren(docId),
            docService.getAncestors(node),
        ]);

        return NextResponse.json({ node, children, ancestors });
    } catch (error) {
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}

/**
 * PATCH /api/docs/[docId]
 * Edit title / summary / content / order / parentId.
 */
export async function PATCH(request: NextRequest, { params }: Context) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) throw new AuthenticationError();
        requireApprovedMember(session);

        await validateCsrfFromRequest(request);

        const { docId } = await params;
        const body = await request.json();
        const input = UpdateDocNodeSchema.parse(body);
        const node = await docService.updateNode(docId, input, session.userId);
        if (!node) throw new NotFoundError('Doc node');

        return NextResponse.json({ node });
    } catch (error) {
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}

/**
 * DELETE /api/docs/[docId]
 * Deletes a leaf node. Returns 409 if the node has children.
 */
export async function DELETE(request: NextRequest, { params }: Context) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) throw new AuthenticationError();
        requireApprovedMember(session);

        await validateCsrfFromRequest(request);

        const { docId } = await params;
        await docService.deleteNode(docId);

        return new NextResponse(null, { status: 204 });
    } catch (error) {
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
