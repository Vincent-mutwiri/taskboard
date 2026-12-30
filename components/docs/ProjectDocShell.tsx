import Link from 'next/link';
import type { Project } from '@/lib/types/project.types';

interface ProjectDocShellProps {
    project: Project;
    children: React.ReactNode;
}

/**
 * Wraps a project's doc space view with a project-context breadcrumb and
 * a back-link to the docs library + the project detail page.
 */
export function ProjectDocShell({ project, children }: ProjectDocShellProps) {
    return (
        <div>
            <nav
                aria-label="Project docs breadcrumb"
                className="mb-5 flex flex-wrap items-center gap-1 text-xs"
                style={{ color: 'var(--g-on-surface-variant)' }}
            >
                <Link href="/docs" className="hover:opacity-70" style={{ color: 'var(--g-on-surface-variant)' }}>
                    Docs
                </Link>
                <span className="material-symbols-outlined text-[12px]">chevron_right</span>
                <Link
                    href={`/projects/${project._id}`}
                    className="hover:opacity-70"
                    style={{ color: 'var(--g-on-surface-variant)' }}
                >
                    Projects
                </Link>
                <span className="material-symbols-outlined text-[12px]">chevron_right</span>
                <span className="inline-flex items-center gap-1 font-medium" style={{ color: 'var(--g-on-surface)' }}>
                    <span className="material-symbols-outlined text-[14px]" style={{ color: 'var(--g-accent)' }}>
                        folder_special
                    </span>
                    {project.name}
                </span>
            </nav>

            {children}
        </div>
    );
}
