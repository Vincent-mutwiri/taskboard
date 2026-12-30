import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { requireApprovedMember } from '@/lib/auth/permissions';
import { UploadService } from '@/lib/services/upload.service';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';
import { formatErrorResponse } from '@/lib/utils/errors';

/**
 * Persist docs hub media (image / video / file) to S3.
 * Returns a durable public URL for storage on DocNode.mediaUrl.
 */
export async function POST(request: NextRequest) {
    try {
        const session = await getSession();
        requireApprovedMember(session);
        await validateCsrfFromRequest(request);

        const formData = await request.formData();
        const file = formData.get('file');

        if (!(file instanceof File)) {
            return NextResponse.json({ error: { message: 'No file provided' } }, { status: 400 });
        }

        const uploadService = new UploadService();
        const url = await uploadService.uploadDocMedia(file, session.userId);

        return NextResponse.json({
            success: true,
            url,
            fileName: file.name,
            fileType: file.type,
            fileSize: file.size,
        });
    } catch (error) {
        console.error('Docs media upload error:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
