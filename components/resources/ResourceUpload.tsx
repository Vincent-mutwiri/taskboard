'use client';

import { ChangeEvent, DragEvent, useMemo, useRef, useState } from 'react';
import { FileText, Link as LinkIcon, Upload, Video, X } from 'lucide-react';
import { Project } from '@/lib/types/project.types';
import { ResourceKind } from '@/lib/types/resource.types';
import { validateResourceFile } from '@/lib/schemas/resource.schema';
import { postFormDataWithProgress } from '@/lib/utils/client-fetch';
import { useToast } from '@/components/providers/ToastProvider';
import { notifyGamificationChanged } from '@/lib/utils/gamification-client';

interface ResourceUploadProps {
    projects: Project[];
    onSuccess?: () => void;
    onCancel?: () => void;
}

const resourceKinds: Array<{ value: ResourceKind; label: string; icon: typeof LinkIcon }> = [
    { value: 'link', label: 'Link', icon: LinkIcon },
    { value: 'video', label: 'Video', icon: Video },
    { value: 'pdf', label: 'PDF', icon: FileText },
    { value: 'file', label: 'File', icon: Upload },
];

const fieldStyle: React.CSSProperties = {
    background: 'var(--oil-low)',
    border: '1px solid var(--gb-1)',
    color: 'var(--g-on-surface)',
};

const accentBtn: React.CSSProperties = {
    background: 'var(--g-accent)',
    color: 'var(--g-on-primary)',
};

const ghostBtn: React.CSSProperties = {
    border: '1px solid var(--gb-1)',
    color: 'var(--g-on-surface-variant)',
    background: 'transparent',
};

