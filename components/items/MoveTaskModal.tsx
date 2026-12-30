'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowRightLeft, FolderOpen } from 'lucide-react';
import type { Item } from '@/lib/types/item.types';
import type { Project } from '@/lib/types/project.types';
import { useToast } from '@/components/providers/ToastProvider';
import { fetchWithCsrf } from '@/lib/utils/client-fetch';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { ProjectTreeView } from '@/components/projects/ProjectTreeView';

interface MoveTaskModalProps {
    isOpen: boolean;
    task: Item;
    onClose: () => void;
    onSuccess?: (updatedItem: Item, projectName: string) => void;
}

interface ProjectsResponse {
    data?: Project[];
    projects?: Project[];
    pagination?: {
        totalPages?: number;
    };
}

async function fetchAllProjects(): Promise<Project[]> {
    const pageSize = 100;
    const projects: Project[] = [];
    let page = 1;
    let totalPages = 1;

    while (page <= totalPages) {
        const params = new URLSearchParams({ page: String(page), limit: String(pageSize) });
        const response = await fetch(`/api/projects?${params.toString()}`, { credentials: 'same-origin' });
        if (!response.ok) {
            throw new Error('Failed to load projects');
        }

        const data = (await response.json()) as ProjectsResponse;
        const batch = data.data ?? data.projects ?? [];
        projects.push(...batch);
        totalPages = data.pagination?.totalPages ?? (batch.length < pageSize ? page : page + 1);
        page += 1;
    }

    return projects;
}

function getRootProjectId(projectId: string, projectMap: Map<string, Project>): string {
    let current = projectMap.get(projectId);
    let rootId = current?._id ?? projectId;
    let safety = 0;

    while (current?.parentProjectId && safety < 10) {
        rootId = current.parentProjectId;
        current = projectMap.get(current.parentProjectId);
        safety += 1;
    }

    return rootId;
}

