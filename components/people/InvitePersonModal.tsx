'use client';

import { FormEvent, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { fetchWithCsrf } from '@/lib/utils/client-fetch';
import { useToast } from '@/components/providers/ToastProvider';

const fieldStyle: React.CSSProperties = {
    background: 'var(--oil-low)',
    border: '1px solid var(--gb-1)',
    color: 'var(--g-on-surface)',
};

export function InvitePersonModal({
    isOpen,
    onClose,
    onCreated,
}: {
    isOpen: boolean;
    onClose: () => void;
    onCreated?: () => void;
}) {
    const showToast = useToast();
    const [email, setEmail] = useState('');
    const [name, setName] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    async function handleSubmit(event: FormEvent) {
        event.preventDefault();
        setError('');
        setLoading(true);
        try {
            const response = await fetchWithCsrf('/api/invitations', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, name }),
            });
            if (!response.ok) {
                const body = await response.json().catch(() => null);
                throw new Error(body?.error?.message || 'Failed to send invitation');
            }
            showToast('Invitation sent', 'success');
            setEmail('');
            setName('');
            onCreated?.();
            onClose();
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Failed to send invitation';
            setError(message);
            showToast(message, 'error');
        } finally {
            setLoading(false);
        }
    }

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Invite person" size="sm">
            <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                    <label
                        htmlFor="invite-name"
                        className="block text-sm font-medium"
                        style={{ color: 'var(--g-on-surface)' }}
                    >
                        Name
                    </label>
                    <input
                        id="invite-name"
                        value={name}
                        onChange={event => setName(event.target.value)}
                        required
                        className="mt-1 w-full rounded-xl px-3 py-2 text-sm outline-none"
                        style={fieldStyle}
                    />
                </div>
                <div>
                    <label
                        htmlFor="invite-email"
                        className="block text-sm font-medium"
                        style={{ color: 'var(--g-on-surface)' }}
                    >
                        Email
                    </label>
                    <input
                        id="invite-email"
                        type="email"
                        value={email}
                        onChange={event => setEmail(event.target.value)}
                        required
                        className="mt-1 w-full rounded-xl px-3 py-2 text-sm outline-none"
                        style={fieldStyle}
                    />
                </div>
                {error && (
                    <p className="text-sm" style={{ color: 'var(--g-error)' }}>
                        {error}
                    </p>
                )}
                <div className="flex justify-end gap-3 pt-2">
                    <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
                        Cancel
                    </Button>
                    <Button type="submit" isLoading={loading}>
                        Send invite
                    </Button>
                </div>
            </form>
        </Modal>
    );
}
