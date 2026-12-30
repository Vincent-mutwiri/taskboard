/**
 * CSRF middleware for API routes
 * Validates CSRF tokens for state-changing operations
 */

import { NextRequest } from 'next/server';
import { validateCsrfToken } from '@/lib/auth/session';
import { requiresCsrfProtection, CSRF_TOKEN_HEADER } from './csrf';
import { AuthorizationError } from './errors';

/**
 * Validate CSRF token from request
 * Throws AuthorizationError if token is invalid or missing
 * @param request - The Next.js request object
 */
export async function validateCsrfFromRequest(request: NextRequest): Promise<void> {
    // Only validate for state-changing methods
    if (!requiresCsrfProtection(request.method)) {
        return;
    }

    // Get token from header
    const token = request.headers.get(CSRF_TOKEN_HEADER);

    if (!token) {
        throw new AuthorizationError('CSRF token is required for this operation');
    }

    const isValid = await validateCsrfToken(token);

    if (!isValid) {
        throw new AuthorizationError('Invalid CSRF token');
    }
}

/**
 * Higher-order function to wrap API route handlers with CSRF protection
 * @param handler - The API route handler function
 * @returns Wrapped handler with CSRF validation
 */
export function withCsrfProtection<T extends any[]>(
    handler: (request: NextRequest, ...args: T) => Promise<Response>
) {
    return async (request: NextRequest, ...args: T): Promise<Response> => {
        await validateCsrfFromRequest(request);
        return handler(request, ...args);
    };
}
