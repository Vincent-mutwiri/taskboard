import { z } from 'zod';
import { ResourceKind } from '@/lib/types/resource.types';

/**
 * Allowed file types for resources
 */
const ALLOWED_FILE_TYPES = [
    // Documents
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    // Text
    'text/plain',
    'text/csv',
    'text/markdown',
    // Images
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'image/svg+xml',
    // Archives
    'application/zip',
    'application/x-zip-compressed',
    'application/x-rar-compressed',
    // Other
    'application/json',
    'application/xml',
];

/**
 * Maximum file size for resources (50MB)
 */
const MAX_FILE_SIZE = 50 * 1024 * 1024;

/**
 * Schema for creating a new resource
 */
export const CreateResourceSchema = z.object({
    title: z.string().trim().max(140).optional(),
    description: z.string().trim().max(500).optional(),
    kind: z.enum(['link', 'video', 'pdf', 'file']).optional(),
    externalUrl: z.string().trim().url().optional(),
    projectId: z.string().optional(),
    projectIds: z.array(z.string()).optional(),
});

export const RESOURCE_KINDS: ResourceKind[] = ['link', 'video', 'pdf', 'file'];

/**
 * Validate file type
 */
export function validateFileType(fileType: string): boolean {
    return ALLOWED_FILE_TYPES.includes(fileType);
}

/**
 * Validate file size
 */
export function validateFileSize(fileSize: number): boolean {
    return fileSize > 0 && fileSize <= MAX_FILE_SIZE;
}

/**
 * Validate resource file
 */
export function validateResourceFile(file: File): { valid: boolean; error?: string } {
    if (!validateFileSize(file.size)) {
        return {
            valid: false,
            error: `File size exceeds 50MB limit. Current size: ${(file.size / (1024 * 1024)).toFixed(2)}MB`,
        };
    }

    if (!validateFileType(file.type)) {
        return {
            valid: false,
            error: `File type '${file.type}' is not allowed. Please upload a supported file type.`,
        };
    }

    return { valid: true };
}

export type CreateResourceInput = z.infer<typeof CreateResourceSchema>;
