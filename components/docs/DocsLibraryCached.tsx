'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LibraryGrid } from '@/components/docs/LibraryGrid';
import type { DocNodeWithMeta } from '@/lib/types/doc.types';
import { useEffect } from 'react';

function DocsGridSkeleton() {
    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((i) => (
                <div
                    key={i}
                    className="rounded-2xl p-6 animate-pulse bg-surface-container-low shadow-lg"
                >
                    <div className="h-6 rounded mb-3 bg-surface-container-highest" style={{ width: '60%' }} />
                    <div className="h-4 rounded mb-2 bg-surface-container-highest" />
                    <div className="h-4 rounded mb-4 bg-surface-container-highest" style={{ width: '80%' }} />
                    <div className="h-3 rounded bg-surface-container-highest" style={{ width: '40%' }} />
                </div>
            ))}
        </div>
    );
}

async function fetchDocs(): Promise<DocNodeWithMeta[]> {
    const response = await fetch('/api/docs/spaces', {
        credentials: 'same-origin',
    });
    if (!response.ok) {
        throw new Error('Failed to fetch docs');
    }
    const data = await response.json();
    return data.spaces || data.data || [];
}

export function DocsLibraryCached() {
    const queryClient = useQueryClient();
    
    const { data: spaces, isLoading, error } = useQuery({
        queryKey: ['docs', 'spaces'],
        queryFn: fetchDocs,
        staleTime: 5 * 60 * 1000,
        gcTime: 10 * 60 * 1000,
    });

    useEffect(() => {
        const handleInvalidate = () => {
            queryClient.invalidateQueries({ queryKey: ['docs'] });
        };
        window.addEventListener('invalidate:docs', handleInvalidate);
        return () => window.removeEventListener('invalidate:docs', handleInvalidate);
    }, [queryClient]);

    if (isLoading) {
        return <DocsGridSkeleton />;
    }

    if (error) {
        return (
            <div className="rounded-2xl py-12 text-center bg-surface-container-low">
                <span className="material-symbols-outlined mx-auto text-[48px] text-red-500">error</span>
                <h3 className="mt-2 text-sm font-medium text-primary">Error loading documentation</h3>
                <p className="mt-1 text-sm text-on-surface-variant">
                    {error instanceof Error ? error.message : 'An error occurred'}
                </p>
            </div>
        );
    }

    if (!spaces || spaces.length === 0) {
        return (
            <div className="rounded-2xl py-12 text-center bg-surface-container-low">
                <span className="material-symbols-outlined mx-auto text-[48px] text-outline">
                    folder_off
                </span>
                <h3 className="mt-2 text-sm font-medium text-primary">No documentation spaces</h3>
                <p className="mt-1 text-sm text-on-surface-variant">Create your first space to get started.</p>
            </div>
        );
    }

    return <LibraryGrid spaces={spaces} />;
}
