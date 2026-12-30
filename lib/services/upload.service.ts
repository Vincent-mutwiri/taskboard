import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { sanitizeFilename } from '../utils/validators';
import { UploadError } from '../utils/errors';

/**
 * Service for uploading files to AWS S3.
 * 
 * Handles:
 * - Bug image uploads (JPEG, PNG, GIF, WebP up to 10MB)
 * - Resource file uploads (various document types up to 50MB)
 * - File type validation (whitelist-based)
 * - File size validation
 * - Unique S3 key generation to prevent overwrites
 * 
 * Security measures:
 * - Validates both MIME type and file extension
 * - Enforces strict file size limits
 * - Sanitizes filenames to prevent path traversal
 * - Uses unique identifiers in S3 keys
 */
export class UploadService {
    private s3Client: S3Client;
    private bucketName: string;

    constructor() {
        this.s3Client = new S3Client({
            region: process.env.AWS_REGION!,
            credentials: {
                accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
                secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
            },
        });
        this.bucketName = process.env.AWS_S3_BUCKET!;
    }

    /**
     * Upload an image attached to any work item (task or bug) to S3.
     * @param file - The image file to upload
     * @param itemId - The ID of the item
     * @returns The S3 URL of the uploaded image
     */
    async uploadItemImage(file: File, itemId: string): Promise<string> {
        this.validateImageFile(file);

        const buffer = Buffer.from(await file.arrayBuffer());
        const timestamp = Date.now();
        const fileExtension = file.name.split('.').pop() || 'jpg';
        const uniqueId = Math.random().toString(36).substring(2, 15);
        const key = `item-images/${itemId}/${timestamp}-${uniqueId}.${fileExtension}`;

        return this.uploadToS3(buffer, key, file.type);
    }

    /**
     * @deprecated Use uploadItemImage instead.
     */
    async uploadBugImage(file: File, itemId: string): Promise<string> {
        return this.uploadItemImage(file, itemId);
    }

    /**
     * Upload a project image to S3
     * @param file - The image file to upload
     * @returns The S3 URL of the uploaded image
     */
    async uploadProjectImage(file: File): Promise<string> {
        this.validateImageFile(file);

        const buffer = Buffer.from(await file.arrayBuffer());
        const timestamp = Date.now();
        const fileExtension = file.name.split('.').pop() || 'jpg';
        const uniqueId = Math.random().toString(36).substring(2, 15);
        const key = `project-images/${timestamp}-${uniqueId}.${fileExtension}`;

        return this.uploadToS3(buffer, key, file.type);
    }

    async uploadFavicon(file: File): Promise<string> {
        this.validateFaviconFile(file);

        const buffer = Buffer.from(await file.arrayBuffer());
        const timestamp = Date.now();
        const fileExtension = file.name.split('.').pop() || 'png';
        const uniqueId = Math.random().toString(36).substring(2, 15);
        const key = `platform/favicon/${timestamp}-${uniqueId}.${fileExtension}`;

        return this.uploadToS3(buffer, key, file.type || 'image/png');
    }

    /**
     * Validates that a file is an image and within size limits.
     * 
     * Security checks:
     * - Validates MIME type against whitelist
     * - Validates file extension as additional security layer
     * - Enforces 10MB size limit for images
     * - Ensures file is not empty
     * 
     * @param file - The file to validate
     * @throws UploadError if validation fails
     * @private
     */
    private validateImageFile(file: File): void {
        // Whitelist of allowed image types
        const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
        const allowedExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];
        const maxSize = 10 * 1024 * 1024; // 10MB

        // Validate MIME type
        if (!allowedTypes.includes(file.type)) {
            throw new UploadError(
                `Invalid file type. Allowed types: JPEG, PNG, GIF, WebP`
            );
        }

        // Validate file extension as additional security check
        const fileName = file.name.toLowerCase();
        const hasValidExtension = allowedExtensions.some(ext => fileName.endsWith(ext));
        if (!hasValidExtension) {
            throw new UploadError(
                `Invalid file extension. Allowed extensions: ${allowedExtensions.join(', ')}`
            );
        }

        // Enforce file size limit
        if (file.size > maxSize) {
            throw new UploadError(`File size exceeds 10MB limit`);
        }

