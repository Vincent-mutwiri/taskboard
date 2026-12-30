'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Resource, ResourceKind } from '@/lib/types/resource.types';
import { Project } from '@/lib/types/project.types';
import { ResourceList } from './ResourceList';
import { ResourceUpload } from './ResourceUpload';

interface ResourceWithDetails extends Resource {
    uploaderName?: string;
    projectName?: string;
    projectNames?: string[];
}

interface ResourceListClientProps {
    initialResources: ResourceWithDetails[];
    projects: Project[];
}

const filters: Array<{ value: 'all' | ResourceKind; label: string; icon: string }> = [
    { value: 'all', label: 'All', icon: 'apps' },
    { value: 'link', label: 'Links', icon: 'link' },
    { value: 'video', label: 'Videos', icon: 'videocam' },
    { value: 'pdf', label: 'PDFs', icon: 'picture_as_pdf' },
    { value: 'file', label: 'Files', icon: 'draft' },
];

export function ResourceListClient({ initialResources, projects }: ResourceListClientProps) {
    const [showUpload, setShowUpload] = useState(false);
    const [query, setQuery] = useState('');
    const [kind, setKind] = useState<'all' | ResourceKind>('all');
    const [projectId, setProjectId] = useState('all');
    const router = useRouter();

    const projectOptions = useMemo(() => {
        return [...projects]
            .map(project => ({
                value: project._id,
                label: project.parentProjectId
                    ? `${projects.find(parent => parent._id === project.parentProjectId)?.name || 'Project'} / ${project.name}`
                    : project.name,
            }))
            .sort((a, b) => a.label.localeCompare(b.label));
    }, [projects]);

    const visibleResources = useMemo(() => {
        const q = query.trim().toLowerCase();
        return initialResources.filter(resource => {
            const matchesKind = kind === 'all' || resource.kind === kind;
            const matchesProject =
                projectId === 'all' ||
                resource.projectIds.includes(projectId) ||
                resource.projectId === projectId;
            const haystack = [
                resource.title,
                resource.description,
                resource.fileName,
                resource.externalUrl,
                resource.uploaderName,
                ...(resource.projectNames || []),
            ]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();
            return matchesKind && matchesProject && (!q || haystack.includes(q));
        });
    }, [initialResources, kind, projectId, query]);

    const counts = useMemo(() => {
        return initialResources.reduce<Record<ResourceKind, number>>(
            (acc, resource) => {
                acc[resource.kind] += 1;
                return acc;
            },
            { link: 0, video: 0, pdf: 0, file: 0 }
        );
    }, [initialResources]);

    const handleUploadSuccess = () => {
        setShowUpload(false);
        router.refresh();
    };

    return (
        <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <SummaryCard label="Links" value={counts.link} icon="link" />
                <SummaryCard label="Videos" value={counts.video} icon="videocam" />
                <SummaryCard label="PDFs" value={counts.pdf} icon="picture_as_pdf" />
                <SummaryCard label="Files" value={counts.file} icon="draft" />
            </div>

            <div
                className="rounded-2xl p-4"
                style={{
                    background: 'var(--oil-lowest)',
                    border: '1px solid var(--gb-1)',
                    boxShadow: 'var(--g-shadow-1)',
                }}
            >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="relative min-w-0 flex-1">
                        <span
                            className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[18px]"
                            style={{ color: 'var(--g-outline)' }}
                        >
                            search
                        </span>
                        <input
                            value={query}
                            onChange={e => setQuery(e.target.value)}
                            className="w-full rounded-xl py-2.5 pl-10 pr-3 text-sm outline-none"
                            style={{
                                background: 'var(--oil-low)',
                                border: '1px solid var(--gb-1)',
                                color: 'var(--g-on-surface)',
                            }}
                            placeholder="Search resources, projects, uploaders…"
                        />
                    </div>

                    <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center">
                        <div
                            className="flex gap-1 overflow-x-auto rounded-xl p-1 scrollbar-none"
                            style={{ background: 'var(--oil-low)', border: '1px solid var(--gb-1)' }}
                        >
                            {filters.map(filter => {
                                const active = kind === filter.value;
                                return (
                                    <button
                                        key={filter.value}
                                        type="button"
                                        onClick={() => setKind(filter.value)}
                                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-medium"
                                        style={
                                            active
                                                ? {
                                                      background: 'var(--g-on-surface)',
                                                      color: 'var(--oil-base)',
                                                  }
                                                : { color: 'var(--g-on-surface-variant)' }
                                        }
                                    >
                                        <span className="material-symbols-outlined text-[16px]">
                                            {filter.icon}
                                        </span>
                                        {filter.label}
                                    </button>
                                );
                            })}
                        </div>

                        <select
                            value={projectId}
                            onChange={e => setProjectId(e.target.value)}
                            className="w-full rounded-xl px-3 py-2.5 text-sm outline-none sm:w-56"
                            style={{
                                background: 'var(--oil-low)',
                                border: '1px solid var(--gb-1)',
                                color: 'var(--g-on-surface)',
                            }}
                        >
                            <option value="all">All projects</option>
                            {projectOptions.map(project => (
                                <option key={project.value} value={project.value}>
                                    {project.label}
                                </option>
                            ))}
                        </select>

                        <button
                            type="button"
                            onClick={() => setShowUpload(current => !current)}
                            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold"
                            style={{ background: 'var(--g-accent)', color: 'var(--g-on-primary)' }}
                        >
                            <span className="material-symbols-outlined text-[18px]">
                                {showUpload ? 'close' : 'add'}
                            </span>
                            {showUpload ? 'Close' : 'Add resource'}
                        </button>
                    </div>
                </div>
            </div>

            {showUpload && (
                <ResourceUpload
                    projects={projects}
                    onSuccess={handleUploadSuccess}
                    onCancel={() => setShowUpload(false)}
                />
            )}

            <ResourceList resources={visibleResources} />
        </div>
    );
}

function SummaryCard({
    label,
    value,
    icon,
}: {
    label: string;
    value: number;
    icon: string;
}) {
    return (
        <div
            className="rounded-2xl p-4"
            style={{
                background: 'var(--oil-lowest)',
                border: '1px solid var(--gb-1)',
                boxShadow: 'var(--g-shadow-1)',
            }}
        >
            <div className="mb-3 flex items-center justify-between">
                <p className="text-sm" style={{ color: 'var(--g-outline)' }}>
                    {label}
                </p>
                <span
                    className="material-symbols-outlined text-[18px]"
                    style={{ color: 'var(--g-accent)' }}
                >
                    {icon}
                </span>
            </div>
            <p
                className="text-2xl font-semibold"
                style={{
                    color: 'var(--g-on-surface)',
                    fontFamily: 'var(--font-jetbrains), monospace',
                }}
            >
                {value}
            </p>
        </div>
    );
}
