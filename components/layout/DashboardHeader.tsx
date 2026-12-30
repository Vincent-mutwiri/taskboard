'use client';

import Link from 'next/link';
import { useCallback, useEffect, useId, useState } from 'react';
import type { DashboardShellSession } from '@/lib/types/dashboard-shell.types';
import { SidebarNav } from '@/components/layout/Sidebar';
import { NotificationDropdown } from '@/components/layout/NotificationDropdown';

// ── Notification summary (inlined to avoid a separate file change) ──────────
type NotifSummary = {
    activityUnread: number;
    chatUnread: number;
    meetingsSoon: number;
    total: number;
};

function useNotifSummary() {
    const [summary, setSummary] = useState<NotifSummary>({ activityUnread: 0, chatUnread: 0, meetingsSoon: 0, total: 0 });

    const refresh = useCallback(async () => {
        try {
            const res = await fetch('/api/notifications/summary', { credentials: 'same-origin' });
            if (!res.ok) return;
            const data = await res.json() as NotifSummary;
            if (typeof data.total === 'number') setSummary(data);
        } catch { /* ignore */ }
    }, []);

    useEffect(() => { void refresh(); }, [refresh]);
    useEffect(() => {
        const h = () => void refresh();
        window.addEventListener('activity:refresh', h);
        window.addEventListener('chat:message', h);
        window.addEventListener('notifications:refresh', h);
        const id = window.setInterval(h, 60_000);
        return () => {
            window.removeEventListener('activity:refresh', h);
            window.removeEventListener('chat:message', h);
            window.removeEventListener('notifications:refresh', h);
            window.clearInterval(id);
        };
    }, [refresh]);

    return summary;
}

interface DashboardHeaderProps {
    session: DashboardShellSession;
    platformName: string;
}

