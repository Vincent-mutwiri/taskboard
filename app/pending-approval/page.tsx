import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth/session';

export default async function PendingApprovalPage() {
    const session = await getSession();
    if (!session.isAuthenticated) {
        redirect('/login');
    }
    if (session.role !== 'pending') {
        redirect('/dashboard');
    }

    return (
        <main className="flex min-h-screen items-center justify-center bg-gray-50 px-4 dark:bg-gray-950">
            <section className="w-full max-w-md rounded-lg border border-gray-200 bg-white p-8 text-center shadow-sm dark:border-gray-800 dark:bg-gray-900">
                <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Approval pending</h1>
                <p className="mt-3 text-sm text-gray-600 dark:text-gray-300">
                    Your account has been created. An admin needs to approve your access before you can use the platform.
                </p>
                <Link
                    href={`/people/${session.userId}`}
                    className="mt-6 inline-flex rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                >
                    View my profile
                </Link>
            </section>
        </main>
    );
}
