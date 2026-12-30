import { NextRequest, NextResponse } from 'next/server';
import { destroySession } from '@/lib/auth/session';

/** Where to send the browser after a successful logout (form POST shows this page, not JSON). */
function redirectAfterLogout(request: NextRequest) {
    return NextResponse.redirect(new URL('/login', request.url), 303);
}

export async function POST(request: NextRequest) {
    try {
        await destroySession();
        return redirectAfterLogout(request);
    } catch (error) {
        console.error('Error during logout:', error);
        return NextResponse.json(
            { error: 'Failed to logout' },
            { status: 500 }
        );
    }
}

export async function GET(request: NextRequest) {
    try {
        await destroySession();

        return NextResponse.redirect(new URL('/', request.url));
    } catch (error) {
        console.error('Error during logout:', error);
        return NextResponse.redirect(new URL('/', request.url));
    }
}
