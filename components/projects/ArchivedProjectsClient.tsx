'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { getCsrfToken } from '@/lib/utils/client-fetch';
import type { Project } from '@/lib/types/project.types';

interface ArchivedProjectsClientProps {
    projects: Project[];
}

export function ArchivedProjectsClient({ projects }: ArchivedProjectsClientProps) {
    const router = useRouter();
    const [restoring, setRestoring] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const handleRestore = async (projectId: string) => {
        if (!confirm('Are you sure you want to restore this project?')) return;

        setRestoring(projectId);
        setError(null);

        try {
            const csrfToken = await getCsrfToken();
            const response = await fetch(`/api/projects/${projectId}/unarchive`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-Token': csrfToken,
                },
            });

            if (!response.ok) {
                const data = await response.json();
                throw new Error(data.error?.message || 'Failed to restore project');
            }

            router.refresh();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to restore project');
        } finally {
            setRestoring(null);
        }
    };

    const formatDate = (date: string | Date) => {
        return new Date(date).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
        });
    };

    return (
        <div>
            {error && (
                <div className="mb-4 rounded-md bg-red-50 p-4 text-sm text-red-700 dark:bg-red-900/20 dark:text-red-400">
                    {error}
                </div>
            )}

            <div className="space-y-3">
                {projects.map(project => (
                    <div
                        key={project._id}
                        className="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900/50"
                    >
                        <div className="flex items-center justify-between">
                            <div>
                                <div className="flex items-center gap-2">
                                    <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                                        {project.name}
                                    </h3>
                                    <span className="inline-flex items-center rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-400">
                                        Archived
                                    </span>
                                </div>
                                <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
                                    {project.description}
                                </p>
                                {project.archivedAt && (
                                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-500">
                                        Archived on {formatDate(project.archivedAt)}
                                    </p>
                                )}
                            </div>

                            <Button
                                variant="primary"
                                size="sm"
                                isLoading={restoring === project._id}
                                disabled={!!restoring}
                                onClick={() => handleRestore(project._id)}
                            >
                                Restore
                            </Button>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