export function ResourceUpload({ projects, onSuccess, onCancel }: ResourceUploadProps) {
    const toast = useToast();
    const [kind, setKind] = useState<ResourceKind>('link');
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [externalUrl, setExternalUrl] = useState('');
    const [file, setFile] = useState<File | null>(null);
    const [projectIds, setProjectIds] = useState<string[]>([]);
    const [uploading, setUploading] = useState(false);
    const [progress, setProgress] = useState<number | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [dragActive, setDragActive] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const groupedProjects = useMemo(() => {
        const roots = projects.filter(project => !project.parentProjectId);
        const children = projects.filter(project => project.parentProjectId);
        return [
            ...roots.map(project => ({ ...project, displayName: project.name })),
            ...children.map(project => ({
                ...project,
                displayName: `${projects.find(parent => parent._id === project.parentProjectId)?.name || 'Project'} / ${project.name}`,
            })),
        ].sort((a, b) => a.displayName.localeCompare(b.displayName));
    }, [projects]);

    const requiresFile = kind === 'pdf' || kind === 'file';

    const handleDrag = (e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        setDragActive(e.type === 'dragenter' || e.type === 'dragover');
    };

    const handleDrop = (e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        setDragActive(false);
        setError(null);

        if (e.dataTransfer.files?.[0]) {
            setFile(e.dataTransfer.files[0]);
        }
    };

    const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
        setError(null);
        setFile(e.target.files?.[0] || null);
    };

    const toggleProject = (projectId: string) => {
        setProjectIds(current =>
            current.includes(projectId) ? current.filter(id => id !== projectId) : [...current, projectId]
        );
    };

    const resetForm = () => {
        setKind('link');
        setTitle('');
        setDescription('');
        setExternalUrl('');
        setFile(null);
        setProjectIds([]);
        setProgress(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const handleUpload = async () => {
        if (!title.trim()) {
            setError('Add a resource title');
            return;
        }
        if (requiresFile && !file) {
            setError('Choose a file to upload');
            return;
        }
        if (!requiresFile && !externalUrl.trim()) {
            setError('Add a resource URL');
            return;
        }
        if (file) {
            const validation = validateResourceFile(file);
            if (!validation.valid) {
                setError(validation.error || 'Invalid file');
                return;
            }
        }

        setUploading(true);
        setError(null);
        setProgress(file ? 0 : null);

        try {
            const formData = new FormData();
            formData.append('kind', kind);
            formData.append('title', title.trim());
            if (description.trim()) formData.append('description', description.trim());
            if (externalUrl.trim()) formData.append('externalUrl', externalUrl.trim());
            if (file) formData.append('file', file);
            projectIds.forEach(projectId => formData.append('projectIds', projectId));

            const response = await postFormDataWithProgress('/api/resources', formData, pct => setProgress(pct));

            if (!response.ok) {
                let message = 'Failed to add resource';
                try {
                    const errorData = (await response.json()) as { error?: { message?: string } | string };
                    message =
                        typeof errorData.error === 'object' && errorData.error?.message
                            ? errorData.error.message
                            : typeof errorData.error === 'string'
                              ? errorData.error
                              : message;
                } catch {
                    /* ignore */
                }
                throw new Error(message);
            }

            toast('Resource added successfully', 'success');
            notifyGamificationChanged();
            resetForm();
            onSuccess?.();
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Failed to add resource';
            setError(message);
            toast(message, 'error');
        } finally {
            setUploading(false);
            setProgress(null);
        }
    };

    const formatFileSize = (bytes: number): string => {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return `${Math.round((bytes / Math.pow(k, i)) * 100) / 100} ${sizes[i]}`;
    };

    return (
        <div
            className="rounded-2xl p-5"
            style={{
                background: 'var(--oil-lowest)',
                border: '1px solid var(--gb-1)',
                boxShadow: 'var(--g-shadow-1)',
            }}
        >
            <div className="mb-5 flex items-start justify-between gap-4">
                <div>
                    <h2 className="text-lg font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                        Add resource
                    </h2>
                    <p className="mt-1 text-sm" style={{ color: 'var(--g-outline)' }}>
                        Save a reference once and attach it to every relevant project or subproject.
                    </p>
                </div>
                {onCancel && (
                    <button
                        type="button"
                        onClick={onCancel}
                        className="rounded-xl p-2 transition-colors hover:bg-[var(--oil-high)]"
                        style={{ color: 'var(--g-outline)' }}
                        aria-label="Close resource form"
                    >
                        <X className="h-4 w-4" />
                    </button>
                )}
            </div>

            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
                <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {resourceKinds.map(option => {
                            const Icon = option.icon;
                            const active = kind === option.value;
                            return (
                                <button
                                    key={option.value}
                                    type="button"
                                    onClick={() => {
                                        setKind(option.value);
                                        setError(null);
                                    }}
                                    className="flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-colors"
                                    style={
                                        active
                                            ? {
                                                  background: 'var(--g-accent-dim)',
                                                  border: '1px solid var(--g-accent)',
                                                  color: 'var(--g-accent)',
                                              }
                                            : {
                                                  background: 'var(--oil-low)',
                                                  border: '1px solid var(--gb-1)',
                                                  color: 'var(--g-on-surface-variant)',
                                              }
                                    }
                                >
                                    <Icon className="h-4 w-4" />
                                    {option.label}
                                </button>
                            );
                        })}
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="sm:col-span-2">
                            <label
                                htmlFor="resource-title"
                                className="mb-1 block text-sm font-medium"
                                style={{ color: 'var(--g-on-surface)' }}
                            >
                                Title
                            </label>
                            <input
                                id="resource-title"
                                value={title}
                                onChange={e => setTitle(e.target.value)}
                                className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                                style={fieldStyle}
                                placeholder="Curriculum guide, demo video, vendor link..."
                                disabled={uploading}
                            />
                        </div>

                        {!requiresFile && (
                            <div className="sm:col-span-2">
                                <label
                                    htmlFor="resource-url"
                                    className="mb-1 block text-sm font-medium"
                                    style={{ color: 'var(--g-on-surface)' }}
                                >
                                    URL
                                </label>
                                <input
                                    id="resource-url"
                                    type="url"
                                    value={externalUrl}
                                    onChange={e => setExternalUrl(e.target.value)}
                                    className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                                    style={fieldStyle}
                                    placeholder={kind === 'video' ? 'https://youtube.com/...' : 'https://...'}
                                    disabled={uploading}
                                />
                            </div>
                        )}

                        {requiresFile && (
                            <div className="sm:col-span-2">
                                <div
                                    className="rounded-2xl border-2 border-dashed p-6 text-center transition-colors"
                                    style={
                                        dragActive
                                            ? {
                                                  borderColor: 'var(--g-accent)',
                                                  background: 'var(--g-accent-dim)',
                                              }
                                            : { borderColor: 'var(--gb-1)' }
                                    }
                                    onDragEnter={handleDrag}
                                    onDragLeave={handleDrag}
                                    onDragOver={handleDrag}
                                    onDrop={handleDrop}
                                >
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        onChange={handleFileChange}
                                        className="hidden"
                                        id="resource-file-upload"
                                    />
                                    {!file ? (
                                        <div>
                                            <Upload
                                                className="mx-auto h-8 w-8"
                                                style={{ color: 'var(--g-outline)' }}
                                            />
                                            <label
                                                htmlFor="resource-file-upload"
                                                className="mt-3 inline-block cursor-pointer text-sm font-medium"
                                                style={{ color: 'var(--g-accent)' }}
                                            >
                                                Choose a file
                                            </label>
                                            <span className="text-sm" style={{ color: 'var(--g-outline)' }}>
                                                {' '}
                                                or drag and drop
                                            </span>
                                            <p className="mt-1 text-xs" style={{ color: 'var(--g-outline)' }}>
                                                PDF, Office, images, zip, and more up to 50MB
                                            </p>
                                        </div>
                                    ) : (
                                        <div className="flex items-center justify-center gap-3">
                                            <FileText
                                                className="h-7 w-7"
                                                style={{ color: 'var(--g-accent)' }}
                                            />
                                            <div className="text-left">
                                                <p
                                                    className="text-sm font-medium"
                                                    style={{ color: 'var(--g-on-surface)' }}
                                                >
                                                    {file.name}
                                                </p>
                                                <p className="text-xs" style={{ color: 'var(--g-outline)' }}>
                                                    {formatFileSize(file.size)}
                                                </p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setFile(null);
                                                    if (fileInputRef.current) fileInputRef.current.value = '';
                                                }}
                                                className="rounded-xl p-1"
                                                style={{ color: 'var(--g-error)' }}
                                                aria-label="Remove file"
                                            >
                                                <X className="h-4 w-4" />
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        <div className="sm:col-span-2">
                            <label
                                htmlFor="resource-description"
                                className="mb-1 block text-sm font-medium"
                                style={{ color: 'var(--g-on-surface)' }}
                            >
                                Notes
                            </label>
                            <textarea
                                id="resource-description"
                                value={description}
                                onChange={e => setDescription(e.target.value)}
                                rows={3}
                                className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                                style={fieldStyle}
                                placeholder="What this resource is for, when to use it, or key context."
                                disabled={uploading}
                            />
                        </div>
                    </div>
                </div>

                <div
                    className="rounded-2xl p-4"
                    style={{ background: 'var(--oil-low)', border: '1px solid var(--gb-1)' }}
                >
                    <div className="mb-3">
                        <h3 className="text-sm font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                            Associated projects
                        </h3>
                        <p className="mt-1 text-xs" style={{ color: 'var(--g-outline)' }}>
                            Select every project or subproject this resource belongs to.
                        </p>
                    </div>
                    <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                        {groupedProjects.map(project => (
                            <label
                                key={project._id}
                                className="flex cursor-pointer items-start gap-2 rounded-xl p-2 text-sm transition-colors hover:bg-[var(--oil-high)]"
                                style={{
                                    background: 'var(--oil-lowest)',
                                    border: '1px solid var(--gb-1)',
                                }}
                            >
                                <input
                                    type="checkbox"
                                    checked={projectIds.includes(project._id)}
                                    onChange={() => toggleProject(project._id)}
                                    className="mt-0.5 h-4 w-4 rounded"
                                    style={{ accentColor: 'var(--g-accent)' }}
                                    disabled={uploading}
                                />
                                <span className="min-w-0">
                                    <span
                                        className="block truncate font-medium"
                                        style={{ color: 'var(--g-on-surface)' }}
                                    >
                                        {project.displayName}
                                    </span>
                                    {project.parentProjectId && (
                                        <span className="text-xs" style={{ color: 'var(--g-outline)' }}>
                                            Subproject
                                        </span>
                                    )}
                                </span>
                            </label>
                        ))}
                    </div>
                </div>
            </div>

            {progress !== null && uploading && (
                <div className="mt-4 space-y-1">
                    <div
                        className="h-2 w-full overflow-hidden rounded-full"
                        style={{ background: 'var(--oil-high)' }}
                    >
                        <div
                            className="h-full transition-all duration-300"
                            style={{ width: `${progress}%`, background: 'var(--g-accent)' }}
                        />
                    </div>
                    <p className="text-xs" style={{ color: 'var(--g-outline)' }}>
                        Uploading... {progress}%
                    </p>
                </div>
            )}

            {error && (
                <div
                    className="mt-4 rounded-xl p-3"
                    style={{
                        background: 'rgba(226,87,76,0.12)',
                        border: '1px solid rgba(226,87,76,0.25)',
                    }}
                >
                    <p className="text-sm" style={{ color: 'var(--g-error)' }}>
                        {error}
                    </p>
                </div>
            )}

            <div className="mt-5 flex justify-end gap-3">
                {onCancel && (
                    <button
                        type="button"
                        onClick={onCancel}
                        disabled={uploading}
                        className="rounded-xl px-4 py-2 text-sm font-medium disabled:opacity-50"
                        style={ghostBtn}
                    >
                        Cancel
                    </button>
                )}
                <button
                    type="button"
                    onClick={handleUpload}
                    disabled={uploading}
                    className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50"
                    style={accentBtn}
                >
                    <Upload className="h-4 w-4" />
                    {uploading ? 'Saving...' : 'Save resource'}
                </button>
            </div>
        </div>
    );
}
