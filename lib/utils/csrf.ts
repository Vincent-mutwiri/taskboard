/**
 * CSRF (Cross-Site Request Forgery) protection utilities
 * Provides token generation and validation for state-changing operations
 */

import { randomBytes, createHash } from 'crypto';

/**
 * Generate a cryptographically secure CSRF token
 * @returns A random token string
 */
export function generateCsrfToken(): string {
    return randomBytes(32).toString('hex');
}

/**
 * Hash a CSRF token for storage
 * Tokens should be hashed before storing in session/database
 * @param token - The token to hash
 * @returns The hashed token
 */
export function hashCsrfToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
}

/**
 * Verify a CSRF token against a stored hash
 * @param token - The token to verify
 * @param hashedToken - The stored hashed token
 * @returns True if token is valid, false otherwise
 */
export function verifyCsrfToken(token: string, hashedToken: string): boolean {
    if (!token || !hashedToken) {
        return false;
    }

    const tokenHash = hashCsrfToken(token);

    // Use timing-safe comparison to prevent timing attacks
    return timingSafeEqual(tokenHash, hashedToken);
}

/**
 * Timing-safe string comparison
 * Prevents timing attacks by ensuring comparison takes constant time
 * @param a - First string
 * @param b - Second string
 * @returns True if strings are equal, false otherwise
 */
function timingSafeEqual(a: string, b: string): boolean {
    if (a.length !== b.length) {
        return false;
    }

    let result = 0;
    for (let i = 0; i < a.length; i++) {
        result |= a.charCodeAt(i) ^ b.charCodeAt(i);
    }

    return result === 0;
}

/**
 * CSRF token configuration
 */
export const CSRF_TOKEN_HEADER = 'x-csrf-token';
export const CSRF_TOKEN_COOKIE = 'csrf_token';
export const CSRF_TOKEN_SESSION_KEY = 'csrfToken';

/**
 * Check if a request method requires CSRF protection
 * @param method - HTTP method
 * @returns True if method requires CSRF protection
 */
export function requiresCsrfProtection(method: string): boolean {
    const safeMethods = ['GET', 'HEAD', 'OPTIONS'];
    return !safeMethods.includes(method.toUpperCase());
}
