/**
 * Plain session fields passed from the dashboard layout (server) to {@link DashboardHeader} (client).
 * Must be JSON-serializable — do not pass iron-session objects or class instances.
 */
export interface DashboardShellSession {
    userId: string;
    email: string;
    name: string;
    avatarUrl?: string;
    role?: string;
}
