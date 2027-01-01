'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ProjectsView } from '@/components/projects/ProjectsView';
import Link from 'next/link';
import type { ProjectWithStats } from '@/lib/types/project.types';
import { useEffect } from 'react';

// Skeleton loader
function ProjectsGridSkeleton() {
    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((i) => (
                <div
                    key={i}
                    className="rounded-lg p-4 animate-pulse"
                    style={{
                        background: 'var(--oil-lowest)',
                        border: '1px solid var(--gb-1)',
                    }}
                >
                    <div className="flex gap-3 mb-3">
                        <div className="w-20 h-20 rounded-lg" style={{ background: 'var(--oil-low)' }} />
                        <div className="flex-1">
                            <div className="h-4 rounded mb-2" style={{ background: 'var(--oil-low)', width: '60%' }} />
                            <div className="h-3 rounded" style={{ background: 'var(--oil-low)', width: '40%' }} />
                        </div>
                    </div>
                    <div className="h-3 rounded mb-2" style={{ background: 'var(--oil-low)' }} />
                    <div className="h-3 rounded mb-3" style={{ background: 'var(--oil-low)', width: '80%' }} />
                    <div className="h-2 rounded" style={{ background: 'var(--oil-low)' }} />
                </div>
            ))}
        </div>
    );
}

async function fetchProjects(): Promise<ProjectWithStats[]> {
    const response = await fetch('/api/projects?includeStats=true', {
        credentials: 'same-origin',
    });
    if (!response.ok) {
        throw new Error('Failed to fetch projects');
    }
    const data = await response.json();
    return data.projects || data.data || [];
}

export function ProjectsListCached() {
    const queryClient = useQueryClient();
    
    const { data: projects, isLoading, error, dataUpdatedAt } = useQuery({
        queryKey: ['projects'],
        queryFn: fetchProjects,
        staleTime: 5 * 60 * 1000, // 5 minutes
        gcTime: 10 * 60 * 1000, // 10 minutes
    });

    // Listen for cache invalidation events
    useEffect(() => {
        const handleInvalidate = () => {
            queryClient.invalidateQueries({ queryKey: ['projects'] });
        };

        window.addEventListener('invalidate:projects', handleInvalidate);
        return () => window.removeEventListener('invalidate:projects', handleInvalidate);
    }, [queryClient]);

    if (isLoading) {
        return <ProjectsGridSkeleton />;
    }

    if (error) {
        return (
            <div 
                className="rounded-lg py-12 text-center"
                style={{
                    background: 'var(--oil-lowest)',
                    border: '1px solid var(--gb-1)',
                }}
            >
                <span className="material-symbols-outlined mx-auto text-[48px] text-red-500">error</span>
                <h3 className="mt-2 text-sm font-medium" style={{ color: 'var(--g-on-surface)' }}>Error loading projects</h3>
                <p className="mt-1 text-sm" style={{ color: 'var(--g-on-surface-variant)' }}>
                    {error instanceof Error ? error.message : 'An error occurred'}
                </p>
            </div>
        );
    }

    if (!projects || projects.length === 0) {
        return (
            <div 
                className="rounded-lg py-12 text-center"
                style={{
                    background: 'var(--oil-lowest)',
                    border: '1px solid var(--gb-1)',
                }}
            >
                <span className="material-symbols-outlined mx-auto text-[48px]" style={{ color: 'var(--g-outline)' }}>
                    folder_off
                </span>
                <h3 className="mt-2 text-base font-semibold" style={{ color: 'var(--g-on-surface)' }}>Create your first project</h3>
                <p className="mt-1 text-sm" style={{ color: 'var(--g-on-surface-variant)' }}>Create a project to start adding and organizing your tasks.</p>
                <div className="mt-6">
                    <Link
                        href="/projects/new"
                        className="inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors"
                        style={{
                            background: 'var(--g-accent)',
                            color: 'var(--g-on-primary)',
                        }}
                    >
                        <span className="material-symbols-outlined text-[18px]">add</span>
                        Create your first project
                    </Link>
                </div>
            </div>
        );
    }

    // ProjectsView copies its props into state for drag and drop, so remount it on fresh data.
    return <ProjectsView key={dataUpdatedAt} projects={projects} />;
}
