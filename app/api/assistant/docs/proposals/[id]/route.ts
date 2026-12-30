import { NextRequest, NextResponse } from 'next/server';
import { DocProposalService } from '@/lib/docs-ai/proposal.service';
import { docAiError, guardDocAi } from '@/lib/docs-ai/route-helpers';
import { ProposalEditsSchema } from '@/lib/schemas/doc-ai.schema';

type Context = { params: Promise<{ id: string }> };

/** GET /api/assistant/docs/proposals/[id] — current state + live validation. */
export async function GET(request: NextRequest, { params }: Context) {
    try {
        const session = await guardDocAi(request, { csrf: false });
        const { id } = await params;
        const proposal = await new DocProposalService().get(id, session);
        return NextResponse.json({ proposal });
    } catch (error) {
        return docAiError(error);
    }
}

/**
 * PATCH /api/assistant/docs/proposals/[id]
 * User edits before approving: toggle ops, change destinations, rename, pick duplicate choices.
 */
export async function PATCH(request: NextRequest, { params }: Context) {
    try {
        const session = await guardDocAi(request);
        const { id } = await params;
        const edits = ProposalEditsSchema.parse(await request.json());
        const proposal = await new DocProposalService().edit(id, session, edits);
        return NextResponse.json({ proposal });
    } catch (error) {
        return docAiError(error);
    }
}
