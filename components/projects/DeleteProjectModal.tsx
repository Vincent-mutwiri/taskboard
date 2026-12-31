'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/providers/ToastProvider';
import { fetchWithCsrf } from '@/lib/utils/client-fetch';

interface DeleteProjectModalProps {
    isOpen: boolean;
    onClose: () => void;
    projectId: string;
    projectName: string;
}

type RemovalAction = 'delete' | 'archive';

export function DeleteProjectModal({ isOpen, onClose, projectId, projectName }: DeleteProjectModalProps) {
    const router = useRouter();
    const queryClient = useQueryClient();
    const toast = useToast();
    const [pending, setPending] = useState<RemovalAction | null>(null);
    const [error, setError] = useState<string | null>(null);

    const handleClose = () => {
        setError(null);
        onClose();
    };

    const removeProject = async (action: RemovalAction) => {
        setPending(action);
        setError(null);
        try {
            const response = action === 'delete'
                ? await fetchWithCsrf(`/api/projects/${projectId}`, { method: 'DELETE' })
                : await fetchWithCsrf(`/api/projects/${projectId}/archive`, { method: 'POST' });
            if (!response.ok) {
                const data = await response.json().catch(() => null);
                throw new Error(data?.error?.message || `Failed to ${action} project`);
            }
            toast(action === 'delete' ? 'Project deleted' : 'Project archived', 'success');
            handleClose();
            await queryClient.invalidateQueries({ queryKey: ['projects'] });
            router.push('/projects');
        } catch (err) {
            setError(err instanceof Error ? err.message : `Failed to ${action} project`);
        } finally {
            setPending(null);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={handleClose} title="Delete project?" size="md">
            <div className="space-y-4">
                <p className="text-sm text-gray-700 dark:text-gray-300">
                    <strong>{projectName}</strong>, its subprojects and all of their tasks will be permanently
                    deleted. This cannot be undone. Archive it instead if you may need it later.
                </p>

                {error && (
                    <div role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/20 dark:text-red-400">
                        {error}
                    </div>
                )}

                <div className="flex flex-wrap justify-end gap-3 pt-2">
                    <Button variant="secondary" onClick={handleClose} disabled={pending !== null}>
                        Cancel
                    </Button>
                    <Button
                        variant="secondary"
                        onClick={() => void removeProject('archive')}
                        isLoading={pending === 'archive'}
                        disabled={pending !== null}
                    >
                        Archive
                    </Button>
                    <Button
                        variant="danger"
                        onClick={() => void removeProject('delete')}
                        isLoading={pending === 'delete'}
                        disabled={pending !== null}
                    >
                        Delete
                    </Button>
                </div>
            </div>
        </Modal>
    );
}
