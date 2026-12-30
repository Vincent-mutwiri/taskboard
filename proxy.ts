import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getIronSession } from 'iron-session';
import type { SessionData } from '@/lib/types/session.types';

/**
 * Next.js 16+: use `proxy.ts` + `export function proxy` (not `middleware.ts`).
 * Runs on the Node.js runtime, so iron-session reads the same cookies as Route Handlers / RSC.
 *
 * sessionOptions is built inline (not imported as a module-level constant) so that
 * process.env.SESSION_SECRET is read at call time — reading it at module load time
 * causes iron-session's "Missing password" error in the proxy runtime.
 */
export async function proxy(request: NextRequest) {
    const response = NextResponse.next();
    const session = await getIronSession<SessionData>(request, response, {
        password: process.env.SESSION_SECRET!,
        cookieName: 'taskboard_session',
        cookieOptions: {
            secure: process.env.NODE_ENV === 'production',
            httpOnly: true,
            maxAge: 60 * 60 * 24 * 7,
            sameSite: 'none',
        },
    });
    const isAuthenticated = Boolean(session.isAuthenticated);

    const { pathname } = request.nextUrl;

    // Cross-origin API access (e.g. an external bug reporter) for
    // allowlisted origins. Preflights get a bare 204; other API responses
    // get CORS headers so credentialed fetch() works from the browser.
    if (pathname.startsWith('/api/')) {
        const origin = request.headers.get('origin') || '';
        const allowed = (process.env.ALLOWED_CROSS_ORIGINS || '')
            .split(',')
            .map((o) => o.trim())
            .filter(Boolean);

        if (allowed.includes(origin)) {
            if (request.method === 'OPTIONS') {
                return new NextResponse(null, {
                    status: 204,
                    headers: {
                        'Access-Control-Allow-Origin': origin,
                        'Access-Control-Allow-Credentials': 'true',
                        'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
                        'Access-Control-Allow-Headers': 'Content-Type, X-CSRF-Token, X-API-Key',
                        'Access-Control-Max-Age': '86400',
                    },
                });
            }
            response.headers.set('Access-Control-Allow-Origin', origin);
            response.headers.set('Access-Control-Allow-Credentials', 'true');
        }
        return response;
    }

    const protectedRoutes = ['/dashboard', '/projects', '/resources', '/settings', '/activity', '/meetings', '/chat', '/assistant', '/leaderboard', '/docs', '/people'];
    const isProtectedRoute = protectedRoutes.some((route) => pathname.startsWith(route));

    const authRoutes = ['/login'];
    const isAuthRoute = authRoutes.some((route) => pathname.startsWith(route));

    if (isProtectedRoute && !isAuthenticated) {
        const loginUrl = new URL('/login', request.url);
        loginUrl.searchParams.set('redirect', pathname);
        return NextResponse.redirect(loginUrl);
    }

    if (isProtectedRoute && session.role === 'pending') {
        const ownPeoplePage = pathname === `/people/${session.userId}`;
        if (!ownPeoplePage) {
            return NextResponse.redirect(new URL('/pending-approval', request.url));
        }
    }

    if (isAuthRoute && isAuthenticated) {
        return NextResponse.redirect(new URL(session.role === 'pending' ? '/pending-approval' : '/dashboard', request.url));
    }

    return response;
}

export default proxy;

export const config = {
    matcher: [
        '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
    ],
};
