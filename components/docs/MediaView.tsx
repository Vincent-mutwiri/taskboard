'use client';

import { useState, useEffect, useCallback } from 'react';
import type { DocNodeWithMeta } from '@/lib/types/doc.types';

interface MediaViewProps {
    node: DocNodeWithMeta;
}

function isPreviewableTextFile(mediaType?: string, fileName?: string): boolean {
    if (!mediaType && !fileName) return false;

    if (mediaType) {
        if (mediaType.startsWith('text/')) return true;
        if (mediaType === 'application/json') return true;
        if (mediaType === 'application/javascript') return true;
        if (mediaType === 'application/xml') return true;
        if (mediaType === 'application/typescript') return true;
    }

    if (fileName) {
        const ext = fileName.split('.').pop()?.toLowerCase();
        const textExtensions = [
            'md', 'txt', 'json', 'xml', 'html', 'css', 'js', 'ts', 'jsx', 'tsx',
            'yml', 'yaml', 'toml', 'ini', 'conf', 'log', 'csv', 'sql', 'sh',
            'py', 'java', 'c', 'cpp', 'h', 'go', 'rs', 'php', 'rb', 'swift',
        ];
        return textExtensions.includes(ext || '');
    }

    return false;
}

function decodeDataUrlText(dataUrl: string): string {
    const comma = dataUrl.indexOf(',');
    if (comma < 0) throw new Error('Invalid data URL');
    const meta = dataUrl.slice(0, comma);
    const data = dataUrl.slice(comma + 1);

    if (meta.includes(';base64')) {
        const binary = atob(data);
        const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
        return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    }

    return decodeURIComponent(data);
}