        // Validate file size is not zero
        if (file.size === 0) {
            throw new UploadError('File is empty');
        }
    }

    private validateFaviconFile(file: File): void {
        const allowedTypes = [
            'image/x-icon',
            'image/vnd.microsoft.icon',
            'image/png',
            'image/jpeg',
            'image/webp',
            'image/svg+xml',
        ];
        const allowedExtensions = ['.ico', '.png', '.jpg', '.jpeg', '.webp', '.svg'];
        const maxSize = 1024 * 1024;
        const fileName = file.name.toLowerCase();

        if (!allowedExtensions.some(ext => fileName.endsWith(ext))) {
            throw new UploadError(`Invalid favicon extension. Allowed extensions: ${allowedExtensions.join(', ')}`);
        }

        if (file.type && !allowedTypes.includes(file.type)) {
            throw new UploadError('Invalid favicon file type');
        }

        if (file.size > maxSize) {
            throw new UploadError('Favicon size exceeds 1MB limit');
        }

        if (file.size === 0) {
            throw new UploadError('File is empty');
        }
    }

    /**
     * Upload a resource file to S3
     * @param file - The resource file to upload
     * @param userId - The ID of the user uploading the file
     * @returns The S3 URL of the uploaded resource
     */
    async uploadResource(file: File, userId: string): Promise<string> {
        this.validateResourceFile(file);

        const buffer = Buffer.from(await file.arrayBuffer());
        const timestamp = Date.now();
        const sanitizedFileName = sanitizeFilename(file.name);
        // Generate unique S3 key to prevent overwrites
        const uniqueId = Math.random().toString(36).substring(2, 15);
        const key = `resources/${userId}/${timestamp}-${uniqueId}-${sanitizedFileName}`;

        return this.uploadToS3(buffer, key, file.type);
    }

    /**
     * Upload docs hub media (image / video / file) to S3 so URLs persist across sessions.
     */
    async uploadDocMedia(file: File, userId: string): Promise<string> {
        this.validateDocMediaFile(file);

        const buffer = Buffer.from(await file.arrayBuffer());
        const timestamp = Date.now();
        const sanitizedFileName = sanitizeFilename(file.name);
        const uniqueId = Math.random().toString(36).substring(2, 15);
        const key = `docs-media/${userId}/${timestamp}-${uniqueId}-${sanitizedFileName}`;

        return this.uploadToS3(buffer, key, file.type || 'application/octet-stream');
    }

    private validateDocMediaFile(file: File): void {
        const allowedExtensions = [
            // Images
            '.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg',
            // Video
            '.mp4', '.webm', '.mov', '.m4v', '.ogg',
            // Text / code / docs
            '.md', '.txt', '.csv', '.json', '.xml', '.html', '.css', '.js', '.ts',
            '.jsx', '.tsx', '.yml', '.yaml', '.toml', '.ini', '.log', '.sql', '.sh',
            '.py', '.java', '.c', '.cpp', '.h', '.go', '.rs', '.php', '.rb',
            '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
            '.zip',
        ];
        const maxSize = 50 * 1024 * 1024; // 50MB

        if (file.size === 0) {
            throw new UploadError('File is empty');
        }
        if (file.size > maxSize) {
            throw new UploadError('File size exceeds 50MB limit');
        }

        const fileName = file.name.toLowerCase();
        const hasValidExtension = allowedExtensions.some(ext => fileName.endsWith(ext));
        if (!hasValidExtension) {
            throw new UploadError(
                `Unsupported file type. Use images, video (mp4/webm/mov), documents, or common text/code files.`
            );
        }
    }

    /**
     * Validates that a resource file is within size limits and allowed types.
     * 
     * Allowed file types:
     * - Documents: PDF, Word, Excel, PowerPoint
     * - Text: TXT, CSV, JSON
     * - Archives: ZIP
     * - Images: JPEG, PNG, GIF, WebP, SVG
     * 
     * Security checks:
     * - Validates file extension (primary check)
     * - Validates MIME type if available
     * - Enforces 50MB size limit
     * - Ensures file is not empty
     * 
     * @param file - The file to validate
     * @throws UploadError if validation fails
     * @private
     */
    private validateResourceFile(file: File): void {
        // Whitelist of allowed resource file types
        const allowedTypes = [
            'application/pdf',
            'application/msword',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'application/vnd.ms-excel',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'application/vnd.ms-powerpoint',
            'application/vnd.openxmlformats-officedocument.presentationml.presentation',
            'text/plain',
            'text/csv',
            'application/json',
            'application/zip',
            'application/x-zip-compressed',
            'image/jpeg',
            'image/png',
            'image/gif',
            'image/webp',
            'image/svg+xml',
        ];

        const allowedExtensions = [
            '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
            '.txt', '.csv', '.json', '.zip',
            '.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg'
        ];

        const maxSize = 50 * 1024 * 1024; // 50MB

        // Validate file extension as primary check
        const fileName = file.name.toLowerCase();
        const hasValidExtension = allowedExtensions.some(ext => fileName.endsWith(ext));
        if (!hasValidExtension) {
            throw new UploadError(
                `Invalid file type. Allowed types: PDF, Word, Excel, PowerPoint, Text, CSV, JSON, ZIP, Images`
            );
        }

        // Validate MIME type if available
        if (file.type && !allowedTypes.includes(file.type)) {
            // Some browsers may not set MIME type correctly, so we allow it if extension is valid
            console.warn(`File MIME type ${file.type} not in whitelist, but extension is valid`);
        }

        // Enforce file size limit
        if (file.size > maxSize) {
            throw new UploadError(`File size exceeds 50MB limit`);
        }

        // Validate file size is not zero
        if (file.size === 0) {
            throw new UploadError('File is empty');
        }
    }

    /**
     * Uploads a file buffer to AWS S3.
     * 
     * @param buffer - File data as Buffer
     * @param key - S3 object key (path in bucket)
     * @param contentType - MIME type of the file
     * @returns The public S3 URL of the uploaded file
     * @throws UploadError if upload fails
     * @private
     */
    private async uploadToS3(
        buffer: Buffer,
        key: string,
        contentType: string
    ): Promise<string> {
        try {
            const command = new PutObjectCommand({
                Bucket: this.bucketName,
                Key: key,
                Body: buffer,
                ContentType: contentType,
            });

            await this.s3Client.send(command);

            // Return the S3 URL
            return `https://${this.bucketName}.s3.${process.env.AWS_REGION}.amazonaws.com/${key}`;
        } catch (error) {
            console.error('S3 upload error:', error);
            throw new UploadError(
                'Failed to upload file to storage',
                error instanceof Error ? error : undefined
            );
        }
    }
}
