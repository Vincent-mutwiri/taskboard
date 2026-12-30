import type { SessionOptions } from 'iron-session';

/**
 * Iron-session options only — safe for Edge (middleware/proxy). No Node `crypto` imports.
 * Imported by `session.ts` (re-exported) and by `proxy.ts` / `middleware.ts`.
 */
export const sessionOptions: SessionOptions = {
    password: process.env.SESSION_SECRET!,
    cookieName: 'taskboard_session',
    cookieOptions: {
        secure: process.env.NODE_ENV === 'production',
        httpOnly: true,
        maxAge: 60 * 60 * 24 * 7,
        sameSite: 'none', // allow credentialed cross-origin calls (e.g. bug reporter)
    },
};