export function DashboardHeader({ session, platformName }: DashboardHeaderProps) {
    const [mobileNavOpen, setMobileNavOpen] = useState(false);
    const navId = useId();
    const notif = useNotifSummary();

    useEffect(() => {
        if (!mobileNavOpen) return;
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => { document.body.style.overflow = prev; };
    }, [mobileNavOpen]);

    const initials = session.name.charAt(0).toUpperCase();

    return (
        <>
            {/* ── Top header bar ──────────────────────────────────────────── */}
            <header
                className="sticky top-0 z-30 h-[65px] flex items-center"
                style={{
                    background: 'rgba(11,15,18,0.88)',
                    backdropFilter: 'blur(20px)',
                    WebkitBackdropFilter: 'blur(20px)',
                    borderBottom: '1px solid var(--gb-1)',
                    boxShadow: 'var(--g-shadow-1)',
                }}
            >
                <div className="flex w-full items-center justify-between gap-3 px-4 sm:px-6">

                    {/* ── Left: hamburger (mobile) + logo + system status ── */}
                    <div className="flex items-center gap-3 min-w-0">
                        {/* Hamburger — mobile only */}
                        <button
                            type="button"
                            aria-expanded={mobileNavOpen}
                            aria-controls={navId}
                            aria-label={mobileNavOpen ? 'Close menu' : 'Open menu'}
                            onClick={() => setMobileNavOpen(o => !o)}
                            className="md:hidden flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors touch-manipulation"
                            style={{ background: 'var(--gf-2)', border: '1px solid var(--gb-1)', color: 'var(--g-on-surface-variant)' }}
                        >
                            <span className="material-symbols-outlined text-[20px] leading-none select-none">
                                {mobileNavOpen ? 'close' : 'menu'}
                            </span>
                        </button>

                        {/* Logo mark + wordmark */}
                        <Link
                            href="/dashboard"
                            onClick={() => setMobileNavOpen(false)}
                            className="flex items-center gap-2 shrink-0 select-none"
                        >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src="/logo.svg?v=3"
                                alt=""
                                width={28}
                                height={28}
                                className="h-7 w-7 rounded-[7px]"
                            />
                            <span
                                className="text-[20px] font-bold tracking-tight text-white"
                                style={{ fontFamily: "var(--font-playfair, 'Playfair Display', Georgia, serif)" }}
                            >
                                {platformName}
                            </span>
                        </Link>

                    </div>

                    {/* ── Right: notifications + user chip ─────────────── */}
                    <div className="flex items-center gap-2 sm:gap-3 shrink-0">

                        {/* Notification dropdown */}
                        <NotificationDropdown total={notif.total} />

                        {/* User chip */}
                        <div
                            className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 sm:pr-3"
                            style={{ background: 'var(--oil-low)', border: '1px solid var(--gb-1)' }}
                        >
                            {session.avatarUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                    src={session.avatarUrl}
                                    alt=""
                                    className="h-7 w-7 rounded-full object-cover shrink-0"
                                />
                            ) : (
                                <div
                                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-bold"
                                    style={{ background: '#ffffff', color: 'var(--g-on-primary)' }}
                                >
                                    {initials}
                                </div>
                            )}
                            <div className="hidden sm:flex flex-col leading-none">
                                <span
                                    className="text-[13px] font-medium leading-none truncate max-w-[120px]"
                                    style={{ color: 'var(--g-on-surface)' }}
                                >
                                    {session.name}
                                </span>
                                {session.role && (
                                    <span
                                        className="mt-0.5 text-[10px] font-semibold uppercase tracking-widest"
                                        style={{
                                            color: 'var(--g-outline)',
                                            fontFamily: "var(--font-jetbrains, monospace)",
                                        }}
                                    >
                                        {session.role}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </header>

            {/* ── Notification sub-bar ────────────────────────────────────── */}
            {notif.total > 0 && (
                <div
                    className="flex items-center gap-3 px-4 py-1.5 text-[12px] sm:px-6"
                    style={{
                        background: 'var(--oil-lowest)',
                        borderBottom: '1px solid var(--gb-1)',
                        color: 'var(--g-on-surface-variant)',
                        fontFamily: "var(--font-jetbrains, monospace)",
                    }}
                >
                    <span className="oil-pulse" style={{ width: '6px', height: '6px' }} />
                    <span style={{ color: 'var(--g-outline)' }}>Updates</span>
                    <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                        style={{ background: 'rgba(255,255,255,0.12)', color: '#ffffff' }}
                    >
                        {notif.total > 99 ? '99+' : notif.total}
                    </span>
                    {notif.activityUnread > 0 && (
                        <Link href="/activity" className="transition-colors hover:text-white">
                            Activity <span className="text-white">{notif.activityUnread}</span>
                        </Link>
                    )}
                    {notif.chatUnread > 0 && (
                        <Link href="/chat" className="transition-colors hover:text-white">
                            Messages <span className="text-white">{notif.chatUnread}</span>
                        </Link>
                    )}
                    {notif.meetingsSoon > 0 && (
                        <Link href="/meetings" className="transition-colors hover:text-white">
                            Meetings <span className="text-white">{notif.meetingsSoon}</span>
                        </Link>
                    )}
                </div>
            )}

            {/* ── Mobile nav drawer ───────────────────────────────────────── */}
            {mobileNavOpen && (
                <div
                    className="fixed inset-0 z-40 md:hidden"
                    id={navId}
                    role="dialog"
                    aria-modal="true"
                    aria-label="Navigation"
                >
                    {/* Backdrop */}
                    <button
                        type="button"
                        className="absolute inset-0 touch-manipulation"
                        style={{ background: 'rgba(8,12,14,0.75)', backdropFilter: 'blur(4px)' }}
                        aria-label="Close menu"
                        onClick={() => setMobileNavOpen(false)}
                    />

                    {/* Drawer */}
                    <aside
                        className="absolute left-0 top-0 flex h-full w-[min(18rem,88vw)] flex-col"
                        style={{
                            background: 'var(--oil-lowest)',
                            borderRight: '1px solid var(--gb-1)',
                            boxShadow: 'var(--g-shadow-3)',
                        }}
                    >
                        {/* Drawer header */}
                        <div
                            className="flex items-center justify-between px-4 py-4"
                            style={{ borderBottom: '1px solid var(--gb-1)' }}
                        >
                            <div className="flex items-baseline gap-1.5">
                                <span
                                    className="text-[18px] font-bold text-white"
                                    style={{ fontFamily: "var(--font-playfair, 'Playfair Display', Georgia, serif)" }}
                                >
                                    Taskboard
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setMobileNavOpen(false)}
                                className="flex h-8 w-8 items-center justify-center rounded-full transition-colors"
                                style={{ background: 'var(--gf-2)', border: '1px solid var(--gb-1)', color: 'var(--g-on-surface-variant)' }}
                                aria-label="Close menu"
                            >
                                <span className="material-symbols-outlined text-[18px] leading-none select-none">close</span>
                            </button>
                        </div>

                        <SidebarNav
                            className="flex-1 overflow-y-auto px-2 py-3 pb-4"
                            role={session.role}
                            onNavigate={() => setMobileNavOpen(false)}
                        />
                    </aside>
                </div>
            )}
        </>
    );
}
