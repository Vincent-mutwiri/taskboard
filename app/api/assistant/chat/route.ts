import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/session';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';
import {
    formatErrorResponse,
    AuthenticationError,
    ValidationError,
    AppError,
} from '@/lib/utils/errors';
import { buildAssistantContext } from '@/lib/assistant/build-context';
import { isApprovedMember } from '@/lib/auth/permissions';
import { DocProposalService } from '@/lib/docs-ai/proposal.service';
import {
    GeminiAssistantService,
    isGeminiConfigured,
} from '@/lib/services/gemini-assistant.service';

const assistantService = new GeminiAssistantService();

/** A chat turn can include a full Docs plan (two model calls). */
export const maxDuration = 120;

const ChatBodySchema = z.object({
    messages: z
        .array(
            z.object({
                role: z.enum(['user', 'assistant']),
                content: z.string().min(1).max(12_000),
            })
        )
        .min(1)
        .max(30),
    progressKey: z.string().max(64).optional(),
});

/**
 * POST /api/assistant/chat
 * Gemini assistant with MongoDB-backed context (projects, items, meetings).
 */
export async function POST(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        await validateCsrfFromRequest(request);

        if (!isGeminiConfigured()) {
            throw new AppError(
                'Assistant is not configured. Set GEMINI_API_KEY or GOOGLE_API_KEY in the server environment.',
                503,
                'GEMINI_NOT_CONFIGURED'
            );
        }

        const json: unknown = await request.json();
        const parsed = ChatBodySchema.safeParse(json);
        if (!parsed.success) {
            throw new ValidationError('Invalid request body', parsed.error.flatten());
        }

        const { messages, progressKey } = parsed.data;
        if (messages[messages.length - 1]?.role !== 'user') {
            throw new ValidationError('Last message must be from the user');
        }

        const contextJson = await buildAssistantContext(session.userId);
        const turn = await assistantService.generateAssistantTurn({
            userDisplayName: session.name || session.email || 'User',
            contextJson,
            messages,
            allowDocChanges: isApprovedMember(session),
        });

        if (!turn.docInstruction) {
            return NextResponse.json({ reply: turn.reply });
        }

        try {
            const proposal = await new DocProposalService().createFromInstruction({
                userId: session.userId,
                instruction: turn.docInstruction,
                progressKey: progressKey,
            });
            const hasOps = proposal.ops.length > 0 || proposal.duplicates.length > 0;
            const reply = hasOps
                ? turn.reply || `I've prepared this for you to review — nothing changes until you approve it.\n\n**${proposal.summary}**`
                : proposal.warnings[0] ?? "I couldn't work out a change to make from that — can you say a bit more about what should move where?";
            return NextResponse.json({ reply, proposal: hasOps ? proposal : undefined });
        } catch (planError) {
            console.error('Docs planning from chat failed:', planError);
            const message = planError instanceof AppError ? planError.message : 'Something went wrong while planning';
            return NextResponse.json({ reply: `I tried to prepare that Docs change but couldn't: ${message}` });
        }
    } catch (error) {
        console.error('Assistant chat error:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
