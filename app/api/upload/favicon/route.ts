import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { UploadService } from '@/lib/services/upload.service';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';
import { AuthenticationError, ValidationError, formatErrorResponse } from '@/lib/utils/errors';

export async function POST(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        await validateCsrfFromRequest(request);

        const formData = await request.formData();
        const file = formData.get('favicon') as File;

        if (!file) {
            throw new ValidationError('No favicon provided');
        }

        const uploadService = new UploadService();
        const faviconUrl = await uploadService.uploadFavicon(file);

        return NextResponse.json({
            success: true,
            faviconUrl,
        });
    } catch (error) {
        console.error('Favicon upload error:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
