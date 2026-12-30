/** Primary app navigation (dashboard layout). */
export const DASHBOARD_NAV_ITEMS = [
    { href: '/dashboard', label: 'Dashboard' },
    { href: '/projects', label: 'Projects' },
    { href: '/roadmaps', label: 'Roadmaps' },
    { href: '/assistant', label: 'AI Assistant' },
    { href: '/chat', label: 'Chat' },
    { href: '/meetings', label: 'Meetings' },
    { href: '/resources', label: 'Resources' },
    { href: '/docs', label: 'Docs' },
    { href: '/people', label: 'People' },
    { href: '/leaderboard', label: 'Leaderboard' },
    { href: '/settings', label: 'Settings' },
] as const;

export const ADMIN_NAV_ITEMS = [
    { href: '/admin/deletion-requests', label: 'Deletion Requests' },
] as const;
