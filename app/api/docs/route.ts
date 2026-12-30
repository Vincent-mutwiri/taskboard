import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { DocService } from '@/lib/services/doc.service';
import { CreateDocNodeSchema } from '@/lib/schemas/doc.schema';
import { AuthenticationError, formatErrorResponse } from '@/lib/utils/errors';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';
import { requireApprovedMember } from '@/lib/auth/permissions';

const docService = new DocService();

/**
 * GET /api/docs?parentId=<id|null>
 * Returns direct children of a parent node (or top-level nodes if parentId=null/missing).
 */
export async function GET(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) throw new AuthenticationError();

        await docService.ensureDefaults(session.userId);

        const { searchParams } = request.nextUrl;
        const raw = searchParams.get('parentId');
        // 'null' string or absent → top-level
        const parentId = raw && raw !== 'null' ? raw : null;

        const children = await docService.getChildren(parentId);
        return NextResponse.json({ nodes: children });
    } catch (error) {
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}

/**
 * POST /api/docs
 * Create a new doc node.
 */
export async function POST(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) throw new AuthenticationError();
        requireApprovedMember(session);

        await validateCsrfFromRequest(request);

        const body = await request.json();
        const input = CreateDocNodeSchema.parse(body);
        const node = await docService.createNode(input, session.userId);

        return NextResponse.json({ node }, { status: 201 });
    } catch (error) {
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
