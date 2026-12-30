import { NextRequest, NextResponse } from 'next/server';
import { GoogleOAuthService } from '@/lib/auth/google-oauth';
import { getGoogleRedirectUri } from '@/lib/auth/oauth-redirect';

export async function GET(request: NextRequest) {
    try {
        const clientId = process.env.GOOGLE_CLIENT_ID;
        const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
        if (!clientId || !clientSecret) {
            console.error('Google OAuth: missing GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET');
            return NextResponse.json(
                { error: 'Google sign-in is not configured on this server.' },
                { status: 503 }
            );
        }

        const redirectUri = getGoogleRedirectUri(request);
        const googleOAuth = new GoogleOAuthService({
            clientId,
            clientSecret,
            redirectUri,
        });

        const invitation = request.nextUrl.searchParams.get('invitation');
        const token = request.nextUrl.searchParams.get('token');
        const state = invitation && token
            ? Buffer.from(JSON.stringify({ invitation, token })).toString('base64url')
            : undefined;

        const authUrl = googleOAuth.getAuthorizationUrl({ state });
        return NextResponse.redirect(authUrl);
    } catch (error) {
        console.error('Error initiating Google OAuth:', error);
        return NextResponse.json(
            { error: 'Failed to initiate authentication' },
            { status: 500 }
        );
    }
}
