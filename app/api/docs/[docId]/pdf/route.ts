import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/session';
import { DocService } from '@/lib/services/doc.service';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import { AuthenticationError, formatErrorResponse, NotFoundError, ValidationError } from '@/lib/utils/errors';
import { generateDocPdf, generatePlainLanguagePdf } from '@/lib/docs/generate-pdf';
import { guardDocAi } from '@/lib/docs-ai/route-helpers';
import { stripEmojis } from '@/lib/docs-ai/plain-language';

const docService = new DocService();

type Context = { params: Promise<{ docId: string }> };

function pdfFileName(title: string, suffix = ''): string {
    const safe = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'doc';
    return `${safe}${suffix}.pdf`;
}

const PlainPdfSchema = z.object({
    title: z.string().trim().min(1).max(200),
    summary: z.string().max(1000).optional(),
    content: z.string().trim().min(1).max(150_000),
    glossary: z.array(z.object({ term: z.string().max(200), meaning: z.string().max(1000) })).max(60).optional(),
});

/**
 * POST /api/docs/[docId]/pdf
 * Renders a reviewed plain-language version (sent in the body) as a one-off
 * download. Nothing is saved.
 */
export async function POST(request: NextRequest, { params }: Context) {
    try {
        await guardDocAi(request);
        const { docId } = await params;
        const node = await docService.getNode(docId);
        if (!node) throw new NotFoundError('Doc node');

        const parsed = PlainPdfSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) throw new ValidationError('Invalid document', parsed.error.flatten());
        const v = parsed.data;

        const pdf = await generatePlainLanguagePdf(node, {
            title: stripEmojis(v.title),
            summary: v.summary ? stripEmojis(v.summary) : undefined,
            content: stripEmojis(v.content),
            glossary: v.glossary?.map(g => ({ term: stripEmojis(g.term), meaning: stripEmojis(g.meaning) })),
        });
        return new NextResponse(new Uint8Array(pdf), {
            status: 200,
            headers: {
                'Content-Type': 'application/pdf',
                'Content-Disposition': `attachment; filename="${pdfFileName(node.title, '-plain-language')}"`,
                'Cache-Control': 'private, no-store',
            },
        });
    } catch (error) {
        console.error('Error generating plain-language PDF:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}

/**
 * GET /api/docs/[docId]/pdf
 *
 * Generates and streams a PDF for the requested doc.
 * Auth: iron-session cookie (same as all other GET routes — works with
 * plain <a href download> navigation since the browser sends the cookie).
 *
 * PDF content always uses the raw markdown value regardless of client-side
 * secret masking — see lib/docs/generate-pdf.ts for the rationale.
 */
export async function GET(_request: NextRequest, { params }: Context) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) throw new AuthenticationError();

        const { docId } = await params;
        const node = await docService.getNode(docId);
        if (!node) throw new NotFoundError('Doc node');

        // Resolve the author name for the PDF metadata line
        let updatedByName: string | undefined;
        if (node.updatedByUserId) {
            const users = await new UserRepository().findByIds([node.updatedByUserId]);
            updatedByName = users[0]?.name;
        }

        const pdfBuffer = await generateDocPdf(node, updatedByName);

        return new NextResponse(new Uint8Array(pdfBuffer), {
            status: 200,
            headers: {
                'Content-Type': 'application/pdf',
                'Content-Disposition': `attachment; filename="${pdfFileName(node.title)}"`,
                'Cache-Control': 'private, no-store',
            },
        });
    } catch (error) {
        console.error('Error generating doc PDF:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
