import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { UploadService } from '@/lib/services/upload.service';

export async function POST(request: NextRequest) {
    try {
        // Check authentication
        const session = await getSession();
        if (!session.isAuthenticated) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            );
        }

        // Parse form data
        const formData = await request.formData();
        const file = formData.get('file') as File;

        if (!file) {
            return NextResponse.json(
                { error: 'No file provided' },
                { status: 400 }
            );
        }

        // Upload to S3
        const uploadService = new UploadService();
        const s3Url = await uploadService.uploadResource(file, session.userId);

        return NextResponse.json({
            success: true,
            url: s3Url,
            fileName: file.name,
            fileType: file.type,
            fileSize: file.size,
        });
    } catch (error) {
        console.error('Resource upload error:', error);

        const errorMessage = error instanceof Error ? error.message : 'Upload failed';

        return NextResponse.json(
            { error: errorMessage },
            { status: 500 }
        );
    }
}
