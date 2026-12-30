import { getIronSession } from 'iron-session';
import { cookies } from 'next/headers';
import { SessionData } from '@/lib/types/session.types';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import { generateCsrfToken, hashCsrfToken } from '@/lib/utils/csrf';
import { sessionOptions } from './session-config';

export { sessionOptions } from './session-config';

/**
 * Default session data for unauthenticated users.
 */
const defaultSession: SessionData = {
    userId: '',
    email: '',
    name: '',
    avatarUrl: undefined,
    role: undefined,
    isAuthenticated: false,
    csrfToken: undefined,
};

/**
 * Retrieves the current session data.
 * Returns default unauthenticated session if no valid session exists.
 * 
 * @returns Session data including user info and authentication status
 */
export async function getSession(): Promise<SessionData> {
    const cookieStore = await cookies();
    const session = await getIronSession<SessionData>(cookieStore, sessionOptions);

    if (!session.isAuthenticated) {
        return defaultSession;
    }

    const user = await new UserRepository().findById(session.userId);
    if (!user || user.suspended) {
        session.destroy();
        return defaultSession;
    }

    session.role = user.role;

    return session;
}

/**
 * Creates or updates a session with the provided data.
 * Automatically generates a CSRF token if not provided.
 * 
 * @param data - Session data to store (user info, authentication status)
 */
export async function setSession(data: SessionData): Promise<void> {
    const cookieStore = await cookies();
    const session = await getIronSession<SessionData>(cookieStore, sessionOptions);

    session.userId = data.userId;
    session.email = data.email;
    session.name = data.name;
    session.avatarUrl = data.avatarUrl;
    session.role = data.role;
    session.isAuthenticated = data.isAuthenticated;

    // Generate and store CSRF token if not provided
    if (!data.csrfToken) {
        const token = generateCsrfToken();
        session.csrfToken = hashCsrfToken(token);
    } else {
        session.csrfToken = data.csrfToken;
    }

    await session.save();
}

/**
 * Destroys the current session and clears the session cookie.
 * Used for logout functionality.
 */
export async function destroySession(): Promise<void> {
    const cookieStore = await cookies();
    const session = await getIronSession<SessionData>(cookieStore, sessionOptions);

    session.destroy();
}

/**
 * Generates a fresh CSRF token for the current session.
 * Stores the hashed version in the session and returns the unhashed token.
 * 
 * The unhashed token should be included in forms and validated on submission.
 * 
 * @returns The unhashed CSRF token to be used in forms
 */
export async function getCsrfToken(): Promise<string> {
    const cookieStore = await cookies();
    const session = await getIronSession<SessionData>(cookieStore, sessionOptions);

    // Generate new token
    const token = generateCsrfToken();

    // Store hashed version in session
    session.csrfToken = hashCsrfToken(token);
    await session.save();

    // Return unhashed token for client use
    return token;
}

/**
 * Validates a CSRF token against the stored session token.
 * Uses timing-safe comparison to prevent timing attacks.
 * 
 * @param token - The unhashed token to validate (from form submission)
 * @returns True if the token is valid, false otherwise
 */
export async function validateCsrfToken(token: string): Promise<boolean> {
    const session = await getSession();

    if (!session.isAuthenticated || !session.csrfToken) {
        return false;
    }

    const tokenHash = hashCsrfToken(token);

    // Timing-safe comparison
    return timingSafeEqual(tokenHash, session.csrfToken);
}

/**
 * Performs timing-safe string comparison to prevent timing attacks.
 * Compares two strings in constant time regardless of where they differ.
 * 
 * @param a - First string to compare
 * @param b - Second string to compare
 * @returns True if strings are equal, false otherwise
 * @private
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
