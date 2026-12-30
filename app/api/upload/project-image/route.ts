import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { UploadService } from '@/lib/services/upload.service';
import { formatErrorResponse, AuthenticationError, ValidationError } from '@/lib/utils/errors';

export async function POST(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        const formData = await request.formData();
        const file = formData.get('image') as File;

        if (!file) {
            throw new ValidationError('No image provided');
        }

        const uploadService = new UploadService();
        const s3Url = await uploadService.uploadProjectImage(file);

        return NextResponse.json({
            success: true,
            imageUrl: s3Url,
        });
    } catch (error) {
        console.error('Project image upload error:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
