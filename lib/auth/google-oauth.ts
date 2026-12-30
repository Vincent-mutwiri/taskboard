/**
 * Configuration for Google OAuth 2.0 authentication.
 */
export interface GoogleOAuthConfig {
    clientId: string;
    clientSecret: string;
    redirectUri: string;
}

/**
 * User profile data returned from Google.
 */
export interface GoogleUserProfile {
    id: string;
    email: string;
    name: string;
    picture?: string;
}

/**
 * Token response from Google OAuth token endpoint.
 */
export interface GoogleTokenResponse {
    access_token: string;
    expires_in: number;
    token_type: string;
    scope: string;
    refresh_token?: string;
}

export interface GoogleAuthorizationUrlOptions {
    scope?: string;
    redirectUri?: string;
    accessType?: 'online' | 'offline';
    prompt?: 'none' | 'consent' | 'select_account';
    state?: string;
    includeGrantedScopes?: boolean;
}

/**
 * Service for handling Google OAuth 2.0 authentication flow.
 * 
 * OAuth Flow:
 * 1. Generate authorization URL and redirect user to Google
 * 2. User authorizes the application
 * 3. Google redirects back with authorization code
 * 4. Exchange code for access token
 * 5. Use access token to fetch user profile
 * 
 * Required Google Cloud Console setup:
 * - Create OAuth 2.0 Client ID
 * - Configure authorized redirect URIs
 * - Enable Google+ API
 */
export class GoogleOAuthService {
    private config: GoogleOAuthConfig;
    private readonly authUrl = 'https://accounts.google.com/o/oauth2/v2/auth';
    private readonly tokenUrl = 'https://oauth2.googleapis.com/token';
    private readonly userInfoUrl = 'https://www.googleapis.com/oauth2/v2/userinfo';

    constructor(config: GoogleOAuthConfig) {
        this.config = config;
    }

    /**
     * Generates the Google OAuth authorization URL.
     * Redirect users to this URL to initiate the OAuth flow.
     * 
     * Requested scopes:
     * - openid: OpenID Connect authentication
     * - email: User's email address
     * - profile: User's basic profile info (name, picture)
     * 
     * @returns The full authorization URL to redirect users to
     */
    getAuthorizationUrl(options?: GoogleAuthorizationUrlOptions): string {
        const params = new URLSearchParams({
            client_id: this.config.clientId,
            redirect_uri: options?.redirectUri ?? this.config.redirectUri,
            response_type: 'code',
            scope: options?.scope ?? 'openid email profile',
            access_type: options?.accessType ?? 'offline',
            prompt: options?.prompt ?? 'consent',
        });
        if (options?.state) {
            params.set('state', options.state);
        }
        if (options?.includeGrantedScopes) {
            params.set('include_granted_scopes', 'true');
        }

        return `${this.authUrl}?${params.toString()}`;
    }
    async exchangeCodeForTokens(code: string): Promise<GoogleTokenResponse> {
        const params = new URLSearchParams({
            code,
            client_id: this.config.clientId,
            client_secret: this.config.clientSecret,
            redirect_uri: this.config.redirectUri,
            grant_type: 'authorization_code',
        });

        const response = await fetch(this.tokenUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: params.toString(),
        });

        if (!response.ok) {
            const error = await response.text();
            throw new Error(`Failed to exchange code for token: ${error}`);
        }

        return response.json();
    }


    /**
     * Exchanges an authorization code for an access token.
     * Called in the OAuth callback after user authorizes the application.
     * 
     * @param code - Authorization code received from Google
     * @returns Access token for making authenticated API requests
     * @throws Error if token exchange fails
     */
    async exchangeCodeForToken(code: string): Promise<string> {
        const data = await this.exchangeCodeForTokens(code);
        return data.access_token;
    }

    /**
     * Fetches the user's profile information from Google.
     * Uses the access token to make an authenticated request.
     * 
     * @param accessToken - Access token obtained from token exchange
     * @returns User profile data including id, email, name, and picture
     * @throws Error if profile fetch fails
     */
    async getUserProfile(accessToken: string): Promise<GoogleUserProfile> {
        const response = await fetch(this.userInfoUrl, {
            headers: {
                Authorization: `Bearer ${accessToken}`,
            },
        });

        if (!response.ok) {
            const error = await response.text();
            throw new Error(`Failed to fetch user profile: ${error}`);
        }

        const data = await response.json();

        return {
            id: data.id,
            email: data.email,
            name: data.name,
            picture: data.picture,
        };
    }
}
