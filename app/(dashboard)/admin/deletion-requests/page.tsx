import { getSession } from '@/lib/auth/session';
import { redirect } from 'next/navigation';
import { DeletionRequestService } from '@/lib/services/deletion-request.service';
import { DeletionRequestsClient } from '@/components/admin/DeletionRequestsClient';

export default async function DeletionRequestsPage({
    searchParams,
}: {
    searchParams: Promise<{ status?: string }>;
}) {
    const session = await getSession();
    if (!session.isAuthenticated || session.role !== 'admin') {
        redirect('/dashboard');
    }

    const params = await searchParams;
    const status = params.status || 'pending';

    const service = new DeletionRequestService();
    const { requests, total } = await service.getDeletionRequests({ status });
    const pendingCount = await service.getPendingCount();

    return (
        <div>
            <div className="mb-6">
                <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                    Deletion Requests
                </h1>
                <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
                    Review and manage project deletion requests
                    {pendingCount > 0 && (
                        <span className="ml-2 inline-flex items-center rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-800 dark:bg-red-900/30 dark:text-red-400">
                            {pendingCount} pending
                        </span>
                    )}
                </p>
            </div>

            <DeletionRequestsClient
                initialRequests={requests}
                initialStatus={status}
                total={total}
            />
        </div>
    );
}
