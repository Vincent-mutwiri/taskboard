import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { GoogleOAuthService } from '@/lib/auth/google-oauth';
import { getGoogleCalendarRedirectUri } from '@/lib/auth/oauth-redirect';

const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events';

export async function GET(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            return NextResponse.redirect(new URL('/login', request.url));
        }

        const clientId = process.env.GOOGLE_CLIENT_ID;
        const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
        if (!clientId || !clientSecret) {
            return NextResponse.json({ error: 'Google OAuth is not configured' }, { status: 503 });
        }

        const googleOAuth = new GoogleOAuthService({
            clientId,
            clientSecret,
            redirectUri: getGoogleCalendarRedirectUri(request),
        });
        const authUrl = googleOAuth.getAuthorizationUrl({
            scope: CALENDAR_SCOPE,
            accessType: 'offline',
            prompt: 'consent',
            includeGrantedScopes: true,
        });
        return NextResponse.redirect(authUrl);
    } catch (error) {
        console.error('Failed to initiate Google Calendar OAuth:', error);
        return NextResponse.json({ error: 'Failed to connect Google Calendar' }, { status: 500 });
    }
}
