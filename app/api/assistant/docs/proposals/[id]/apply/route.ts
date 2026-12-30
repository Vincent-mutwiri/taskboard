import { NextRequest, NextResponse } from 'next/server';
import { DocProposalService } from '@/lib/docs-ai/proposal.service';
import { docAiError, guardDocAi } from '@/lib/docs-ai/route-helpers';
import { ApplyProposalSchema } from '@/lib/schemas/doc-ai.schema';

type Context = { params: Promise<{ id: string }> };

/**
 * POST /api/assistant/docs/proposals/[id]/apply
 * Re-validates against the live tree, applies, and returns the proposal with
 * results (links to the created/changed docs) and an undo log.
 */
export async function POST(request: NextRequest, { params }: Context) {
    try {
        const session = await guardDocAi(request);
        const { id } = await params;
        const text = await request.text();
        const { edits } = ApplyProposalSchema.parse(text ? JSON.parse(text) : {});
        const proposal = await new DocProposalService().apply(id, session, edits);
        return NextResponse.json({ proposal });
    } catch (error) {
        return docAiError(error);
    }
}
