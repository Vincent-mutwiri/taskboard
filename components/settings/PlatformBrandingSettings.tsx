'use client';

import { FormEvent, useState } from 'react';
import { fetchWithCsrf } from '@/lib/utils/client-fetch';
import type { PlatformSettings } from '@/lib/types/platform-settings.types';

interface PlatformBrandingSettingsProps {
    initialSettings: PlatformSettings;
}

const fieldStyle: React.CSSProperties = {
    background: 'var(--oil-low)',
    border: '1px solid var(--gb-1)',
    color: 'var(--g-on-surface)',
};

export default function PlatformBrandingSettings({ initialSettings }: PlatformBrandingSettingsProps) {
    const [name, setName] = useState(initialSettings.name);
    const [faviconUrl, setFaviconUrl] = useState(initialSettings.faviconUrl);
    const [faviconFile, setFaviconFile] = useState<File | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const handleSubmit = async (event: FormEvent) => {
        event.preventDefault();
        setIsSaving(true);
        setMessage(null);

        try {
            let nextFaviconUrl = faviconUrl.trim();

            if (faviconFile) {
                const formData = new FormData();
                formData.append('favicon', faviconFile);
                const uploadResponse = await fetchWithCsrf('/api/upload/favicon', {
                    method: 'POST',
                    body: formData,
                });

                if (!uploadResponse.ok) {
                    const errorData = await uploadResponse.json();
                    throw new Error(errorData.error?.message || errorData.error || 'Failed to upload favicon');
                }

                const uploadData = (await uploadResponse.json()) as { faviconUrl: string };
                nextFaviconUrl = uploadData.faviconUrl;
            }

            const response = await fetchWithCsrf('/api/platform-settings', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: name.trim(),
                    faviconUrl: nextFaviconUrl,
                }),
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error?.message || errorData.error || 'Failed to update platform settings');
            }

            const data = (await response.json()) as { settings: PlatformSettings };
            setName(data.settings.name);
            setFaviconUrl(data.settings.faviconUrl);
            setFaviconFile(null);
            setMessage({
                type: 'success',
                text: 'Platform branding updated. Refresh open tabs to see the favicon change.',
            });
            window.dispatchEvent(new CustomEvent('platform-settings-updated', { detail: data.settings }));
            setTimeout(() => setMessage(null), 4000);
        } catch (error) {
            console.error('Error updating platform branding:', error);
            setMessage({
                type: 'error',
                text: error instanceof Error ? error.message : 'Failed to update platform branding',
            });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <form className="space-y-5" onSubmit={handleSubmit}>
            <div>
                <label
                    htmlFor="platform-name"
                    className="block text-sm font-medium"
                    style={{ color: 'var(--g-on-surface)' }}
                >
                    Platform Name
                </label>
                <input
                    id="platform-name"
                    type="text"
                    value={name}
                    onChange={event => setName(event.target.value)}
                    maxLength={80}
                    required
                    className="mt-2 block w-full rounded-xl px-3 py-2 text-sm outline-none"
                    style={fieldStyle}
                />
            </div>

            <div>
                <label
                    htmlFor="favicon-url"
                    className="block text-sm font-medium"
                    style={{ color: 'var(--g-on-surface)' }}
                >
                    Favicon URL
                </label>
                <div className="mt-2 flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                        src={faviconUrl || '/favicon.ico'}
                        alt=""
                        className="h-9 w-9 rounded-lg object-contain p-1"
                        style={{ border: '1px solid var(--gb-1)' }}
                    />
                    <input
                        id="favicon-url"
                        type="text"
                        value={faviconUrl}
                        onChange={event => setFaviconUrl(event.target.value)}
                        maxLength={2048}
                        required
                        className="block min-w-0 flex-1 rounded-xl px-3 py-2 text-sm outline-none"
                        style={fieldStyle}
                    />
                </div>
            </div>

            <div>
                <label
                    htmlFor="favicon-file"
                    className="block text-sm font-medium"
                    style={{ color: 'var(--g-on-surface)' }}
                >
                    Upload Favicon
                </label>
                <input
                    id="favicon-file"
                    type="file"
                    accept=".ico,.png,.jpg,.jpeg,.webp,.svg,image/x-icon,image/vnd.microsoft.icon,image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={event => setFaviconFile(event.target.files?.[0] ?? null)}
                    className="mt-2 block w-full text-sm"
                    style={{ color: 'var(--g-on-surface-variant)' }}
                />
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

            <button
                type="submit"
                disabled={isSaving}
                className="rounded-xl px-4 py-2 text-sm font-medium disabled:opacity-60"
                style={{ background: 'var(--g-accent)', color: 'var(--g-on-primary)' }}
            >
                {isSaving ? 'Saving...' : 'Save Branding'}
            </button>
        </form>
    );
}