function formatFileSize(bytes?: number) {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isPlayableMediaUrl(url?: string): boolean {
    if (!url) return false;
    return (
        url.startsWith('data:') ||
        url.startsWith('blob:') ||
        url.startsWith('/') ||
        url.startsWith('http://') ||
        url.startsWith('https://')
    );
}

export function MediaView({ node }: MediaViewProps) {
    const { nodeType, mediaUrl, fileName, fileSize, mediaType } = node;
    const [showPreview, setShowPreview] = useState(true);
    const [fileContent, setFileContent] = useState<string | null>(null);
    const [isLoadingPreview, setIsLoadingPreview] = useState(false);
    const [previewError, setPreviewError] = useState<string | null>(null);
    const [mediaError, setMediaError] = useState(false);

    const canPreviewText = nodeType === 'file' && isPreviewableTextFile(mediaType, fileName);
    const mediaBroken =
        !mediaUrl ||
        mediaUrl.startsWith('blob:') ||
        !isPlayableMediaUrl(mediaUrl);

    const loadTextPreview = useCallback(async () => {
        if (!canPreviewText) return;

        setIsLoadingPreview(true);
        setPreviewError(null);

        try {
            // Prefer inline content saved with the node (no CORS / blob issues)
            if (node.content && node.content.trim().length > 0) {
                setFileContent(node.content);
                return;
            }

            if (!mediaUrl) {
                throw new Error('No file attached');
            }

            if (mediaUrl.startsWith('data:')) {
                setFileContent(decodeDataUrlText(mediaUrl));
                return;
            }

            if (mediaUrl.startsWith('blob:')) {
                throw new Error(
                    'This file used a temporary browser URL that is no longer available. Re-upload the file.'
                );
            }

            const response = await fetch(mediaUrl, { credentials: 'omit' });
            if (!response.ok) {
                throw new Error(`Could not load preview (${response.status}). You can still download the file.`);
            }
            setFileContent(await response.text());
        } catch (error) {
            console.error('Failed to load file preview:', error);
            setFileContent(null);
            setPreviewError(error instanceof Error ? error.message : 'Failed to load preview');
        } finally {
            setIsLoadingPreview(false);
        }
    }, [mediaUrl, canPreviewText, node.content]);

    useEffect(() => {
        setFileContent(null);
        setPreviewError(null);
        setMediaError(false);
    }, [mediaUrl, node._id]);

    useEffect(() => {
        if (!canPreviewText || !showPreview || fileContent !== null || previewError) return;
        void loadTextPreview();
    }, [canPreviewText, showPreview, fileContent, previewError, loadTextPreview]);

    if (!mediaUrl) {
        return (
            <div
                className="rounded-2xl border border-dashed p-8 text-center"
                style={{ borderColor: 'var(--gb-1)' }}
            >
                <p className="text-sm" style={{ color: 'var(--g-on-surface-variant)' }}>
                    No media file attached
                </p>
            </div>
        );
    }

    return (
        <div
            className="rounded-2xl border p-5"
            style={{
                background: 'var(--oil-lowest)',
                borderColor: 'var(--gb-1)',
                boxShadow: 'var(--g-shadow-1)',
            }}
        >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                    <p className="truncate font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                        {fileName || 'Media file'}
                    </p>
                    <p className="mt-0.5 text-sm" style={{ color: 'var(--g-on-surface-variant)' }}>
                        {[mediaType, fileSize ? formatFileSize(fileSize) : null].filter(Boolean).join(' · ')}
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {canPreviewText && (
                        <button
                            type="button"
                            onClick={() => setShowPreview(v => !v)}
                            className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold"
                            style={{
                                background: showPreview ? 'var(--g-accent)' : 'var(--oil-low)',
                                borderColor: 'var(--gb-1)',
                                color: showPreview ? 'var(--g-on-primary)' : 'var(--g-on-surface)',
                            }}
                        >
                            <span className="material-symbols-outlined text-[16px]">
                                {showPreview ? 'visibility' : 'visibility_off'}
                            </span>
                            {showPreview ? 'Preview' : 'Show Preview'}
                        </button>
                    )}
                    {!mediaUrl.startsWith('blob:') && (
                        <a
                            href={mediaUrl}
                            download={fileName || 'download'}
                            className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold"
                            style={{
                                background: 'var(--oil-low)',
                                borderColor: 'var(--gb-1)',
                                color: 'var(--g-on-surface)',
                            }}
                        >
                            <span className="material-symbols-outlined text-[16px]">download</span>
                            Download
                        </a>
                    )}
                </div>
            </div>

            {mediaBroken && (nodeType === 'image' || nodeType === 'video') && (
                <div
                    className="rounded-xl border border-dashed p-6 text-center"
                    style={{ borderColor: 'var(--gb-1)' }}
                >
                    <span
                        className="material-symbols-outlined text-[40px]"
                        style={{ color: 'var(--g-outline)' }}
                    >
                        {nodeType === 'video' ? 'videocam_off' : 'broken_image'}
                    </span>
                    <p className="mt-2 text-sm font-medium" style={{ color: 'var(--g-on-surface)' }}>
                        Media preview unavailable
                    </p>
                    <p className="mt-1 text-xs" style={{ color: 'var(--g-outline)' }}>
                        This file was saved with a temporary browser URL. Re-upload it to restore preview and download.
                    </p>
                </div>
            )}

            {nodeType === 'image' && !mediaBroken && (
                <div className="flex justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                        src={mediaUrl}
                        alt={node.title}
                        className="max-h-[600px] w-auto rounded-xl border"
                        style={{ borderColor: 'var(--gb-1)' }}
                        onError={() => setMediaError(true)}
                    />
                </div>
            )}

            {nodeType === 'video' && !mediaBroken && (
                mediaError ? (
                    <div
                        className="rounded-xl border border-dashed p-6 text-center"
                        style={{ borderColor: 'var(--gb-1)' }}
                    >
                        <span
                            className="material-symbols-outlined text-[40px]"
                            style={{ color: 'var(--g-outline)' }}
                        >
                            videocam_off
                        </span>
                        <p className="mt-2 text-sm font-medium" style={{ color: 'var(--g-on-surface)' }}>
                            Could not play this video
                        </p>
                        <p className="mt-1 text-xs" style={{ color: 'var(--g-outline)' }}>
                            The format may be unsupported, or the stored media is invalid. Try re-uploading as MP4 or WebM.
                        </p>
                        {!mediaUrl.startsWith('blob:') && (
                            <a
                                href={mediaUrl}
                                download={fileName || 'video'}
                                className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium"
                                style={{ color: 'var(--g-accent)' }}
                            >
                                <span className="material-symbols-outlined text-[16px]">download</span>
                                Download instead
                            </a>
                        )}
                    </div>
                ) : (
                    <video
                        key={mediaUrl}
                        src={mediaUrl}
                        controls
                        playsInline
                        preload="metadata"
                        className="w-full rounded-xl border"
                        style={{ borderColor: 'var(--gb-1)', maxHeight: 600, background: 'var(--oil-base)' }}
                        onError={() => setMediaError(true)}
                    >
                        Your browser does not support the video tag.
                    </video>
                )
            )}

            {nodeType === 'image' && mediaError && !mediaBroken && (
                <div
                    className="mt-3 rounded-xl border border-dashed p-4 text-center text-sm"
                    style={{ borderColor: 'var(--gb-1)', color: 'var(--g-outline)' }}
                >
                    Could not display this image. Try re-uploading.
                </div>
            )}

            {nodeType === 'file' && (
                <>
                    {canPreviewText && showPreview ? (
                        <div>
                            {isLoadingPreview ? (
                                <div className="flex items-center justify-center p-8">
                                    <span
                                        className="material-symbols-outlined animate-spin text-[32px]"
                                        style={{ color: 'var(--g-accent)' }}
                                    >
                                        progress_activity
                                    </span>
                                </div>
                            ) : previewError ? (
                                <div
                                    className="rounded-xl border border-dashed p-6 text-center"
                                    style={{ borderColor: 'var(--gb-1)' }}
                                >
                                    <p className="text-sm font-medium" style={{ color: 'var(--g-on-surface)' }}>
                                        Preview unavailable
                                    </p>
                                    <p className="mt-1 text-xs" style={{ color: 'var(--g-outline)' }}>
                                        {previewError}
                                    </p>
                                </div>
                            ) : (
                                <div
                                    className="rounded-xl border p-4"
                                    style={{
                                        background: 'var(--oil-base)',
                                        borderColor: 'var(--gb-1)',
                                    }}
                                >
                                    <pre
                                        className="overflow-x-auto text-sm"
                                        style={{
                                            color: 'var(--g-on-surface)',
                                            maxHeight: '600px',
                                            overflowY: 'auto',
                                            whiteSpace: 'pre-wrap',
                                            wordBreak: 'break-word',
                                        }}
                                    >
                                        <code>{fileContent}</code>
                                    </pre>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div
                            className="flex items-center justify-center gap-3 rounded-xl border-2 border-dashed p-8"
                            style={{ borderColor: 'var(--gb-1)' }}
                        >
                            <span
                                className="material-symbols-outlined text-[48px]"
                                style={{ color: 'var(--g-on-surface-variant)' }}
                            >
                                attach_file
                            </span>
                            <div>
                                <p className="font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                                    {fileName || 'File'}
                                </p>
                                <p className="text-sm" style={{ color: 'var(--g-on-surface-variant)' }}>
                                    {canPreviewText
                                        ? 'Click "Show Preview" to view'
                                        : 'Click download above to view this file'}
                                </p>
                            </div>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}
