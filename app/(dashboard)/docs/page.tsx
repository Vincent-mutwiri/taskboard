import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth/session';
import { DocsLibraryCached } from '@/components/docs/DocsLibraryCached';

export default async function DocsPage() {
    const session = await getSession();
    if (!session.isAuthenticated) redirect('/login');

    return (
        <div className="w-full">
            <div className="mb-6 space-y-1 sm:mb-8">
                <h1
                    className="text-[26px] font-semibold tracking-tight md:text-[32px]"
                    style={{ color: 'var(--g-on-surface)', letterSpacing: '-0.02em' }}
                >
                    Docs
                </h1>
                <p className="text-[14px]" style={{ color: 'var(--g-on-surface-variant)' }}>
                    Documentation library for your projects and platform specifications
                </p>
            </div>

            <DocsLibraryCached />
        </div>
    );
}
