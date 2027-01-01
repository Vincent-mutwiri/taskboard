/** Primary app navigation (dashboard layout). */
export const DASHBOARD_NAV_ITEMS = [
    { href: '/dashboard', label: 'Dashboard' },
    { href: '/projects', label: 'Projects' },
    { href: '/settings', label: 'Settings' },
] as const;

export const ADMIN_NAV_ITEMS = [
    { href: '/admin/deletion-requests', label: 'Deletion Requests' },
] as const;
