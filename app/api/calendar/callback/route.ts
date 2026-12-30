import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { GoogleOAuthService } from '@/lib/auth/google-oauth';
import { getGoogleCalendarRedirectUri } from '@/lib/auth/oauth-redirect';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import { encryptSecret } from '@/lib/utils/secrets';

export async function GET(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            return NextResponse.redirect(new URL('/login', request.url));
        }

        const searchParams = request.nextUrl.searchParams;
        const code = searchParams.get('code');
        const error = searchParams.get('error');
        if (error || !code) {
            return NextResponse.redirect(new URL('/meetings?calendar=connect_failed', request.url));
        }

        const clientId = process.env.GOOGLE_CLIENT_ID;
        const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
        if (!clientId || !clientSecret) {
            return NextResponse.redirect(new URL('/meetings?calendar=config_missing', request.url));
        }

        const googleOAuth = new GoogleOAuthService({
            clientId,
            clientSecret,
            redirectUri: getGoogleCalendarRedirectUri(request),
        });
        const tokens = await googleOAuth.exchangeCodeForTokens(code);

        const userRepo = new UserRepository();
        const user = await userRepo.findById(session.userId);
        if (!user) {
            return NextResponse.redirect(new URL('/meetings?calendar=user_missing', request.url));
        }

        await userRepo.update(user._id, {
            googleCalendarConnected: true,
            googleCalendarRefreshToken: tokens.refresh_token
                ? encryptSecret(tokens.refresh_token)
                : user.googleCalendarRefreshToken,
            googleCalendarScope: tokens.scope,
            googleCalendarConnectedAt: new Date(),
        });

        return NextResponse.redirect(new URL('/meetings?calendar=connected', request.url));
    } catch (error) {
        console.error('Google Calendar callback failed:', error);
        return NextResponse.redirect(new URL('/meetings?calendar=connect_failed', request.url));
    }
}
