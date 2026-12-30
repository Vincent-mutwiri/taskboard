import { GoogleOAuthService, GoogleUserProfile } from '@/lib/auth/google-oauth';
import { setSession, destroySession } from '@/lib/auth/session';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import { AllowedUserRepository } from '@/lib/db/repositories/allowed-user.repository';
import { User } from '@/lib/types/user.types';

/**
 * Authentication service that handles user authentication flows.
 * Manages Google OAuth integration, user creation/updates, and session management.
 */
export class AuthService {
    private userRepo: UserRepository;
    private allowedUserRepo: AllowedUserRepository;
    private googleOAuth: GoogleOAuthService;

    constructor() {
        this.userRepo = new UserRepository();
        this.allowedUserRepo = new AllowedUserRepository();
        this.googleOAuth = new GoogleOAuthService({
            clientId: process.env.GOOGLE_CLIENT_ID!,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
            redirectUri: process.env.GOOGLE_REDIRECT_URI!,
        });
    }

    /**
     * Handles the Google OAuth callback after user authorization.
     * Exchanges the authorization code for user profile, creates or updates the user,
     * and establishes an authenticated session.
     * 
     * @param code - Authorization code received from Google OAuth
     * @returns The authenticated user object
     * @throws Error if token exchange fails or user creation/update fails
     */
    async handleGoogleCallback(code: string): Promise<User> {
        // Exchange authorization code for access token
        const accessToken = await this.googleOAuth.exchangeCodeForToken(code);

        // Get user profile from Google
        const profile = await this.googleOAuth.getUserProfile(accessToken);

        const allowed = await this.allowedUserRepo.isEmailAllowed(profile.email);
        if (!allowed) {
            throw new Error('Email is not authorized to sign in');
        }

        // Create or update user in database
        const user = await this.createOrUpdateUser(profile);
        if (user.suspended) {
            throw new Error('Account is suspended');
        }

        // Set session
        await setSession({
            userId: user._id,
            email: user.email,
            name: user.name,
            avatarUrl: user.avatarUrl,
            isAuthenticated: true,
        });

        return user;
    }

    /**
     * Creates a new user or updates an existing user based on Google profile.
     * 
     * Business logic:
     * 1. First tries to find user by Google ID (most reliable identifier)
     * 2. If not found, checks if user exists by email (handles account linking)
     * 3. If found by email, updates with Google ID to link accounts
     * 4. If not found at all, creates a new user
     * 5. If found by Google ID, updates profile with latest info from Google
     * 
     * @param profile - Google user profile information
     * @returns The created or updated user object
     * @throws Error if user update fails
     * @private
     */
    private async createOrUpdateUser(profile: GoogleUserProfile): Promise<User> {
        // Try to find user by Google ID
        let user = await this.userRepo.findByGoogleId(profile.id);

        if (!user) {
            // Check if user exists by email
            user = await this.userRepo.findByEmail(profile.email);

            if (user) {
                if (user.suspended) {
                    throw new Error('Account is suspended');
                }

                // Update existing user with Google ID
                const updated = await this.userRepo.update(user._id, {
                    googleId: profile.id,
                    name: profile.name,
                    avatarUrl: profile.picture,
                });

                if (!updated) {
                    throw new Error('Failed to update user');
                }

                return updated;
            } else {
                // Create new user
                user = await this.userRepo.create({
                    name: profile.name,
                    email: profile.email,
                    googleId: profile.id,
                    avatarUrl: profile.picture,
                });
            }
        } else {
            if (user.suspended) {
                throw new Error('Account is suspended');
            }

            // Update existing user profile
            const updated = await this.userRepo.update(user._id, {
                name: profile.name,
                avatarUrl: profile.picture,
            });

            if (!updated) {
                throw new Error('Failed to update user');
            }

            return updated;
        }

        return user;
    }

    /**
     * Logs out the current user by destroying their session.
     * Clears all session data and invalidates the session cookie.
     */
    async logout(): Promise<void> {
        await destroySession();
    }
}
