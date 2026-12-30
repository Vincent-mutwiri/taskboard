'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { getCsrfToken } from '@/lib/utils/client-fetch';
import { Button } from '@/components/ui/Button';
import type { DeletionRequestWithDetails } from '@/lib/types/deletion-request.types';

interface DeletionRequestsClientProps {
    initialRequests: DeletionRequestWithDetails[];
    initialStatus: string;
    total: number;
}

const STATUS_TABS = [
    { value: 'pending', label: 'Pending' },
    { value: 'approved', label: 'Approved' },
    { value: 'auto_approved', label: 'Auto-Approved' },
    { value: 'denied', label: 'Denied' },
    { value: 'all', label: 'All' },
];

const MODE_LABELS: Record<string, string> = {
    permanent: 'Permanent Delete',
    archive: 'Archive',
    move_to_parent: 'Move to Parent',
};

const STATUS_COLORS: Record<string, string> = {
    pending: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400',
    approved: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400',
    auto_approved: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400',
    denied: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400',
};

export function DeletionRequestsClient({
    initialRequests,
    initialStatus,
}: DeletionRequestsClientProps) {
    const router = useRouter();
    const [requests, setRequests] = useState(initialRequests);
    const [activeTab, setActiveTab] = useState(initialStatus);
    const [denyingId, setDenyingId] = useState<string | null>(null);
    const [denialReason, setDenialReason] = useState('');
    const [loading, setLoading] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const handleTabChange = (status: string) => {
        setActiveTab(status);
        router.push(`/admin/deletion-requests?status=${status}`);
    };

    const handleApprove = async (requestId: string) => {
        if (!confirm('Are you sure you want to approve this deletion request? This action cannot be undone.')) return;

        setLoading(requestId);
        setError(null);

        try {
            const csrfToken = await getCsrfToken();
            const response = await fetch(`/api/deletion-requests/${requestId}/approve`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-Token': csrfToken,
                },
            });

            if (!response.ok) {
                const data = await response.json();
                throw new Error(data.error?.message || 'Failed to approve request');
            }

            setRequests(prev => prev.filter(r => r._id !== requestId));
            router.refresh();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to approve request');
        } finally {
            setLoading(null);
        }
    };

    const handleDeny = async (requestId: string) => {
        if (!denialReason.trim() || denialReason.trim().length < 10) {
            setError('Please provide a denial reason (at least 10 characters)');
            return;
        }

        setLoading(requestId);
        setError(null);

        try {
            const csrfToken = await getCsrfToken();
            const response = await fetch(`/api/deletion-requests/${requestId}/deny`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-Token': csrfToken,
                },
                body: JSON.stringify({ reason: denialReason }),
            });

            if (!response.ok) {
                const data = await response.json();
                throw new Error(data.error?.message || 'Failed to deny request');
            }

            setDenyingId(null);
            setDenialReason('');
            setRequests(prev => prev.filter(r => r._id !== requestId));
            router.refresh();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to deny request');
        } finally {
            setLoading(null);
        }
    };

    const formatDate = (date: string | Date) => {
        return new Date(date).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    return (
        <div>
            {error && (
                <div className="mb-4 rounded-md bg-red-50 p-4 text-sm text-red-700 dark:bg-red-900/20 dark:text-red-400">
                    {error}
                </div>
            )}

            <div className="mb-6 flex gap-1 border-b border-gray-200 dark:border-gray-700">
                {STATUS_TABS.map(tab => (
                    <button
                        key={tab.value}
                        onClick={() => handleTabChange(tab.value)}
                        className={`px-4 py-2 text-sm font-medium transition-colors border-b-2 -mb-px ${
                            activeTab === tab.value
                                ? 'border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400'
                                : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
                        }`}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>

            {requests.length === 0 ? (
                <div className="rounded-lg border border-gray-200 bg-white p-8 text-center dark:border-gray-800 dark:bg-gray-900/50">
                    <p className="text-gray-500 dark:text-gray-400">No deletion requests found.</p>
                </div>
            ) : (
                <div className="space-y-4">
                    {requests.map(request => (
                        <div
                            key={request._id}
                            className="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900/50"
                        >
                            <div className="flex items-start justify-between gap-4">
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2 mb-1">
                                        <h3 className="text-lg font-semibold text-gray-900 dark:text-white truncate">
                                            {request.projectName}
                                        </h3>
                                        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_COLORS[request.status]}`}>
                                            {request.status.replace('_', ' ')}
                                        </span>
                                    </div>

                                    {request.parentProjectName && (
                                        <p className="text-sm text-gray-500 dark:text-gray-400 mb-1">
                                            Subproject of: {request.parentProjectName}
                                        </p>
                                    )}

                                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-600 dark:text-gray-400 mt-2">
                                        <span>Requested by: <strong>{request.requesterName}</strong></span>
                                        <span>Mode: <strong>{MODE_LABELS[request.deletionMode] || request.deletionMode}</strong></span>
                                        <span>Tasks: <strong>{request.taskCount}</strong></span>
                                        <span>Bugs: <strong>{request.bugCount}</strong></span>
                                        <span>Date: {formatDate(request.createdAt)}</span>
                                    </div>

                                    <div className="mt-3 rounded-md bg-gray-50 px-3 py-2 text-sm text-gray-700 dark:bg-gray-800/70 dark:text-gray-300">
                                        <span className="font-medium">Reason:</span> {request.reason}
                                    </div>

                                    {request.adminResponse && (
                                        <div className="mt-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-900/20 dark:text-red-300">
                                            <span className="font-medium">Admin response:</span> {request.adminResponse}
                                        </div>
                                    )}

                                    {request.reviewerName && (
                                        <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                                            Reviewed by {request.reviewerName} on {request.reviewedAt ? formatDate(request.reviewedAt) : 'N/A'}
                                        </p>
                                    )}
                                </div>

                                {request.status === 'pending' && (
                                    <div className="flex flex-col gap-2 shrink-0">
                                        <Button
                                            variant="danger"
                                            size="sm"
                                            isLoading={loading === request._id && !denyingId}
                                            disabled={!!loading}
                                            onClick={() => handleApprove(request._id)}
                                        >
                                            Approve
                                        </Button>
                                        <Button
                                            variant="secondary"
                                            size="sm"
                                            disabled={!!loading}
                                            onClick={() => {
                                                setDenyingId(denyingId === request._id ? null : request._id);
                                                setDenialReason('');
                                                setError(null);
                                            }}
                                        >
                                            {denyingId === request._id ? 'Cancel' : 'Deny'}
                                        </Button>
                                    </div>
                                )}
                            </div>

                            {denyingId === request._id && (
                                <div className="mt-4 border-t border-gray-200 pt-4 dark:border-gray-700">
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                                        Denial reason (min 10 characters)
                                    </label>
                                    <textarea
                                        value={denialReason}
                                        onChange={e => setDenialReason(e.target.value)}
                                        rows={3}
                                        className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-800 dark:text-white dark:placeholder:text-gray-500"
                                        placeholder="Provide a reason for denying this request..."
                                    />
                                    <div className="mt-2 flex justify-end">
                                        <Button
                                            variant="danger"
                                            size="sm"
                                            isLoading={loading === request._id}
                                            disabled={denialReason.trim().length < 10}
                                            onClick={() => handleDeny(request._id)}
                                        >
                                            Submit Denial
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
