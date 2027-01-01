'use client';

import Link from 'next/link';
import { NEW_TASK_EVENT } from '@/components/layout/MobileBottomNav';

interface FirstStepBannerProps {
    hasProjects: boolean;
    hasItems: boolean;
}

export function FirstStepBanner({ hasProjects, hasItems }: FirstStepBannerProps) {
    if (hasProjects && hasItems) {
        return null;
    }

    if (!hasProjects) {
        return (
            <section
                className="flex flex-col gap-4 rounded-xl p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
                style={{
                    background: 'var(--oil-lowest)',
                    border: '1px solid var(--g-accent)',
                    boxShadow: 'var(--g-shadow-1)',
                }}
            >
                <div className="min-w-0 space-y-1">
                    <p
                        className="text-[11px] font-semibold uppercase tracking-wider"
                        style={{ color: 'var(--g-accent)', fontFamily: 'var(--font-jetbrains), monospace' }}
                    >
                        Step 1 of 2
                    </p>
                    <h2 className="text-lg font-semibold sm:text-xl" style={{ color: 'var(--g-on-surface)' }}>
                        Create your first project
                    </h2>
                    <p className="text-sm" style={{ color: 'var(--g-on-surface-variant)' }}>
                        Start by creating a project to organize your tasks. Once you have a project, you can add, edit, and check off tasks.
                    </p>
                </div>
                <Link
                    href="/projects/new"
                    className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-[filter] hover:brightness-110"
                    style={{ background: 'var(--g-accent)', color: 'var(--g-on-primary)' }}
                >
                    <span className="material-symbols-outlined text-[18px]">add</span>
                    Create your first project
                </Link>
            </section>
        );
    }

    return (
        <section
            className="flex flex-col gap-4 rounded-xl p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
            style={{
                background: 'var(--oil-lowest)',
                border: '1px solid var(--gb-1)',
                boxShadow: 'var(--g-shadow-1)',
            }}
        >
            <div className="min-w-0 space-y-1">
                <p
                    className="text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--g-accent)', fontFamily: 'var(--font-jetbrains), monospace' }}
                >
                    Step 2 of 2
                </p>
                <h2 className="text-lg font-semibold sm:text-xl" style={{ color: 'var(--g-on-surface)' }}>
                    Add your first task
                </h2>
                <p className="text-sm" style={{ color: 'var(--g-on-surface-variant)' }}>
                    Your project is ready. Add a task to start tracking what you need to get done.
                </p>
            </div>
            <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent(NEW_TASK_EVENT))}
                className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-[filter] hover:brightness-110"
                style={{ background: 'var(--g-accent)', color: 'var(--g-on-primary)' }}
            >
                <span className="material-symbols-outlined text-[18px]">add</span>
                Add your first task
            </button>
        </section>
    );
}
