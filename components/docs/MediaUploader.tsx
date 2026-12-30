'use client';

import { useState, useRef, useCallback } from 'react';
import { X, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import type { ContentType } from './ContentTypeSelector';
import { postFormDataWithProgress } from '@/lib/utils/client-fetch';

interface MediaUploaderProps {
    contentType: ContentType;
    /** Called with the original file, durable storage URL, and optional inline text for preview */
    onUpload: (file: File, mediaUrl: string, extras?: { textContent?: string }) => void;
    onCancel: () => void;
}

type UploadState =
    | { status: 'idle' }
    | { status: 'uploading'; fileName: string; progress: number }
    | {
          status: 'ready';
          fileName: string;
          preview?: string;
          file: File;
          mediaUrl: string;
          textContent?: string;
      }
    | { status: 'error'; fileName: string; message: string };

export function MediaUploader({ contentType, onUpload, onCancel }: MediaUploaderProps) {
    const [uploadState, setUploadState] = useState<UploadState>({ status: 'idle' });
    const [dragging, setDragging] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);

    const getAcceptTypes = () => {
        switch (contentType) {
            case 'image':
                return '.jpg,.jpeg,.png,.gif,.svg,.webp';
            case 'video':
                return '.mp4,.webm,.mov,.m4v';
            case 'document':
                return '.md,.txt,.pdf,.docx';
            case 'file':
            default:
                return '*';
        }
    };

    const getIcon = () => {
        switch (contentType) {
            case 'image':
                return 'image';
            case 'video':
                return 'video_library';
            case 'document':
                return 'description';
            case 'file':
            default:
                return 'attach_file';
        }
    };

    const getTitle = () => {
        switch (contentType) {
            case 'image':
                return 'Upload Image';
            case 'video':
                return 'Upload Video';
            case 'document':
                return 'Upload Document';
            case 'file':
            default:
                return 'Upload File';
        }
    };

    const handleFile = useCallback(async (file: File) => {
        setUploadState({ status: 'uploading', fileName: file.name, progress: 0 });

        try {
            const formData = new FormData();
            formData.append('file', file);

            const response = await postFormDataWithProgress(
                '/api/upload/docs-media',
                formData,
                pct => {
                    setUploadState(prev =>
                        prev.status === 'uploading'
                            ? { ...prev, progress: pct }
                            : { status: 'uploading', fileName: file.name, progress: pct }
                    );
                }
            );

            if (!response.ok) {
                const data = (await response.json().catch(() => ({}))) as {
                    error?: { message?: string } | string;
                };
                const message =
                    typeof data.error === 'object' && data.error?.message
                        ? data.error.message
                        : typeof data.error === 'string'
                          ? data.error
                          : 'Upload failed';
                throw new Error(message);
            }

            const data = (await response.json()) as { url: string; fileName?: string };
            if (!data.url || data.url.startsWith('blob:')) {
                throw new Error('Upload did not return a persistent URL');
            }

            let preview: string | undefined;
            if (contentType === 'image' && file.type.startsWith('image/')) {
                preview = data.url;
            }

            let textContent: string | undefined;
            const looksText =
                contentType === 'file' || contentType === 'document'
                    ? file.type.startsWith('text/') ||
                      /\.(md|txt|json|xml|html|css|js|ts|jsx|tsx|yml|yaml|csv|sql|sh|py|log)$/i.test(
                          file.name
                      )
                    : false;
            if (looksText && file.size <= 2 * 1024 * 1024) {
                textContent = await file.text();
            }

            setUploadState({
                status: 'ready',
                fileName: data.fileName || file.name,
                preview,
                file,
                mediaUrl: data.url,
                textContent,
            });
        } catch (err) {
            setUploadState({
                status: 'error',
                fileName: file.name,
                message: err instanceof Error ? err.message : 'Upload failed',
            });
        }
    }, [contentType]);

    const handleDrop = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        setDragging(false);
        const file = e.dataTransfer.files[0];
        if (file) void handleFile(file);
    }, [handleFile]);

    const handleConfirm = () => {
        if (uploadState.status === 'ready') {
            onUpload(uploadState.file, uploadState.mediaUrl, {
                textContent: uploadState.textContent,
            });
        }
    };

    return (
        <div
            className="rounded-2xl border p-6"
            style={{
                background: 'var(--oil-lowest)',
                borderColor: 'var(--gb-1)',
                boxShadow: 'var(--g-shadow-1)',
            }}
        >
            <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                    {getTitle()}
                </h3>
                <button
                    type="button"
                    onClick={onCancel}
                    className="hover:opacity-70"
                    style={{ color: 'var(--g-on-surface-variant)' }}
                >
                    <X className="h-5 w-5" />
                </button>
            </div>

            {uploadState.status === 'idle' && (
                <div
                    onDrop={handleDrop}
                    onDragOver={e => {
                        e.preventDefault();
                        setDragging(true);
                    }}
                    onDragLeave={() => setDragging(false)}
                    onClick={() => inputRef.current?.click()}
                    className="flex cursor-pointer flex-col items-center gap-3 rounded-xl border-2 border-dashed px-6 py-8 text-center transition-all"
                    style={{
                        background: dragging ? 'var(--oil-low)' : 'var(--oil-base)',
                        borderColor: dragging ? 'var(--g-accent)' : 'var(--gb-1)',
                    }}
                >
                    <div
                        className="flex h-14 w-14 items-center justify-center rounded-full"
                        style={{
                            background: 'var(--oil-mid)',
                            color: 'var(--g-accent)',
                        }}
                    >
                        <span className="material-symbols-outlined text-[32px]">{getIcon()}</span>
                    </div>
                    <div>
                        <p className="text-base font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                            Drop {contentType} here or <span style={{ color: 'var(--g-accent)' }}>browse</span>
                        </p>
                        <p className="mt-1 text-sm" style={{ color: 'var(--g-on-surface-variant)' }}>
                            Accepted: {getAcceptTypes()} · up to 50MB · stored permanently
                        </p>
                    </div>
                    <input
                        ref={inputRef}
                        type="file"
                        accept={getAcceptTypes()}
                        className="sr-only"
                        onChange={e => {
                            const file = e.target.files?.[0];
                            if (file) void handleFile(file);
                            e.target.value = '';
                        }}
                    />
                </div>
            )}

            {uploadState.status === 'uploading' && (
                <div
                    className="flex items-center gap-3 rounded-xl border p-4"
                    style={{
                        background: 'var(--oil-low)',
                        borderColor: 'var(--g-accent)',
                    }}
                >
                    <Loader2 className="h-5 w-5 flex-shrink-0 animate-spin" style={{ color: 'var(--g-accent)' }} />
                    <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                            {uploadState.fileName}
                        </p>
                        <div
                            className="mt-2 h-1.5 w-full overflow-hidden rounded-full"
                            style={{ background: 'var(--oil-mid)' }}
                        >
                            <div
                                className="h-full transition-all duration-300"
                                style={{
                                    width: `${uploadState.progress}%`,
                                    background: 'var(--g-accent)',
                                }}
                            />
                        </div>
                        <p className="mt-1 text-xs" style={{ color: 'var(--g-outline)' }}>
                            Uploading… {uploadState.progress}%
                        </p>
                    </div>
                </div>
            )}

            {uploadState.status === 'ready' && (
                <div>
                    {uploadState.preview && (
                        <div className="mb-4 flex justify-center">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src={uploadState.preview}
                                alt="Preview"
                                className="max-h-64 rounded-xl border"
                                style={{ borderColor: 'var(--gb-1)' }}
                            />
                        </div>
                    )}

                    <div
                        className="flex items-center gap-3 rounded-xl border p-4"
                        style={{
                            background: 'var(--oil-low)',
                            borderColor: 'var(--gb-1)',
                        }}
                    >
                        <CheckCircle2 className="h-5 w-5 flex-shrink-0" style={{ color: 'var(--g-done)' }} />
                        <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                                {uploadState.fileName}
                            </p>
                            <p className="truncate text-xs" style={{ color: 'var(--g-outline)' }}>
                                Ready to attach · permanent storage
                            </p>
                        </div>
                    </div>

                    <div className="mt-4 flex gap-2">
                        <button
                            type="button"
                            onClick={handleConfirm}
                            className="flex-1 rounded-xl px-4 py-2.5 font-semibold"
                            style={{ background: 'var(--g-accent)', color: 'var(--g-on-primary)' }}
                        >
                            Use this {contentType}
                        </button>
                        <button
                            type="button"
                            onClick={() => setUploadState({ status: 'idle' })}
                            className="rounded-xl border px-4 py-2.5 font-semibold"
                            style={{
                                background: 'var(--oil-low)',
                                borderColor: 'var(--gb-1)',
                                color: 'var(--g-on-surface)',
                            }}
                        >
                            Replace
                        </button>
                    </div>
                </div>
            )}

            {uploadState.status === 'error' && (
                <div
                    className="rounded-xl border p-4"
                    style={{
                        background: 'rgba(226,87,76,0.08)',
                        borderColor: 'rgba(226,87,76,0.35)',
                    }}
                >
                    <div className="flex items-start gap-3">
                        <AlertCircle className="h-5 w-5 flex-shrink-0" style={{ color: 'var(--g-error)' }} />
                        <div className="flex-1">
                            <p className="font-semibold" style={{ color: 'var(--g-error)' }}>
                                Upload Failed
                            </p>
                            <p className="mt-1 text-sm" style={{ color: 'var(--g-on-surface-variant)' }}>
                                {uploadState.message}
                            </p>
                            <button
                                type="button"
                                onClick={() => setUploadState({ status: 'idle' })}
                                className="mt-3 rounded-xl border px-4 py-2 text-sm font-semibold"
                                style={{
                                    background: 'var(--oil-base)',
                                    borderColor: 'var(--gb-1)',
                                    color: 'var(--g-on-surface)',
                                }}
                            >
                                Try Again
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
