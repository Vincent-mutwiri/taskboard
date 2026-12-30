'use client';

import { useState } from 'react';
import { Resource, ResourceKind } from '@/lib/types/resource.types';

interface ResourceWithDetails extends Resource {
    uploaderName?: string;
    projectName?: string;
    projectNames?: string[];
}

interface ResourceListProps {
    resources: ResourceWithDetails[];
}

const kindIcons: Record<ResourceKind, string> = {
    link: 'link',
    video: 'videocam',
    pdf: 'picture_as_pdf',
    file: 'draft',
};

export function ResourceList({ resources }: ResourceListProps) {
    const [openingId, setOpeningId] = useState<string | null>(null);

    const handleOpen = (resource: Resource) => {
        setOpeningId(resource._id);
        window.open(resource.externalUrl || resource.s3Url, '_blank', 'noopener,noreferrer');
        window.setTimeout(() => setOpeningId(null), 400);
    };

    const formatFileSize = (bytes: number): string => {
        if (!bytes) return '';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return `${Math.round((bytes / Math.pow(k, i)) * 100) / 100} ${sizes[i]}`;
    };

    const formatDate = (date: Date): string => {
        return new Date(date).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        });
    };

    if (resources.length === 0) {
        return (
            <div
                className="flex flex-col items-center justify-center rounded-2xl px-6 py-16 text-center"
                style={{
                    background: 'var(--oil-lowest)',
                    border: '1px dashed var(--gb-2)',
                }}
            >
                <div
                    className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl"
                    style={{ background: 'var(--oil-high)', color: 'var(--g-accent)' }}
                >
                    <span className="material-symbols-outlined text-[28px]">inventory_2</span>
                </div>
                <h3 className="text-sm font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                    No resources found
                </h3>
                <p className="mt-1 max-w-sm text-sm" style={{ color: 'var(--g-on-surface-variant)' }}>
                    Add a link, video, PDF, or file to start building the library.
                </p>
            </div>
        );
    }

    return (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {resources.map(resource => {
                const projectNames = resource.projectNames?.length
                    ? resource.projectNames
                    : resource.projectName
                      ? [resource.projectName]
                      : [];
                return (
                    <article
                        key={resource._id}
                        className="flex min-h-56 flex-col rounded-2xl p-4 transition-colors hover:bg-[var(--oil-low)]"
                        style={{
                            background: 'var(--oil-lowest)',
                            border: '1px solid var(--gb-1)',
                            boxShadow: 'var(--g-shadow-1)',
                        }}
                    >
                        <div className="flex items-start justify-between gap-3">
                            <div className="flex min-w-0 items-start gap-3">
                                <div
                                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                                    style={{
                                        background: 'var(--oil-high)',
                                        color: 'var(--g-accent)',
                                    }}
                                >
                                    <span className="material-symbols-outlined text-[20px]">
                                        {kindIcons[resource.kind]}
                                    </span>
                                </div>
                                <div className="min-w-0">
                                    <h3
                                        className="line-clamp-2 text-base font-semibold"
                                        style={{ color: 'var(--g-on-surface)' }}
                                    >
                                        {resource.title || resource.fileName}
                                    </h3>
                                    <p className="mt-1 text-xs" style={{ color: 'var(--g-outline)' }}>
                                        {resource.uploaderName || 'Unknown'} ·{' '}
                                        {formatDate(resource.uploadedAt)}
                                    </p>
                                </div>
                            </div>
                            <span
                                className="shrink-0 rounded-full px-2.5 py-1 text-xs font-medium capitalize"
                                style={{
                                    background: 'var(--g-accent-dim)',
                                    color: 'var(--g-accent)',
                                }}
                            >
                                {resource.kind}
                            </span>
                        </div>

                        {resource.description && (
                            <p
                                className="mt-4 line-clamp-3 text-sm leading-relaxed"
                                style={{ color: 'var(--g-on-surface-variant)' }}
                            >
                                {resource.description}
                            </p>
                        )}

                        <div className="mt-4 flex flex-wrap gap-2">
                            {projectNames.length > 0 ? (
                                projectNames.slice(0, 4).map(name => (
                                    <span
                                        key={name}
                                        className="rounded-lg px-2 py-1 text-xs font-medium"
                                        style={{
                                            background: 'var(--oil-high)',
                                            color: 'var(--g-on-surface-variant)',
                                        }}
                                    >
                                        {name}
                                    </span>
                                ))
                            ) : (
                                <span
                                    className="rounded-lg px-2 py-1 text-xs"
                                    style={{ color: 'var(--g-outline)' }}
                                >
                                    Unassigned
                                </span>
                            )}
                            {projectNames.length > 4 && (
                                <span
                                    className="rounded-lg px-2 py-1 text-xs"
                                    style={{ color: 'var(--g-outline)' }}
                                >
                                    +{projectNames.length - 4}
                                </span>
                            )}
                        </div>

                        <div className="mt-auto flex items-end justify-between gap-3 pt-5">
                            <div className="min-w-0 text-xs" style={{ color: 'var(--g-outline)' }}>
                                {resource.fileSize > 0 ? (
                                    <>
                                        <span className="block truncate">{resource.fileName}</span>
                                        <span>{formatFileSize(resource.fileSize)}</span>
                                    </>
                                ) : (
                                    <span className="block truncate">
                                        {resource.externalUrl || resource.s3Url}
                                    </span>
                                )}
                            </div>
                            <button
                                type="button"
                                onClick={() => handleOpen(resource)}
                                disabled={openingId === resource._id}
                                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold disabled:opacity-50"
                                style={{
                                    background: 'var(--g-accent)',
                                    color: 'var(--g-on-primary)',
                                }}
                            >
                                <span className="material-symbols-outlined text-[16px]">open_in_new</span>
                                {openingId === resource._id ? 'Opening' : 'Open'}
                            </button>
                        </div>
                    </article>
                );
            })}
        </div>
    );
}
