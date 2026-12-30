import { NextRequest, NextResponse } from 'next/server';
import { DocProposalService, MAX_INTAKE_FILES } from '@/lib/docs-ai/proposal.service';
import { MAX_INTAKE_FILE_BYTES, type IncomingFile } from '@/lib/docs-ai/extract';
import { docAiError, guardDocAi } from '@/lib/docs-ai/route-helpers';
import { ValidationError } from '@/lib/utils/errors';

/** Reading several PDFs plus planning can take well over a minute. */
export const maxDuration = 120;

/**
 * POST /api/assistant/docs/intake
 * multipart: files (1..10), note?, pastedText?, pastedTitle?, progressKey?
 * Reads the documents, checks duplicates, plans placement. Nothing is written
 * to Docs — returns a pending proposal for the user to approve.
 */
export async function POST(request: NextRequest) {
    try {
        const session = await guardDocAi(request);
        const form = await request.formData();

        const rawFiles = form.getAll('files').filter((f): f is File => f instanceof File && f.size > 0);
        if (rawFiles.length > MAX_INTAKE_FILES) {
            throw new ValidationError(`Upload at most ${MAX_INTAKE_FILES} files at a time`);
        }
        const tooBig = rawFiles.find(f => f.size > MAX_INTAKE_FILE_BYTES);
        if (tooBig) {
            throw new ValidationError(`${tooBig.name} is larger than ${MAX_INTAKE_FILE_BYTES / 1024 / 1024}MB`);
        }

        const files: IncomingFile[] = await Promise.all(
            rawFiles.map(async f => ({ name: f.name, type: f.type, size: f.size, buffer: Buffer.from(await f.arrayBuffer()) })),
        );
        const str = (key: string, max: number) => {
            const v = form.get(key);
            return typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined;
        };
        const pastedText = str('pastedText', 500_000);

        const proposal = await new DocProposalService().createFromUpload({
            userId: session.userId,
            files,
            note: str('note', 2000),
            pastedText: pastedText ? { text: pastedText, title: str('pastedTitle', 140) } : undefined,
            progressKey: str('progressKey', 64),
        });
        return NextResponse.json({ proposal }, { status: 201 });
    } catch (error) {
        return docAiError(error);
    }
}
