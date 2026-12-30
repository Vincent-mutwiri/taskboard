'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { getCsrfToken } from '@/lib/utils/client-fetch';
import type { DeletionMode, TaskReassignmentPlan } from '@/lib/types/deletion-request.types';

interface DeleteProjectModalProps {
    isOpen: boolean;
    onClose: () => void;
    projectId: string;
    projectName: string;
    isSubproject: boolean;
    parentProjectId?: string;
    parentProjectName?: string;
}

interface ProjectOption {
    _id: string;
    name: string;
}

export function DeleteProjectModal({
    isOpen,
    onClose,
    projectId,
    projectName,
    isSubproject,
    parentProjectId,
    parentProjectName,
}: DeleteProjectModalProps) {
    const router = useRouter();
    const [deletionMode, setDeletionMode] = useState<DeletionMode>('permanent');
    const [reason, setReason] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);
    const [projects, setProjects] = useState<ProjectOption[]>([]);
    const [taskReassignmentPlan, setTaskReassignmentPlan] = useState<TaskReassignmentPlan>({
        mode: 'archive_all',
    });
    const [showReassignment, setShowReassignment] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setDeletionMode('permanent');
            setReason('');
            setError(null);
            setSuccess(false);
            setShowReassignment(false);
            setTaskReassignmentPlan({ mode: 'archive_all' });
        }
    }, [isOpen]);

    useEffect(() => {
        if (deletionMode === 'archive' && isOpen) {
            fetchProjects();
        }
    }, [deletionMode, isOpen]);

    const fetchProjects = async () => {
        try {
            const response = await fetch('/api/projects');
            if (response.ok) {
                const data = await response.json();
                const projectList = (data.projects || data || [])
                    .filter((p: any) => p._id !== projectId && !p.archived)
                    .map((p: any) => ({ _id: p._id, name: p.name }));
                setProjects(projectList);
            }
        } catch (e) {
            console.error('Failed to fetch projects:', e);
        }
    };

    const handleSubmit = async () => {
        if (reason.trim().length < 10) {
            setError('Please provide a reason (at least 10 characters)');
            return;
        }

        setLoading(true);
        setError(null);

        try {
            const csrfToken = await getCsrfToken();
            const body: any = {
                projectId,
                deletionMode,
                reason,
            };

            if (deletionMode === 'archive' && taskReassignmentPlan.mode === 'reassign') {
                body.taskReassignmentPlan = taskReassignmentPlan;
            } else if (deletionMode === 'archive') {
                body.taskReassignmentPlan = { mode: 'archive_all' };
            }

            const response = await fetch('/api/deletion-requests', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-Token': csrfToken,
                },
                body: JSON.stringify(body),
            });

            if (!response.ok) {
                const data = await response.json();
                throw new Error(data.error?.message || 'Failed to submit deletion request');
            }

            const result = await response.json();

            if (result.requiresTaskReassignment) {
                setShowReassignment(true);
                setLoading(false);
                return;
            }

            setSuccess(true);
            setTimeout(() => {
                onClose();
                router.refresh();
            }, 2000);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to submit deletion request');
        } finally {
            setLoading(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Request Project Deletion"
            size="lg"
        >
            {success ? (
                <div className="py-4 text-center">
                    <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-green-100 dark:bg-green-900/30">
                        <svg className="h-6 w-6 text-green-600 dark:text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                    </div>
                    <p className="text-lg font-medium text-gray-900 dark:text-white">Request Submitted</p>
                    <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                        An admin will review your deletion request shortly.
                    </p>
                </div>
            ) : (
                <div className="space-y-4">
                    <div className="rounded-md bg-amber-50 p-3 dark:bg-amber-900/20">
                        <p className="text-sm text-amber-800 dark:text-amber-300">
                            You are requesting deletion of <strong>{projectName}</strong>. This will require admin approval before execution.
                        </p>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                            Deletion Mode
                        </label>
                        <div className="space-y-2">
                            <label className="flex items-start gap-2 cursor-pointer">
                                <input
                                    type="radio"
                                    name="deletionMode"
                                    value="permanent"
                                    checked={deletionMode === 'permanent'}
                                    onChange={() => setDeletionMode('permanent')}
                                    className="mt-1"
                                />
                                <div>
                                    <span className="text-sm font-medium text-gray-900 dark:text-white">Permanent Delete</span>
                                    <p className="text-xs text-gray-500 dark:text-gray-400">
                                        Permanently delete the project, all items, and resources.
                                    </p>
                                </div>
                            </label>

                            <label className="flex items-start gap-2 cursor-pointer">
                                <input
                                    type="radio"
                                    name="deletionMode"
                                    value="archive"
                                    checked={deletionMode === 'archive'}
                                    onChange={() => setDeletionMode('archive')}
                                    className="mt-1"
                                />
                                <div>
                                    <span className="text-sm font-medium text-gray-900 dark:text-white">Archive</span>
                                    <p className="text-xs text-gray-500 dark:text-gray-400">
                                        Archive the project. It can be restored later. Active tasks must be reassigned or archived.
                                    </p>
                                </div>
                            </label>

                            {isSubproject && (
                                <label className="flex items-start gap-2 cursor-pointer">
                                    <input
                                        type="radio"
                                        name="deletionMode"
                                        value="move_to_parent"
                                        checked={deletionMode === 'move_to_parent'}
                                        onChange={() => setDeletionMode('move_to_parent')}
                                        className="mt-1"
                                    />
                                    <div>
                                        <span className="text-sm font-medium text-gray-900 dark:text-white">Move to Parent</span>
                                        <p className="text-xs text-gray-500 dark:text-gray-400">
                                            Delete the subproject and move all items to the parent project
                                            {parentProjectName && <strong> ({parentProjectName})</strong>}.
                                        </p>
                                    </div>
                                </label>
                            )}
                        </div>
                    </div>

                    {deletionMode === 'archive' && (
                        <div>
                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                                Task Reassignment
                            </label>
                            <div className="space-y-2">
                                <label className="flex items-start gap-2 cursor-pointer">
                                    <input
                                        type="radio"
                                        name="reassignment"
                                        checked={taskReassignmentPlan.mode === 'archive_all'}
                                        onChange={() => setTaskReassignmentPlan({ mode: 'archive_all' })}
                                        className="mt-1"
                                    />
                                    <span className="text-sm text-gray-900 dark:text-white">Archive all tasks with the project</span>
                                </label>
                                <label className="flex items-start gap-2 cursor-pointer">
                                    <input
                                        type="radio"
                                        name="reassignment"
                                        checked={taskReassignmentPlan.mode === 'reassign'}
                                        onChange={() => setTaskReassignmentPlan({ mode: 'reassign', mappings: [] })}
                                        className="mt-1"
                                    />
                                    <span className="text-sm text-gray-900 dark:text-white">Move all tasks to another project</span>
                                </label>

                                {taskReassignmentPlan.mode === 'reassign' && (
                                    <div className="ml-6 mt-2">
                                        <select
                                            className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-white"
                                            onChange={e => {
                                                const targetProjectId = e.target.value;
                                                setTaskReassignmentPlan(prev => ({
                                                    ...prev,
                                                    mode: 'reassign',
                                                    mappings: targetProjectId ? [{ itemId: '__all__', targetProjectId }] : [],
                                                }));
                                            }}
                                            defaultValue=""
                                        >
                                            <option value="" disabled>Select target project</option>
                                            {projects.map(p => (
                                                <option key={p._id} value={p._id}>{p.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                            Reason for deletion (min 10 characters)
                        </label>
                        <textarea
                            value={reason}
                            onChange={e => setReason(e.target.value)}
                            rows={3}
                            className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-800 dark:text-white dark:placeholder:text-gray-500"
                            placeholder="Explain why this project should be deleted..."
                        />
                    </div>

                    {error && (
                        <div className="rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/20 dark:text-red-400">
                            {error}
                        </div>
                    )}

                    <div className="flex justify-end gap-3 pt-2">
                        <Button variant="secondary" onClick={onClose} disabled={loading}>
                            Cancel
                        </Button>
                        <Button
                            variant="danger"
                            onClick={handleSubmit}
                            isLoading={loading}
                            disabled={reason.trim().length < 10}
                        >
                            Submit Deletion Request
                        </Button>
                    </div>
                </div>
            )}
        </Modal>
    );
}
