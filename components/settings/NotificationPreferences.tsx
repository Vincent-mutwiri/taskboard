'use client';

import { useState } from 'react';
import { fetchWithCsrf } from '@/lib/utils/client-fetch';

interface NotificationPreferencesProps {
    userId: string;
    initialEnabled: boolean;
    initialCommentDigestMode?: 'instant' | 'daily';
}

export default function NotificationPreferences({
    userId,
    initialEnabled,
    initialCommentDigestMode = 'instant',
}: NotificationPreferencesProps) {
    const [notificationEnabled, setNotificationEnabled] = useState(initialEnabled);
    const [commentDigestMode, setCommentDigestMode] = useState<'instant' | 'daily'>(initialCommentDigestMode);
    const [isLoading, setIsLoading] = useState(false);
    const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const handleToggle = async () => {
        setIsLoading(true);
        setMessage(null);

        try {
            const response = await fetchWithCsrf(`/api/users/${userId}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    notificationEnabled: !notificationEnabled,
                }),
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(
                    errorData.error?.message || errorData.error || 'Failed to update notification preferences'
                );
            }

            const data = await response.json();
            setNotificationEnabled(data.user.notificationEnabled);
            setMessage({
                type: 'success',
                text: 'Notification preferences updated successfully',
            });
            setTimeout(() => setMessage(null), 3000);
        } catch (error) {
            console.error('Error updating notification preferences:', error);
            setMessage({
                type: 'error',
                text: error instanceof Error ? error.message : 'Failed to update preferences',
            });
        } finally {
            setIsLoading(false);
        }
    };

    const handleDigestModeChange = async (mode: 'instant' | 'daily') => {
        if (mode === commentDigestMode) return;
        setIsLoading(true);
        setMessage(null);

        try {
            const response = await fetchWithCsrf(`/api/users/${userId}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    commentDigestMode: mode,
                }),
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(
                    errorData.error?.message || errorData.error || 'Failed to update comment digest mode'
                );
            }

            const data = await response.json();
            setCommentDigestMode(data.user.commentDigestMode ?? mode);
            setMessage({
                type: 'success',
                text: 'Comment email delivery mode updated',
            });
            setTimeout(() => setMessage(null), 3000);
        } catch (error) {
            console.error('Error updating comment digest mode:', error);
            setMessage({
                type: 'error',
                text: error instanceof Error ? error.message : 'Failed to update digest mode',
            });
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-medium" style={{ color: 'var(--g-on-surface)' }}>
                        Email Notifications
                    </h3>
                    <p className="mt-1 text-sm" style={{ color: 'var(--g-outline)' }}>
                        Receive email notifications when you&apos;re assigned tasks or bugs, and when their status
                        changes
                    </p>
                </div>

                <button
                    type="button"
                    onClick={handleToggle}
                    disabled={isLoading}
                    className="relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                    style={{
                        background: notificationEnabled ? 'var(--g-accent)' : 'var(--oil-high)',
                    }}
                    role="switch"
                    aria-checked={notificationEnabled}
                    aria-label="Toggle email notifications"
                >
                    <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ease-in-out ${
                            notificationEnabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                    />
                </button>
            </div>

            <div className="pt-4" style={{ borderTop: '1px solid var(--gb-1)' }}>
                <h3 className="text-sm font-medium" style={{ color: 'var(--g-on-surface)' }}>
                    Comment Email Frequency
                </h3>
                <p className="mt-1 text-sm" style={{ color: 'var(--g-outline)' }}>
                    Choose whether comment notifications arrive right away or in one grouped daily digest.
                </p>
                <div
                    className="mt-3 inline-flex rounded-xl p-1"
                    style={{ background: 'var(--oil-low)', border: '1px solid var(--gb-1)' }}
                >
                    {([
                        { id: 'instant', label: 'Instant' },
                        { id: 'daily', label: 'Daily digest' },
                    ] as const).map(option => (
                        <button
                            key={option.id}
                            type="button"
                            disabled={isLoading}
                            onClick={() => void handleDigestModeChange(option.id)}
                            className="rounded-lg px-3 py-1.5 text-sm transition-colors disabled:opacity-60"
                            style={
                                commentDigestMode === option.id
                                    ? { background: 'var(--g-accent)', color: 'var(--g-on-primary)' }
                                    : { color: 'var(--g-on-surface-variant)' }
                            }
                        >
                            {option.label}
                        </button>
                    ))}
                </div>
            </div>

            {message && (
                <div
                    className="rounded-xl p-3 text-sm"
                    style={
                        message.type === 'success'
                            ? {
                                  background: 'rgba(79,163,126,0.12)',
                                  border: '1px solid rgba(79,163,126,0.25)',
                                  color: 'var(--g-done)',
                              }
                            : {
                                  background: 'rgba(226,87,76,0.12)',
                                  border: '1px solid rgba(226,87,76,0.25)',
                                  color: 'var(--g-error)',
                              }
                    }
                    role="alert"
                >
                    {message.text}
                </div>
            )}
        </div>
    );
}
