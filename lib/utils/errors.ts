/**
 * Base application error class
 * All custom errors should extend this class
 */
export class AppError extends Error {
    constructor(
        public message: string,
        public statusCode: number,
        public code: string
    ) {
        super(message);
        this.name = this.constructor.name;
        Error.captureStackTrace(this, this.constructor);
    }

    toJSON() {
        return {
            error: {
                message: this.message,
                code: this.code,
                statusCode: this.statusCode,
            },
        };
    }
}

/**
 * Validation error for invalid input data
 * Used when request data fails validation (e.g., Zod schema validation)
 */
export class ValidationError extends AppError {
    constructor(message: string, public details?: unknown) {
        super(message, 400, 'VALIDATION_ERROR');
    }

    toJSON() {
        return {
            error: {
                message: this.message,
                code: this.code,
                statusCode: this.statusCode,
                details: this.details,
            },
        };
    }
}

/**
 * Authentication error for missing or invalid credentials
 * Used when user is not authenticated
 */
export class AuthenticationError extends AppError {
    constructor(message: string = 'Authentication required') {
        super(message, 401, 'AUTHENTICATION_ERROR');
    }
}

/**
 * Authorization error for insufficient permissions
 * Used when authenticated user lacks required permissions
 */
export class AuthorizationError extends AppError {
    constructor(message: string = 'Insufficient permissions') {
        super(message, 403, 'AUTHORIZATION_ERROR');
    }
}

export class GoogleCalendarAuthorizationError extends AppError {
    constructor(message: string = 'Google Calendar authorization expired. Reconnect Google Calendar and try again.') {
        super(message, 400, 'GOOGLE_CALENDAR_REAUTH_REQUIRED');
    }
}

/**
 * Not found error for missing resources
 * Used when requested resource does not exist
 */
export class NotFoundError extends AppError {
    constructor(resource: string) {
        super(`${resource} not found`, 404, 'NOT_FOUND');
    }
}

/**
 * Upload error for file upload failures
 * Used when file upload to S3 or validation fails
 */
export class UploadError extends AppError {
    constructor(message: string, public originalError?: Error) {
        super(message, 500, 'UPLOAD_ERROR');
    }

    toJSON() {
        return {
            error: {
                message: this.message,
                code: this.code,
                statusCode: this.statusCode,
                details: this.originalError?.message,
            },
        };
    }
}

/**
 * Helper function to determine if an error is an AppError
 */
export function isAppError(error: unknown): error is AppError {
    return error instanceof AppError;
}

/**
 * Helper function to format error response for API routes
 */
export function formatErrorResponse(error: unknown) {
    if (isAppError(error)) {
        return {
            status: error.statusCode,
            body: error.toJSON(),
        };
    }

    // Handle Zod validation errors
    if (error && typeof error === 'object' && 'issues' in error) {
        return {
            status: 400,
            body: {
                error: {
                    message: 'Validation failed',
                    code: 'VALIDATION_ERROR',
                    statusCode: 400,
                    details: error,
                },
            },
        };
    }

    // Generic error fallback
    console.error('Unexpected error:', error);
    return {
        status: 500,
        body: {
            error: {
                message: 'An unexpected error occurred',
                code: 'INTERNAL_ERROR',
                statusCode: 500,
            },
        },
    };
}
