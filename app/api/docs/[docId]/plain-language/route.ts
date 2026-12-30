import { NextRequest, NextResponse } from 'next/server';
import { DocService } from '@/lib/services/doc.service';
import { resolveDocPdfContent } from '@/lib/docs/generate-pdf';
import { rewriteInPlainLanguage } from '@/lib/docs-ai/plain-language';
import { docAiError, guardDocAi } from '@/lib/docs-ai/route-helpers';
import { AppError, NotFoundError } from '@/lib/utils/errors';

export const maxDuration = 120;

type Context = { params: Promise<{ docId: string }> };

/**
 * POST /api/docs/[docId]/plain-language
 * AI rewrite of the doc for non-technical readers. Returned for review and a
 * one-off PDF download — never written back to Docs.
 */
export async function POST(request: NextRequest, { params }: Context) {
    try {
        await guardDocAi(request);
        const { docId } = await params;
        const node = await new DocService().getNode(docId);
        if (!node) throw new NotFoundError('Doc');

        const { body, readable } = await resolveDocPdfContent(node);
        if (!readable) {
            throw new AppError('This file has no readable text to rewrite — download the original instead', 422, 'PLAIN_NO_TEXT');
        }

        const version = await rewriteInPlainLanguage({ title: node.title, summary: node.summary, body });
        return NextResponse.json({ version });
    } catch (error) {
        console.error('Plain-language rewrite failed:', error);
        return docAiError(error);
    }
}
