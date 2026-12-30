import { NextRequest, NextResponse } from 'next/server';
import { GoogleOAuthService } from '@/lib/auth/google-oauth';
import { getGoogleRedirectUri } from '@/lib/auth/oauth-redirect';
import { setSession } from '@/lib/auth/session';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import { AllowedUserRepository } from '@/lib/db/repositories/allowed-user.repository';
import { InvitationRepository } from '@/lib/db/repositories/invitation.repository';
import { DEFAULT_ALLOWED_EMAILS } from '@/lib/db/repositories/allowed-user.repository';
import { hashInvitationToken } from '@/lib/services/invitation.service';

/**
 * GET /api/auth/callback
 * 
 * OAuth 2.0 callback handler for Google authentication.
 * This endpoint is called by Google after user authorizes the application.
 * 
 * Query Parameters:
 * - code: Authorization code from Google (required for success flow)
 * - error: Error code from Google (present if user denies access)
 * 
 * Process Flow:
 * 1. Receives authorization code from Google
 * 2. Exchanges code for access token
 * 3. Fetches user profile from Google
 * 4. Creates new user or updates existing user in database
 * 5. Establishes authenticated session
 * 6. Redirects to dashboard
 * 
 * Response:
 * - 302: Redirects to /dashboard on success
 * - 302: Redirects to /login with error query param on failure
 * 
 * Error Query Params:
 * - oauth_failed: User denied access or OAuth error
 * - no_code: Missing authorization code
 * - access_denied: Email is not on the allowed-users list
 * - account_suspended: User account is suspended
 * - callback_failed: Server error during callback processing
 */
export async function GET(request: NextRequest) {
    try {
        const searchParams = request.nextUrl.searchParams;
        const code = searchParams.get('code');
        const error = searchParams.get('error');
        const state = parseInvitationState(searchParams.get('state'));

        if (error) {
            console.error('OAuth error:', error);
            return NextResponse.redirect(new URL('/login?error=oauth_failed', request.url));
        }

        if (!code) {
            return NextResponse.redirect(new URL('/login?error=no_code', request.url));
        }

        const redirectUri = getGoogleRedirectUri(request);
        const googleOAuth = new GoogleOAuthService({
            clientId: process.env.GOOGLE_CLIENT_ID!,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
            redirectUri,
        });

        // Exchange code for access token
        const accessToken = await googleOAuth.exchangeCodeForToken(code);

        // Get user profile from Google
        const profile = await googleOAuth.getUserProfile(accessToken);

        const allowedUserRepo = new AllowedUserRepository();
        const invitationRepo = new InvitationRepository();
        const allowed = await allowedUserRepo.isEmailAllowed(profile.email);
        if (!allowed) {
            console.warn('OAuth callback rejected: email not in allowlist', profile.email);
            return NextResponse.redirect(new URL('/login?error=access_denied', request.url));
        }

        // Create or update user in database
        const userRepo = new UserRepository();
        const pendingInvitation = await invitationRepo.findPendingForEmail(profile.email);
        const stateInvitation = state?.invitation
            ? await invitationRepo.findById(state.invitation)
            : null;
        const invitationMatchesState = stateInvitation
            && stateInvitation.email === profile.email.toLowerCase()
            && state?.token
            && stateInvitation.tokenHash === hashInvitationToken(state.token);
        const activeInvitation = invitationMatchesState ? stateInvitation : pendingInvitation;
        let user = await userRepo.findByGoogleId(profile.id);

        if (!user) {
            // Check if user exists by email
            user = await userRepo.findByEmail(profile.email);

            if (user) {
                if (user.suspended) {
                    console.warn('OAuth callback rejected: suspended user', profile.email);
                    return NextResponse.redirect(new URL('/login?error=account_suspended', request.url));
                }

                // Update existing user with Google ID
                user = await userRepo.update(user._id, {
                    googleId: profile.id,
                    name: profile.name,
                    avatarUrl: profile.picture,
                    ...(activeInvitation && user.role !== 'admin'
                        ? {
                            role: 'pending' as const,
                            invitationId: activeInvitation._id,
                            invitedByUserId: activeInvitation.invitedByUserId,
                        }
                        : {}),
                });
            } else {
                // Create new user
                user = await userRepo.create({
                    name: profile.name,
                    email: profile.email,
                    googleId: profile.id,
                    avatarUrl: profile.picture,
                    role: activeInvitation
                        ? 'pending'
                        : isDefaultAllowedEmail(profile.email)
                            ? 'admin'
                            : 'member',
                    invitationId: activeInvitation?._id,
                    invitedByUserId: activeInvitation?.invitedByUserId,
                });
            }
        } else {
            if (user.suspended) {
                console.warn('OAuth callback rejected: suspended user', profile.email);
                return NextResponse.redirect(new URL('/login?error=account_suspended', request.url));
            }

            // Update existing user profile
            user = await userRepo.update(user._id, {
                name: profile.name,
                avatarUrl: profile.picture,
            });
        }

        if (!user) {
            throw new Error('Failed to create or update user');
        }

        if (user.suspended) {
            console.warn('OAuth callback rejected: suspended user', profile.email);
            return NextResponse.redirect(new URL('/login?error=account_suspended', request.url));
        }

        if (activeInvitation && user.role === 'pending') {
            await invitationRepo.updateStatus(activeInvitation._id, 'accepted', { invitedUserId: user._id });
        }

        // Set session
        await setSession({
            userId: user._id,
            email: user.email,
            name: user.name,
            avatarUrl: user.avatarUrl,
            role: user.role,
            isAuthenticated: true,
        });

        // Redirect to dashboard
        return NextResponse.redirect(new URL(user.role === 'pending' ? '/pending-approval' : '/dashboard', request.url));
    } catch (error) {
        console.error('Error in OAuth callback:', error);
        return NextResponse.redirect(new URL('/login?error=callback_failed', request.url));
    }
}

function isDefaultAllowedEmail(email: string): boolean {
    return (DEFAULT_ALLOWED_EMAILS as readonly string[]).includes(email.toLowerCase());
}

function parseInvitationState(state: string | null): { invitation?: string; token?: string } | null {
    if (!state) return null;
    try {
        const parsed = JSON.parse(Buffer.from(state, 'base64url').toString('utf8'));
        if (!parsed || typeof parsed !== 'object') return null;
        return {
            invitation: typeof parsed.invitation === 'string' ? parsed.invitation : undefined,
            token: typeof parsed.token === 'string' ? parsed.token : undefined,
        };
    } catch {
        return null;
    }
}
