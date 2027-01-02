'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { TaskCreationModal, type TaskCreationProject } from '@/components/items/TaskCreationModal';

/** Window event that opens the new-task modal from anywhere (e.g. the dashboard's "New task" button). */
export const NEW_TASK_EVENT = 'task:new';

export function MobileBottomNav({ userId }: { userId: string }) {
    const pathname = usePathname();
    const router = useRouter();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [projects, setProjects] = useState<TaskCreationProject[]>([]);

    const fetchProjects = () => {
        fetch('/api/projects')
            .then(res => (res.ok ? res.json() : null))
            .then(data => setProjects(data?.projects || []))
            .catch(() => undefined);
    };

    useEffect(() => {
        fetchProjects();
    }, []);

    useEffect(() => {
        if (isModalOpen) {
            fetchProjects();
        }
    }, [isModalOpen]);

    useEffect(() => {
        const open = () => setIsModalOpen(true);
        window.addEventListener(NEW_TASK_EVENT, open);
        return () => window.removeEventListener(NEW_TASK_EVENT, open);
    }, []);

    const tabs = [
        { href: '/dashboard', icon: 'space_dashboard', label: 'Dashboard' },
        { href: '/projects', icon: 'terminal', label: 'Projects' },
        { href: '/settings', icon: 'settings', label: 'Settings' },
    ];

    const isActive = (href: string) => {
        if (href === '/dashboard') return pathname === href;
        return pathname.startsWith(href);
    };

    return (
        <>
            <nav
                className="md:hidden fixed bottom-0 left-0 right-0 z-40 flex items-center justify-around"
                style={{
                    background: 'rgba(20,21,24,0.92)',
                    borderTop: '1px solid rgba(255,255,255,0.08)',
                    backdropFilter: 'blur(16px)',
                    WebkitBackdropFilter: 'blur(16px)',
                    padding: '8px 6px calc(8px + env(safe-area-inset-bottom)) 6px',
                }}
            >
                {tabs.slice(0, 2).map((tab) => {
                    const active = isActive(tab.href);
                    return (
                        <Link
                            key={tab.href}
                            href={tab.href}
                            className="flex flex-1 flex-col items-center gap-1 py-1 transition-colors"
                            style={{ color: active ? 'var(--g-accent)' : 'var(--text-tertiary)' }}
                        >
                            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                                {tab.icon}
                            </span>
                            <span className="text-[10px] font-medium">{tab.label}</span>
                        </Link>
                    );
                })}

                {/* Floating FAB */}
                <button
                    onClick={() => {
                        setIsModalOpen(true);
                    }}
                    className="flex items-center justify-center rounded-[10px] -mt-6 transition-transform active:scale-95"
                    style={{
                        background: 'var(--g-accent)',
                        color: 'var(--g-on-primary)',
                        width: '44px',
                        height: '44px',
                        border: '1px solid rgba(255,255,255,0.14)',
                        boxShadow: '0 6px 18px rgba(62,140,130,0.35), inset 0 1px 0 rgba(255,255,255,0.25)',
                        backdropFilter: 'blur(10px)',
                        WebkitBackdropFilter: 'blur(10px)',
                    }}
                    aria-label="New task"
                >
                    <Plus size={22} strokeWidth={2.5} />
                </button>

                {tabs.slice(2).map((tab) => {
                    const active = isActive(tab.href);
                    return (
                        <Link
                            key={tab.href}
                            href={tab.href}
                            className="flex flex-1 flex-col items-center gap-1 py-1 transition-colors"
                            style={{ color: active ? 'var(--g-accent)' : 'var(--text-tertiary)' }}
                        >
                            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                                {tab.icon}
                            </span>
                            <span className="text-[10px] font-medium">{tab.label}</span>
                        </Link>
                    );
                })}
            </nav>

            {/* Task Creation Modal */}
            <TaskCreationModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                userId={userId}
                projects={projects}
                onCreated={() => {
                    // Refresh work items and server components (counts, onboarding banner)
                    if (pathname === '/dashboard') {
                        window.dispatchEvent(new CustomEvent('items:refresh'));
                        window.dispatchEvent(new CustomEvent('worklist:refresh'));
                    }
                    router.refresh();
                }}
            />
        </>
    );
}
