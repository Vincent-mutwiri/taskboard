'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { DASHBOARD_NAV_ITEMS, ADMIN_NAV_ITEMS } from '@/lib/nav/dashboard-nav';

// ── Nav icon map (Material Symbols codepoints via text) ────────────────────
const NAV_ICONS: Record<string, string> = {
    '/dashboard':                'space_dashboard',
    '/projects':                 'terminal',
    '/roadmaps':                 'alt_route',
    '/assistant':                'auto_awesome',
    '/chat':                     'forum',
    '/meetings':                 'video_camera_front',
    '/resources':                'inventory_2',
    '/docs':                     'menu_book',
    '/people':                   'group',
    '/leaderboard':              'military_tech',
    '/settings':                 'settings',
    '/admin/deletion-requests':  'delete_sweep',
};

function isNavActive(pathname: string, href: string): boolean {
    if (href === '/dashboard') return pathname === href;
    return pathname.startsWith(href);
}

interface SidebarNavProps {
    className?: string;
    role?: string;
    onNavigate?: () => void;
}

export function SidebarNav({ className = '', role, onNavigate }: SidebarNavProps) {
    const pathname = usePathname();
    const isAdmin = role === 'admin';

    return (
        <nav className={`space-y-0.5 ${className}`}>
            {DASHBOARD_NAV_ITEMS.map((item) => {
                const active = isNavActive(pathname, item.href);
                const icon   = NAV_ICONS[item.href] ?? 'circle';
                // Strip emoji prefix from label
                const label  = item.label.replace(/^[\p{Emoji}\s]+/u, '');

                return (
                    <Link
                        key={item.href}
                        href={item.href}
                        onClick={onNavigate}
                        className={`
                            group flex min-h-[40px] items-center gap-3 rounded-[0.625rem] px-3 py-2
                            text-[14px] leading-5 tracking-[-0.005em] touch-manipulation transition-all duration-150
                            ${active ? 'glass-nav-active' : 'glass-nav-item'}
                        `}
                    >
                        {/* Material Symbol */}
                        <span
                            className="material-symbols-outlined shrink-0 text-[19px] leading-none select-none"
                            aria-hidden="true"
                        >
                            {icon}
                        </span>
                        <span className="truncate">{label}</span>
                    </Link>
                );
            })}

            {isAdmin && (
                <>
                    <div className="my-3 border-t" style={{ borderColor: 'var(--gb-1)' }} />
                    <p
                        className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em]"
                        style={{ color: 'var(--g-outline)', fontFamily: "var(--font-jetbrains, 'JetBrains Mono', monospace)" }}
                    >
                        Admin
                    </p>
                    {ADMIN_NAV_ITEMS.map((item) => {
                        const active = isNavActive(pathname, item.href);
                        const icon   = NAV_ICONS[item.href] ?? 'shield';
                        const label  = item.label.replace(/^[\p{Emoji}\s]+/u, '');

                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                onClick={onNavigate}
                                className={`
                                    group flex min-h-[40px] items-center gap-3 rounded-[0.625rem] px-3 py-2
                                    text-[14px] leading-5 tracking-[-0.005em] touch-manipulation transition-all duration-150
                                    ${active
                                        ? 'bg-[rgba(255,180,171,0.12)] border border-[rgba(255,180,171,0.25)] text-[#ffb4ab] font-semibold shadow-[0_0_14px_rgba(255,100,80,0.12)]'
                                        : 'glass-nav-item'}
                                `}
                            >
                                <span className="material-symbols-outlined shrink-0 text-[19px] leading-none select-none" aria-hidden="true">
                                    {icon}
                                </span>
                                <span className="truncate">{label}</span>
                            </Link>
                        );
                    })}
                </>
            )}

            {/* Logout button at bottom */}
            <div className="pt-3 mt-3 border-t" style={{ borderColor: 'var(--gb-1)' }}>
                <form action="/api/auth/logout" method="POST" className="w-full">
                    <button
                        type="submit"
                        className="group flex min-h-[40px] items-center gap-3 rounded-[0.625rem] px-3 py-2 text-[14px] leading-5 tracking-[-0.005em] touch-manipulation transition-all duration-150 w-full glass-nav-item"
                    >
                        <span
                            className="material-symbols-outlined shrink-0 text-[19px] leading-none select-none"
                            aria-hidden="true"
                        >
                            logout
                        </span>
                        <span className="truncate">Sign Out</span>
                    </button>
                </form>
            </div>
        </nav>
    );
}

interface SidebarProps {
    role?: string;
    isMobileDrawer?: boolean;
}

export function Sidebar({ role, isMobileDrawer = false }: SidebarProps) {
    if (isMobileDrawer) {
        // Mobile drawer version - just nav items without wrapper
        return <SidebarNav className="flex-1 px-3 py-4" role={role} />;
    }

    return (
        <aside
            className="sidebar-desktop hidden md:flex md:flex-col w-64 shrink-0 sticky top-[65px] h-[calc(100vh-65px)] overflow-y-auto"
            style={{
                background: 'var(--oil-lowest)',
                borderRight: '1px solid var(--gb-1)',
                boxShadow: 'var(--g-shadow-1)',
            }}
        >
            <SidebarNav className="flex-1 px-3 py-4" role={role} />
        </aside>
    );
}
