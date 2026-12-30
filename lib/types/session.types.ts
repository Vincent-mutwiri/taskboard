export interface SessionData {
    userId: string;
    email: string;
    name: string;
    avatarUrl?: string;
    role?: 'admin' | 'member' | 'pending';
    isAuthenticated: boolean;
    csrfToken?: string; // Hashed CSRF token for validation
}
