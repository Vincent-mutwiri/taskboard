import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { DocProposalService } from '@/lib/docs-ai/proposal.service';
import { docAiError, guardDocAi } from '@/lib/docs-ai/route-helpers';
import { PlanInstructionSchema } from '@/lib/schemas/doc-ai.schema';

const BodySchema = PlanInstructionSchema.extend({ progressKey: z.string().max(64).optional() });

export const maxDuration = 120;

/**
 * POST /api/assistant/docs/plan
 * { instruction } — reorganise, dedupe, or any create/update/move/delete
 * request. Returns a pending proposal; nothing is changed until it's applied.
 */
export async function POST(request: NextRequest) {
    try {
        const session = await guardDocAi(request);
        const { instruction, progressKey } = BodySchema.parse(await request.json());
        const proposal = await new DocProposalService().createFromInstruction({
            userId: session.userId,
            instruction,
            progressKey,
        });
        return NextResponse.json({ proposal }, { status: 201 });
    } catch (error) {
        return docAiError(error);
    }
}
