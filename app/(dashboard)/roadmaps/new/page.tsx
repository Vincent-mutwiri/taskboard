import { getSession } from '@/lib/auth/session';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { RoadmapGenerationForm } from '@/components/roadmaps/RoadmapGenerationForm';

export const metadata = {
    title: 'Generate Roadmap',
    description: 'Generate an AI-powered implementation roadmap from a feature description',
};

export default async function NewRoadmapPage() {
    const session = await getSession();
    if (!session.isAuthenticated) redirect('/login');

    return (
        <div className="mx-auto max-w-3xl">
            <nav
                className="mb-6 flex items-center gap-2 text-sm"
                style={{ color: 'var(--g-outline)' }}
            >
                <Link href="/roadmaps" className="transition-colors hover:text-[var(--g-on-surface)]">
                    Roadmaps
                </Link>
                <span className="material-symbols-outlined text-[14px]">chevron_right</span>
                <span style={{ color: 'var(--g-on-surface)' }}>Generate</span>
            </nav>

            <div className="mb-8 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                    <span
                        className="inline-block h-1.5 w-1.5 rounded-full animate-pulse"
                        style={{ background: 'var(--g-accent)' }}
                    />
                    <span
                        className="text-[11px] font-semibold uppercase tracking-[0.08em]"
                        style={{
                            color: 'var(--g-outline)',
                            fontFamily: 'var(--font-jetbrains), monospace',
                        }}
                    >
                        AI Planning Pipeline
                    </span>
                </div>
                <h1
                    className="text-[28px] font-semibold tracking-tight"
                    style={{ color: 'var(--g-on-surface)', letterSpacing: '-0.02em' }}
                >
                    Generate Roadmap
                </h1>
                <p className="text-sm" style={{ color: 'var(--g-on-surface-variant)' }}>
                    Describe a feature and AI will generate a structured, phase-based implementation
                    plan.
                </p>
            </div>

            <div
                className="rounded-2xl p-6 md:p-8"
                style={{
                    background: 'var(--oil-lowest)',
                    border: '1px solid var(--gb-1)',
                    boxShadow: 'var(--g-shadow-1)',
                }}
            >
                <RoadmapGenerationForm />
            </div>
        </div>
    );
}
