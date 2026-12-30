import { UploadService } from '@/lib/services/upload.service';
import type { ImageUploader, IncomingFile } from './extract';

function toFile(buffer: Buffer, name: string, type: string): File {
    return new File([new Uint8Array(buffer)], name, { type: type || 'application/octet-stream' });
}

/**
 * Keep the original upload in S3 so the filed page can link back to it.
 * Returns undefined (and the caller adds a warning) when storage fails —
 * filing the extracted text is still useful without the original.
 */
export async function storeOriginal(file: IncomingFile, userId: string): Promise<{ url?: string; error?: string }> {
    try {
        const url = await new UploadService().uploadDocMedia(toFile(file.buffer, file.name, file.type), userId);
        return { url };
    } catch (e) {
        return { error: e instanceof Error ? e.message : 'Upload failed' };
    }
}

export function s3ImageUploader(userId: string): ImageUploader {
    const service = new UploadService();
    return ({ buffer, contentType, name }) => service.uploadDocMedia(toFile(buffer, name, contentType), userId);
}
