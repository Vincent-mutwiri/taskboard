'use client';

import Link from 'next/link';
import { NEW_TASK_EVENT } from '@/components/layout/MobileBottomNav';

export function DashboardActions() {
    return (
        <div className="hidden shrink-0 gap-2 md:flex">
            <Link
                href="/projects"
                className="inline-flex h-9 items-center rounded-lg border px-3.5 text-[13px] font-medium text-primary transition-colors hover:bg-[var(--oil-high)]"
                style={{ background: 'var(--oil-mid)', borderColor: 'var(--oil-highest)' }}
            >
                View projects
            </Link>
            <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent(NEW_TASK_EVENT))}
                className="inline-flex h-9 items-center gap-1 rounded-lg px-3.5 text-[13px] font-semibold transition-[filter] hover:brightness-110"
                style={{ background: 'var(--g-accent)', color: 'var(--g-on-primary)' }}
            >
                <span className="material-symbols-outlined text-[18px]">add</span>
                New task
            </button>
        </div>
    );
}
