import { getSession } from '@/lib/auth/session';
import { redirect } from 'next/navigation';
import { ProjectsListCached } from '@/components/projects/ProjectsListCached';
import Link from 'next/link';

export default async function ProjectsPage() {
    const session = await getSession();

    if (!session.isAuthenticated) {
        redirect('/login');
    }

    return (
        <div className="w-full">
            <div className="mb-6 flex flex-col gap-3 sm:mb-8 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                    <h1 className="mb-1 text-2xl font-bold sm:mb-2 sm:text-3xl" style={{ color: 'var(--g-on-surface)' }}>Projects</h1>
                    <p className="text-sm sm:text-base" style={{ color: 'var(--g-on-surface-variant)' }}>Manage your projects and track progress</p>
                </div>
                <div className="flex shrink-0 gap-2 sm:gap-3">
                    <Link
                        href="/projects/archived"
                        className="flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition-colors sm:flex-none"
                        style={{
                            background: 'var(--oil-low)',
                            border: '1px solid var(--gb-1)',
                            color: 'var(--g-on-surface)',
                        }}
                    >
                        <span className="material-symbols-outlined text-[18px]">inventory_2</span>
                        View Archived
                    </Link>
                    <Link
                        href="/projects/new"
                        className="flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold transition-colors sm:flex-none"
                        style={{
                            background: 'var(--g-accent)',
                            color: 'var(--g-on-primary)',
                        }}
                    >
                        <span className="material-symbols-outlined text-[18px]">add</span>
                        New Project
                    </Link>
                </div>
            </div>

            <ProjectsListCached />
        </div>
    );
}
