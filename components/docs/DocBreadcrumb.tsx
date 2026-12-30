import Link from 'next/link';
import type { DocNode } from '@/lib/types/doc.types';

interface DocBreadcrumbProps {
    /** Ancestors from root → direct parent (does NOT include the current node) */
    ancestors: DocNode[];
    /** The current node */
    current: DocNode;
}

export function DocBreadcrumb({ ancestors, current }: DocBreadcrumbProps) {
    return (
        <nav
            aria-label="Breadcrumb"
            className="mb-4 flex flex-wrap items-center gap-1 text-xs"
            style={{ color: 'var(--g-on-surface-variant)' }}
        >
            <Link 
                href="/docs" 
                className="hover:opacity-70"
                style={{ color: 'var(--g-on-surface-variant)' }}
            >
                Docs
            </Link>

            {ancestors.map((ancestor, i) => {
                // Build path from root to this ancestor (inclusive)
                const path = '/docs/' + ancestors.slice(0, i + 1).map(n => n.slug).join('/');
                return (
                    <span key={ancestor._id} className="flex items-center gap-1">
                        <span className="material-symbols-outlined text-[12px]">chevron_right</span>
                        <Link
                            href={path}
                            className="hover:opacity-70"
                            style={{ color: 'var(--g-on-surface-variant)' }}
                        >
                            {ancestor.title}
                        </Link>
                    </span>
                );
            })}

            <span className="flex items-center gap-1">
                <span className="material-symbols-outlined text-[12px]">chevron_right</span>
                <span className="font-medium" style={{ color: 'var(--g-on-surface)' }}>{current.title}</span>
            </span>

            {/* Monospace slug path hint */}
            <span 
                className="ml-2 font-mono text-[10px]"
                style={{ color: 'var(--g-on-surface-variant)', opacity: 0.5 }}
            >
                /{[...ancestors, current].map(n => n.slug).join('/')}
            </span>
        </nav>
    );
}
