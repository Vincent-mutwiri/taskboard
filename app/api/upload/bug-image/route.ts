import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { UploadService } from '@/lib/services/upload.service';
import { formatErrorResponse, AuthenticationError, ValidationError } from '@/lib/utils/errors';

export async function POST(request: NextRequest) {
    try {
        // Check authentication
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        // Parse form data
        const formData = await request.formData();
        const file = formData.get('file') as File;
        const itemId = formData.get('itemId') as string;

        if (!file) {
            throw new ValidationError('No file provided');
        }

        if (!itemId) {
            throw new ValidationError('Item ID is required');
        }

        // Upload to S3
        const uploadService = new UploadService();
        const s3Url = await uploadService.uploadBugImage(file, itemId);

        return NextResponse.json({
            success: true,
            url: s3Url,
        });
    } catch (error) {
        console.error('Bug image upload error:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
