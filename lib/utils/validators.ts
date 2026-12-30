/**
 * Input validation and sanitization utilities
 * Provides functions to sanitize user inputs and validate data formats
 */

/**
 * Sanitize a string by removing potentially dangerous characters
 * Prevents XSS attacks by escaping HTML entities
 */
export function sanitizeString(input: string): string {
    if (typeof input !== 'string') {
        return '';
    }

    return input
        .trim()
        .replace(/[<>]/g, '') // Remove angle brackets
        .replace(/javascript:/gi, '') // Remove javascript: protocol
        .replace(/on\w+=/gi, ''); // Remove event handlers like onclick=
}

/**
 * Sanitize HTML content by escaping special characters
 * Converts HTML entities to prevent XSS
 */
export function escapeHtml(input: string): string {
    if (typeof input !== 'string') {
        return '';
    }

    const htmlEntities: Record<string, string> = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#x27;',
        '/': '&#x2F;',
    };

    return input.replace(/[&<>"'/]/g, (char) => htmlEntities[char] || char);
}

/**
 * Validate email format using RFC 5322 compliant regex
 * Returns true if email is valid, false otherwise
 */
export function isValidEmail(email: string): boolean {
    if (typeof email !== 'string') {
        return false;
    }

    // RFC 5322 compliant email regex (simplified)
    const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

    return emailRegex.test(email) && email.length <= 254;
}

/**
 * Validate and sanitize email address
 * Returns sanitized email or throws error if invalid
 */
export function validateEmail(email: string): string {
    const sanitized = email.trim().toLowerCase();

    if (!isValidEmail(sanitized)) {
        throw new Error('Invalid email format');
    }

    return sanitized;
}

/**
 * Sanitize a filename by removing dangerous characters
 * Prevents directory traversal and other file system attacks
 */
export function sanitizeFilename(filename: string): string {
    if (typeof filename !== 'string') {
        return 'unnamed';
    }

    return filename
        .replace(/[^a-zA-Z0-9._-]/g, '_') // Replace special chars with underscore
        .replace(/\.{2,}/g, '.') // Remove multiple dots (prevent directory traversal)
        .replace(/^\.+/, '') // Remove leading dots
        .substring(0, 255); // Limit length
}

/**
 * Sanitize a URL by validating protocol and format
 * Only allows http and https protocols
 */
export function sanitizeUrl(url: string): string {
    if (typeof url !== 'string') {
        return '';
    }

    try {
        const parsed = new URL(url);

        // Only allow http and https protocols
        if (!['http:', 'https:'].includes(parsed.protocol)) {
            throw new Error('Invalid protocol');
        }

        return parsed.toString();
    } catch {
        return '';
    }
}

/**
 * Sanitize an array of strings
 * Removes empty strings and sanitizes each element
 */
export function sanitizeStringArray(arr: unknown): string[] {
    if (!Array.isArray(arr)) {
        return [];
    }

    return arr
        .filter((item): item is string => typeof item === 'string')
        .map(sanitizeString)
        .filter(item => item.length > 0);
}

/**
 * Sanitize user input object by applying sanitization to all string fields
 * Recursively sanitizes nested objects
 */
export function sanitizeObject<T extends Record<string, any>>(obj: T): T {
    if (typeof obj !== 'object' || obj === null) {
        return obj;
    }

    const sanitized: any = Array.isArray(obj) ? [] : {};

    for (const key in obj) {
        const value = obj[key];

        if (typeof value === 'string') {
            sanitized[key] = sanitizeString(value);
        } else if (Array.isArray(value)) {
            sanitized[key] = value.map((item: any) =>
                typeof item === 'string' ? sanitizeString(item) :
                    typeof item === 'object' ? sanitizeObject(item) : item
            );
        } else if (typeof value === 'object' && value !== null) {
            sanitized[key] = sanitizeObject(value);
        } else {
            sanitized[key] = value;
        }
    }

    return sanitized;
}

/**
 * Validate MongoDB ObjectId format
 * Returns true if valid ObjectId, false otherwise
 */
export function isValidObjectId(id: string): boolean {
    if (typeof id !== 'string') {
        return false;
    }

    // MongoDB ObjectId is 24 character hex string
    return /^[0-9a-fA-F]{24}$/.test(id);
}

/**
 * Sanitize and validate a MongoDB ObjectId
 * Throws error if invalid
 */
export function validateObjectId(id: string, fieldName: string = 'ID'): string {
    if (!isValidObjectId(id)) {
        throw new Error(`Invalid ${fieldName} format`);
    }

    return id;
}
