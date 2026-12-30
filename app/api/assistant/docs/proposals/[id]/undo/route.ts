import { NextRequest, NextResponse } from 'next/server';
import { DocProposalService } from '@/lib/docs-ai/proposal.service';
import { docAiError, guardDocAi } from '@/lib/docs-ai/route-helpers';

type Context = { params: Promise<{ id: string }> };

/** POST /api/assistant/docs/proposals/[id]/undo — reverse an applied proposal. */
export async function POST(request: NextRequest, { params }: Context) {
    try {
        const session = await guardDocAi(request);
        const { id } = await params;
        const proposal = await new DocProposalService().undo(id, session);
        return NextResponse.json({ proposal });
    } catch (error) {
        return docAiError(error);
    }
}