export function MoveTaskModal({ isOpen, task, onClose, onSuccess }: MoveTaskModalProps) {
    const router = useRouter();
    const toast = useToast();
    const [projects, setProjects] = useState<Project[]>([]);
    const [selectedProjectId, setSelectedProjectId] = useState('');
    const [loadingProjects, setLoadingProjects] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [confirmCrossHierarchy, setConfirmCrossHierarchy] = useState(false);

    const projectMap = useMemo(
        () => new Map(projects.map(project => [project._id, project])),
        [projects]
    );

    const currentProject = task.projectId ? projectMap.get(task.projectId) : undefined;
    const selectedProject = selectedProjectId ? projectMap.get(selectedProjectId) : undefined;

    useEffect(() => {
        if (!isOpen) {
            return;
        }

        let cancelled = false;
        setLoadingProjects(true);
        setConfirmCrossHierarchy(false);

        void (async () => {
            try {
                const allProjects = await fetchAllProjects();
                if (cancelled) return;
                setProjects(allProjects);
                setSelectedProjectId(allProjects.some(project => project._id === task.projectId)
                    ? task.projectId
                    : (allProjects[0]?._id ?? '')
                );
            } catch (error) {
                if (!cancelled) {
                    console.error('MoveTaskModal: failed to load projects', error);
                    toast('Failed to load projects', 'error');
                }
            } finally {
                if (!cancelled) {
                    setLoadingProjects(false);
                }
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [isOpen, task.projectId, toast]);

    const currentRootId = currentProject ? getRootProjectId(currentProject._id, projectMap) : task.projectId;
    const selectedRootId = selectedProject ? getRootProjectId(selectedProject._id, projectMap) : selectedProjectId;
    const isDifferentHierarchy = Boolean(selectedProjectId)
        && Boolean(currentRootId)
        && Boolean(selectedRootId)
        && currentRootId !== selectedRootId;
    const canMove = Boolean(selectedProjectId)
        && selectedProjectId !== task.projectId
        && !submitting
        && !loadingProjects
        && (!isDifferentHierarchy || confirmCrossHierarchy);

    const handleMove = async () => {
        if (!selectedProjectId || selectedProjectId === task.projectId) {
            return;
        }

        setSubmitting(true);
        try {
            const response = await fetchWithCsrf(`/api/items/${task._id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ projectId: selectedProjectId }),
            });

            if (!response.ok) {
                const error = (await response.json().catch(() => ({}))) as { error?: { message?: string } };
                throw new Error(error.error?.message || 'Failed to move task');
            }

            const data = (await response.json()) as { item?: Item };
            const updatedItem = data.item ?? task;
            const projectName = selectedProject?.name ?? 'Unknown project';

            toast('Item moved', 'success');
            onSuccess?.(updatedItem, projectName);
            window.dispatchEvent(new CustomEvent('items:refresh'));
            window.dispatchEvent(new CustomEvent('activity:refresh'));
            router.refresh();
            onClose();
        } catch (error) {
            console.error('MoveTaskModal: move failed', error);
            toast(error instanceof Error ? error.message : 'Failed to move task', 'error');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Move Item"
            size="xl"
            footer={(
                <>
                    <Button variant="secondary" onClick={onClose} disabled={submitting}>
                        Cancel
                    </Button>
                    <Button
                        variant="primary"
                        onClick={() => void handleMove()}
                        isLoading={submitting}
                        disabled={!canMove}
                    >
                        Move item
                    </Button>
                </>
            )}
        >
            <div className="space-y-4">
                <div className="rounded-lg border border-gray-200 bg-gray-50 p-4 dark:border-gray-800 dark:bg-gray-950/40">
                    <div className="flex items-start gap-3">
                        <div className="mt-0.5 rounded-full bg-blue-100 p-2 text-blue-600 dark:bg-blue-950 dark:text-blue-300">
                            <ArrowRightLeft className="h-4 w-4" aria-hidden />
                        </div>
                        <div className="min-w-0">
                            <p className="text-sm font-semibold text-gray-900 dark:text-white">{task.title}</p>
                            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                                Current project: {currentProject?.name ?? 'Unknown project'}
                            </p>
                            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                                Current status stays the same after the move.
                            </p>
                        </div>
                    </div>
                </div>

                {loadingProjects ? (
                    <div className="flex items-center justify-center rounded-lg border border-dashed border-gray-300 py-10 text-sm text-gray-500 dark:border-gray-700 dark:text-gray-400">
                        Loading projects...
                    </div>
                ) : projects.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-gray-300 px-4 py-8 text-center text-sm text-gray-500 dark:border-gray-700 dark:text-gray-400">
                        No projects available.
                    </div>
                ) : (
                    <div className="space-y-3">
                        <div className="flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-200">
                            <FolderOpen className="h-4 w-4" aria-hidden />
                            Choose destination project
                        </div>
                        <div className="max-h-[55vh] overflow-y-auto rounded-lg border border-gray-200 bg-white p-3 dark:border-gray-800 dark:bg-gray-950/30">
                            <ProjectTreeView
                                projects={projects}
                                selectedProjectId={selectedProjectId}
                                currentProjectId={task.projectId}
                                onSelect={projectId => {
                                    setSelectedProjectId(projectId);
                                    setConfirmCrossHierarchy(false);
                                }}
                            />
                        </div>
                    </div>
                )}

                {selectedProject && selectedProjectId !== task.projectId && (
                    <div className="rounded-lg border border-gray-200 bg-white p-4 text-sm text-gray-700 dark:border-gray-800 dark:bg-gray-950/30 dark:text-gray-300">
                        <div className="flex items-center justify-between gap-3">
                            <div>
                                <p className="font-medium text-gray-900 dark:text-white">Selected destination</p>
                                <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{selectedProject.name}</p>
                            </div>
                            <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                                {isDifferentHierarchy ? 'Different hierarchy' : 'Same hierarchy'}
                            </span>
                        </div>
                    </div>
                )}

                {isDifferentHierarchy && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-100">
                        <div className="flex items-start gap-3">
                            <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden />
                            <div className="space-y-2">
                                <p className="font-medium">This move crosses project hierarchies.</p>
                                <p className="text-xs text-amber-800 dark:text-amber-200">
                                    The task will keep its current status, but it will appear under a different root project.
                                </p>
                                <label className="flex items-start gap-2 text-xs font-medium text-amber-900 dark:text-amber-100">
                                    <input
                                        type="checkbox"
                                        checked={confirmCrossHierarchy}
                                        onChange={e => setConfirmCrossHierarchy(e.target.checked)}
                                        className="mt-0.5 h-4 w-4 rounded border-amber-300 text-amber-600 focus:ring-amber-500"
                                    />
                                    <span>I understand and want to continue.</span>
                                </label>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </Modal>
    );
}
