'use client';

import { useState } from 'react';
import { fetchWithCsrf } from '@/lib/utils/client-fetch';
import { useToast } from '@/components/providers/ToastProvider';

interface PendingInvitation {
    _id: string;
    email: string;
    name: string;
    status: string;
    createdAt: Date | string;
    inviter?: { name: string };
    invitedUser?: { name: string };
}

export function PendingApprovals({ invitations }: { invitations: PendingInvitation[] }) {
    const [items, setItems] = useState(invitations);
    const [approvingId, setApprovingId] = useState<string | null>(null);
    const showToast = useToast();

    async function approve(id: string) {
        setApprovingId(id);
        try {
            const response = await fetchWithCsrf(`/api/invitations/${id}/approve`, {
                method: 'POST',
            });
            if (!response.ok) {
                const body = await response.json().catch(() => null);
                throw new Error(body?.error?.message || 'Approval failed');
            }
            setItems(prev => prev.filter(item => item._id !== id));
            showToast('User approved', 'success');
        } catch (err) {
            showToast(err instanceof Error ? err.message : 'Approval failed', 'error');
        } finally {
            setApprovingId(null);
        }
    }

    if (items.length === 0) return null;

    return (
        <section
            className="mb-6 rounded-2xl p-5"
            style={{
                background: 'var(--g-accent-dim)',
                border: '1px solid rgba(62,140,130,0.3)',
            }}
        >
            <div className="mb-4">
                <h2 className="text-base font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                    Pending approvals
                </h2>
                <p className="text-sm" style={{ color: 'var(--g-on-surface-variant)' }}>
                    Approve invited users after they sign in with Google.
                </p>
            </div>
            <div className="space-y-3">
                {items.map(invitation => (
                    <div
                        key={invitation._id}
                        className="flex flex-col gap-3 rounded-xl p-4 sm:flex-row sm:items-center sm:justify-between"
                        style={{
                            background: 'var(--oil-lowest)',
                            border: '1px solid var(--gb-1)',
                        }}
                    >
                        <div className="min-w-0">
                            <p className="font-medium" style={{ color: 'var(--g-on-surface)' }}>
                                {invitation.invitedUser?.name || invitation.name}
                            </p>
                            <p className="text-sm" style={{ color: 'var(--g-on-surface-variant)' }}>
                                {invitation.email}
                            </p>
                            <p className="text-xs" style={{ color: 'var(--g-outline)' }}>
                                Invited by {invitation.inviter?.name || 'Unknown'} ·{' '}
                                {new Date(invitation.createdAt).toLocaleDateString()}
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => void approve(invitation._id)}
                            disabled={approvingId === invitation._id || invitation.status === 'pending'}
                            title={
                                invitation.status === 'pending'
                                    ? 'User has not signed up yet'
                                    : 'Approve user'
                            }
                            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"
                            style={{ background: 'var(--g-accent)', color: 'var(--g-on-primary)' }}
                        >
                            <span className="material-symbols-outlined text-[16px]">check</span>
                            {approvingId === invitation._id ? 'Approving…' : 'Approve'}
                        </button>
                    </div>
                ))}
            </div>
        </section>
    );
}
