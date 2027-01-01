/**
 * Environment Variable Validation
 * 
 * Validates that all required environment variables are present on application startup.
 * Throws descriptive errors if any required variables are missing.
 */

interface EnvironmentConfig {
    // Application
    APP_BASE_URL: string;
    NODE_ENV: string;

    // Database
    MONGODB_URI: string;
    MONGODB_DB: string;

    // Session
    SESSION_SECRET: string;

    // Google OAuth
    GOOGLE_CLIENT_ID?: string;
    GOOGLE_CLIENT_SECRET?: string;
    GOOGLE_REDIRECT_URI?: string;

    // AWS S3
    AWS_ACCESS_KEY_ID: string;
    AWS_SECRET_ACCESS_KEY: string;
    AWS_REGION: string;
    AWS_S3_BUCKET: string;

    // SMTP
    SMTP_HOST: string;
    SMTP_PORT: string;
    SMTP_USER: string;
    SMTP_PASS: string;
    SMTP_FROM_EMAIL: string;
}

const REQUIRED_ENV_VARS: Array<keyof EnvironmentConfig> = [
    // Application
    'APP_BASE_URL',
    'NODE_ENV',

    // Database
    'MONGODB_URI',
    'MONGODB_DB',

    // Session
    'SESSION_SECRET',

    // Google OAuth
    //'GOOGLE_CLIENT_ID',
    //'GOOGLE_CLIENT_SECRET',
    //'GOOGLE_REDIRECT_URI',

    // AWS S3
    'AWS_ACCESS_KEY_ID',
    'AWS_SECRET_ACCESS_KEY',
    'AWS_REGION',
    'AWS_S3_BUCKET',

    // SMTP
    'SMTP_HOST',
    'SMTP_PORT',
    'SMTP_USER',
    'SMTP_PASS',
    'SMTP_FROM_EMAIL',
];

const ENV_VAR_DESCRIPTIONS: Record<keyof EnvironmentConfig, string> = {
    APP_BASE_URL: 'Base URL of the application (e.g., http://localhost:3000)',
    NODE_ENV: 'Node environment (development, production, or test)',
    MONGODB_URI: 'MongoDB connection string',
    MONGODB_DB: 'MongoDB database name',
    SESSION_SECRET: 'Secret key for encrypting session cookies (minimum 32 characters)',
    GOOGLE_CLIENT_ID: 'Google OAuth Client ID from Google Cloud Console',
    GOOGLE_CLIENT_SECRET: 'Google OAuth Client Secret from Google Cloud Console',
    GOOGLE_REDIRECT_URI: 'OAuth callback URL (must match APP_BASE_URL + /api/auth/callback)',
    AWS_ACCESS_KEY_ID: 'AWS Access Key ID for S3 access',
    AWS_SECRET_ACCESS_KEY: 'AWS Secret Access Key for S3 access',
    AWS_REGION: 'AWS Region where S3 bucket is located (e.g., us-east-1)',
    AWS_S3_BUCKET: 'S3 Bucket name for storing uploaded files',
    SMTP_HOST: 'SMTP server hostname (e.g., smtp.gmail.com)',
    SMTP_PORT: 'SMTP server port (typically 587 for TLS)',
    SMTP_USER: 'SMTP authentication username',
    SMTP_PASS: 'SMTP authentication password',
    SMTP_FROM_EMAIL: 'Email address to use as sender for notifications',
};

class EnvironmentValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'EnvironmentValidationError';
    }
}

/**
 * Validates that all required environment variables are present
 * @throws {EnvironmentValidationError} If any required variables are missing
 */
export function validateEnvironment(): void {
    const missingVars: string[] = [];

    for (const varName of REQUIRED_ENV_VARS) {
        const value = process.env[varName];

        if (!value || value.trim() === '') {
            missingVars.push(varName);
        }
    }

    if (missingVars.length > 0) {
        const errorMessage = buildErrorMessage(missingVars);
        throw new EnvironmentValidationError(errorMessage);
    }

    // Additional validation for specific variables
    validateSessionSecret();
    validateSmtpPort();
}

/**
 * Builds a detailed error message for missing environment variables
 */
function buildErrorMessage(missingVars: string[]): string {
    const lines = [
        '❌ Missing required environment variables:',
        '',
    ];

    for (const varName of missingVars) {
        const description = ENV_VAR_DESCRIPTIONS[varName as keyof EnvironmentConfig];
        lines.push(`  • ${varName}`);
        lines.push(`    ${description}`);
        lines.push('');
    }

    lines.push('Please ensure all required environment variables are set in your .env.local file.');
    lines.push('See .env.example for a template with all required variables.');

    return lines.join('\n');
}

/**
 * Validates that SESSION_SECRET meets minimum length requirement
 */
function validateSessionSecret(): void {
    const sessionSecret = process.env.SESSION_SECRET;

    if (sessionSecret && sessionSecret.length < 32) {
        throw new EnvironmentValidationError(
            'SESSION_SECRET must be at least 32 characters long for security.\n' +
            'Generate a secure secret with: openssl rand -base64 32'
        );
    }
}

/**
 * Validates that SMTP_PORT is a valid number
 */
function validateSmtpPort(): void {
    const smtpPort = process.env.SMTP_PORT;

    if (smtpPort && isNaN(parseInt(smtpPort, 10))) {
        throw new EnvironmentValidationError(
            'SMTP_PORT must be a valid number (typically 587 for TLS or 465 for SSL)'
        );
    }
}

/**
 * Gets a validated environment configuration object
 * @throws {EnvironmentValidationError} If validation fails
 */
export function getEnvironmentConfig(): EnvironmentConfig {
    validateEnvironment();

    return {
        APP_BASE_URL: process.env.APP_BASE_URL!,
        NODE_ENV: process.env.NODE_ENV!,
        MONGODB_URI: process.env.MONGODB_URI!,
        MONGODB_DB: process.env.MONGODB_DB!,
        SESSION_SECRET: process.env.SESSION_SECRET!,
        GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
        GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
        GOOGLE_REDIRECT_URI: process.env.GOOGLE_REDIRECT_URI,
        AWS_ACCESS_KEY_ID: process.env.AWS_ACCESS_KEY_ID!,
        AWS_SECRET_ACCESS_KEY: process.env.AWS_SECRET_ACCESS_KEY!,
        AWS_REGION: process.env.AWS_REGION!,
        AWS_S3_BUCKET: process.env.AWS_S3_BUCKET!,
        SMTP_HOST: process.env.SMTP_HOST!,
        SMTP_PORT: process.env.SMTP_PORT!,
        SMTP_USER: process.env.SMTP_USER!,
        SMTP_PASS: process.env.SMTP_PASS!,
        SMTP_FROM_EMAIL: process.env.SMTP_FROM_EMAIL!,
    };
}
