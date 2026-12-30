'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import type { Roadmap, RoadmapTask, RoadmapStatus } from '@/lib/types/roadmap.types';
import type { RoadmapProgressStats } from '@/lib/types/roadmap.types';
import type { Item } from '@/lib/types/item.types';
import { PhaseAccordion } from '@/components/roadmaps/PhaseAccordion';
import { ConvertTaskModal } from '@/components/roadmaps/ConvertTaskModal';
import { RegenerateRoadmapModal } from '@/components/roadmaps/RegenerateRoadmapModal';
import { EditTaskModal } from '@/components/roadmaps/EditTaskModal';
import { CollaborationNotifications } from '@/components/roadmaps/CollaborationNotifications';
import { getCsrfToken } from '@/lib/utils/client-fetch';

interface Project {
    _id: string;
    name: string;
}

interface RoadmapDetailClientProps {
    roadmap: Roadmap;
    progressStats: RoadmapProgressStats;
    linkedItems: Item[];
    projects: Project[];
    currentUserId: string;
}

const STATUS_LABELS: Record<RoadmapStatus, string> = {
    draft: 'Draft',
    active: 'Active',
    completed: 'Completed',
    archived: 'Archived',
};

export function RoadmapDetailClient({
    roadmap: initialRoadmap,
    progressStats: initialStats,
    linkedItems: initialLinkedItems,
    projects,
    currentUserId,
}: RoadmapDetailClientProps) {
    const router = useRouter();
    const [roadmap, setRoadmap] = useState(initialRoadmap);
    const [progressStats, setProgressStats] = useState(initialStats);
    const [linkedItems] = useState(initialLinkedItems);
    const [convertingTask, setConvertingTask] = useState<{
        task: RoadmapTask;
        phaseId: string;
        milestoneId: string;
    } | null>(null);
    const [showRegenerate, setShowRegenerate] = useState(false);
    const [syncNotification, setSyncNotification] = useState<string | null>(null);
    const [orphanedTaskIds, setOrphanedTaskIds] = useState<string[]>(
        roadmap.tags.filter(t => t.startsWith('orphan:')).map(t => t.replace('orphan:', ''))
    );
    const [deletingRoadmap, setDeletingRoadmap] = useState(false);
    const [changingStatus, setChangingStatus] = useState(false);
    const [editingTask, setEditingTask] = useState<{
        task: RoadmapTask;
        phaseId: string;
        milestoneId: string;
    } | null>(null);
    const [togglingTaskIds, setTogglingTaskIds] = useState<Set<string>>(new Set());

    const isCreator = roadmap.createdByUserId === currentUserId;
    const hasLinkedTasks = roadmap.phases
        .flatMap(p => p.milestones)
        .flatMap(m => m.tasks)
        .some(t => t.linkedTaskIds.length > 0);

    const handleSyncChange = useCallback(() => {
        setSyncNotification('Roadmap was updated by a collaborator. Refresh to see changes.');
    }, []);

    async function refreshRoadmap() {
        const res = await fetch(`/api/roadmaps/${roadmap._id}`);
        if (res.ok) {
            const data = await res.json();
            setRoadmap(data.roadmap);
            setProgressStats(data.progressStats);
            setSyncNotification(null);
        }
    }

    function handleConvertTask(phaseId: string, milestoneId: string, task: RoadmapTask) {
        setConvertingTask({ task, phaseId, milestoneId });
    }

    function handleConverted(linkedTaskId: string) {
        // Optimistically update roadmap task's linkedTaskIds in local state
        setRoadmap(prev => ({
            ...prev,
            phases: prev.phases.map(phase => ({
                ...phase,
                milestones: phase.milestones.map(m => ({
                    ...m,
                    tasks: m.tasks.map(t =>
                        t.id === convertingTask?.task.id
                            ? { ...t, linkedTaskIds: [...t.linkedTaskIds, linkedTaskId] }
                            : t
                    ),
                })),
            })),
        }));
        setConvertingTask(null);
    }

    function handleRegenerated(newOrphanedIds: string[]) {
        setOrphanedTaskIds(newOrphanedIds);
        setShowRegenerate(false);
        void refreshRoadmap();
    }

    async function handleDelete() {
        if (!confirm('Delete this roadmap? This will clear roadmap references on any linked work items.')) return;
        setDeletingRoadmap(true);
        try {
            const csrfToken = await getCsrfToken();
            const res = await fetch(`/api/roadmaps/${roadmap._id}`, {
                method: 'DELETE',
                headers: { 'X-CSRF-Token': csrfToken },
            });
            if (res.ok) {
                router.push('/roadmaps');
            } else {
                const data = await res.json().catch(() => ({}));
                alert(data.error ?? 'Delete failed');
            }
        } catch {
            alert('Delete failed');
        } finally {
            setDeletingRoadmap(false);
        }
    }

    async function handleStatusChange(status: RoadmapStatus) {
        if (status === roadmap.status) return;
        const prevStatus = roadmap.status;
        setChangingStatus(true);
        setRoadmap(prev => ({ ...prev, status }));
        try {
            const csrfToken = await getCsrfToken();
            const res = await fetch(`/api/roadmaps/${roadmap._id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
                body: JSON.stringify({ status }),
            });
            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.error?.message ?? data.error ?? 'Status update failed');
            }
            const { roadmap: updated } = await res.json();
            setRoadmap(updated);
        } catch (err) {
            setRoadmap(prev => ({ ...prev, status: prevStatus }));
            alert(err instanceof Error ? err.message : 'Status update failed');
        } finally {
            setChangingStatus(false);
        }
    }

    function handleEditTask(phaseId: string, milestoneId: string, task: RoadmapTask) {
        setEditingTask({ task, phaseId, milestoneId });
    }

    function handleTaskSaved(updated: RoadmapTask) {
        setRoadmap(prev => ({
            ...prev,
            phases: prev.phases.map(phase => ({
                ...phase,
                milestones: phase.milestones.map(m => ({
                    ...m,
                    tasks: m.tasks.map(t => (t.id === updated.id ? updated : t)),
                })),
            })),
        }));
        setEditingTask(null);
    }

    async function handleToggleComplete(_phaseId: string, _milestoneId: string, task: RoadmapTask) {
        const newCompleted = task.completed !== true;
        const taskId = task.id;
        setTogglingTaskIds(prev => new Set(prev).add(taskId));
        // Optimistic update so the checkmark reacts instantly.
        setRoadmap(prev => ({
            ...prev,
            phases: prev.phases.map(phase => ({
                ...phase,
                milestones: phase.milestones.map(m => ({
                    ...m,
                    tasks: m.tasks.map(t =>
                        t.id === taskId ? { ...t, completed: newCompleted } : t
                    ),
                })),
            })),
        }));
        try {
            const csrfToken = await getCsrfToken();
            const res = await fetch(`/api/roadmaps/${roadmap._id}/tasks/${taskId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
                body: JSON.stringify({ completed: newCompleted }),
            });
            if (!res.ok) throw new Error('Failed to update task');
            const { roadmap: updatedRoadmap, progressStats: newStats } = await res.json();
            setRoadmap(updatedRoadmap);
            setProgressStats(newStats);
        } catch {
            // Revert on failure.
            setRoadmap(prev => ({
                ...prev,
                phases: prev.phases.map(phase => ({
                    ...phase,
                    milestones: phase.milestones.map(m => ({
                        ...m,
                        tasks: m.tasks.map(t =>
                            t.id === taskId ? { ...t, completed: !newCompleted } : t
                        ),
                    })),
                })),
            }));
            alert('Failed to update task status');
        } finally {
            setTogglingTaskIds(prev => {
                const next = new Set(prev);
                next.delete(taskId);
                return next;
            });
        }
    }

    const cleanTags = roadmap.tags.filter(t => !t.startsWith('orphan:'));

    return (
        <>
            <CollaborationNotifications
                roadmapId={roadmap._id}
                lastKnownUpdatedAt={new Date(roadmap.updatedAt).toISOString()}
                onChangeDetected={handleSyncChange}
            />

            {syncNotification && (
                <div
                    className="mb-4 flex items-center gap-3 rounded-xl px-4 py-3"
                    style={{
                        background: 'var(--g-accent-dim)',
                        border: '1px solid rgba(62,140,130,0.35)',
                    }}
                >
                    <span className="flex-1 text-sm" style={{ color: 'var(--g-accent)' }}>
                        {syncNotification}
                    </span>
                    <button
                        type="button"
                        onClick={refreshRoadmap}
                        className="rounded-lg px-3 py-1.5 text-xs font-medium"
                        style={{ background: 'var(--g-accent)', color: 'var(--g-on-primary)' }}
                    >
                        Refresh
                    </button>
                </div>
            )}

            {orphanedTaskIds.length > 0 && (
                <div
                    className="mb-4 flex items-start gap-3 rounded-xl px-4 py-3"
                    style={{
                        background: 'rgba(226,87,76,0.08)',
                        border: '1px solid rgba(226,87,76,0.3)',
                    }}
                >
                    <span
                        className="material-symbols-outlined text-[20px]"
                        style={{ color: 'var(--g-error)' }}
                    >
                        warning
                    </span>
                    <div className="text-sm" style={{ color: 'var(--g-error)' }}>
                        <p className="font-medium">
                            {orphanedTaskIds.length} task{orphanedTaskIds.length > 1 ? 's' : ''} with
                            linked work items may need re-mapping after regeneration.
                        </p>
                        <p className="mt-0.5 text-xs opacity-80">
                            Their work items still exist but are no longer linked to tasks in the
                            updated roadmap.
                        </p>
                    </div>
                </div>
            )}

            <div
                className="relative mb-6 overflow-hidden rounded-2xl p-5 md:p-6"
                style={{
                    background: 'var(--oil-lowest)',
                    border: '1px solid var(--gb-1)',
                    boxShadow: 'var(--g-shadow-1)',
                }}
            >
                <div
                    className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full blur-3xl"
                    style={{ background: 'rgba(62,140,130,0.1)' }}
                />

                <div className="relative mb-4 flex flex-wrap items-start gap-3">
                    <div className="min-w-0 flex-1">
                        <div className="mb-2 flex flex-wrap items-center gap-2">
                            <span
                                className="inline-block h-1.5 w-1.5 rounded-full animate-pulse"
                                style={{ background: 'var(--g-accent)' }}
                            />
                            <span
                                className="text-[11px] font-semibold uppercase tracking-[0.08em]"
                                style={{
                                    color: 'var(--g-outline)',
                                    fontFamily: 'var(--font-jetbrains), monospace',
                                }}
                            >
                                Implementation Track
                            </span>
                        </div>
                        <h1
                            className="text-2xl font-semibold tracking-tight md:text-[28px]"
                            style={{ color: 'var(--g-on-surface)', letterSpacing: '-0.02em' }}
                        >
                            {roadmap.title}
                        </h1>
                    </div>
                    <select
                        value={roadmap.status}
                        onChange={e => handleStatusChange(e.target.value as RoadmapStatus)}
                        disabled={changingStatus}
                        title="Change roadmap status"
                        className="cursor-pointer appearance-none rounded-full px-3 py-1 text-xs font-medium outline-none disabled:opacity-50"
                        style={{
                            background: 'var(--oil-high)',
                            color: 'var(--g-on-surface)',
                            border: '1px solid var(--gb-1)',
                        }}
                    >
                        {(Object.keys(STATUS_LABELS) as RoadmapStatus[]).map(s => (
                            <option key={s} value={s}>
                                {STATUS_LABELS[s]}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="relative mb-4">
                    <div className="mb-1.5 flex items-center justify-between text-sm">
                        <span style={{ color: 'var(--g-on-surface-variant)' }}>Overall Progress</span>
                        <span
                            className="font-semibold"
                            style={{
                                color: 'var(--g-on-surface)',
                                fontFamily: 'var(--font-jetbrains), monospace',
                            }}
                        >
                            {progressStats.overall}%
                        </span>
                    </div>
                    <div
                        className="relative h-10 overflow-hidden rounded-xl p-1"
                        style={{ background: 'var(--oil-low)' }}
                    >
                        <div
                            className="pointer-events-none absolute inset-0 grid grid-cols-4 opacity-20"
                        >
                            {[0, 1, 2, 3].map(i => (
                                <div
                                    key={i}
                                    className="h-full border-r"
                                    style={{ borderColor: 'var(--gb-2)' }}
                                />
                            ))}
                        </div>
                        <div
                            className="relative h-full rounded-lg transition-all duration-700"
                            style={{
                                width: `${Math.max(progressStats.overall, progressStats.overall > 0 ? 4 : 0)}%`,
                                background:
                                    progressStats.overall >= 90
                                        ? 'linear-gradient(90deg, var(--oil-bright), var(--g-accent))'
                                        : 'linear-gradient(90deg, var(--oil-highest), var(--oil-bright))',
                            }}
                        />
                    </div>
                    <div
                        className="mt-2 flex flex-wrap gap-4 text-xs"
                        style={{
                            color: 'var(--g-outline)',
                            fontFamily: 'var(--font-jetbrains), monospace',
                        }}
                    >
                        <span>{progressStats.taskStats.total} tasks</span>
                        <span>{progressStats.taskStats.linked} linked</span>
                        <span>{progressStats.taskStats.completed} completed</span>
                    </div>
                </div>

                {roadmap.description && (
                    <p
                        className="relative mb-4 text-sm leading-relaxed"
                        style={{ color: 'var(--g-on-surface-variant)' }}
                    >
                        {roadmap.description}
                    </p>
                )}

                {cleanTags.length > 0 && (
                    <div className="relative mb-4 flex flex-wrap gap-1.5">
                        {cleanTags.map(tag => (
                            <span
                                key={tag}
                                className="rounded-full px-2 py-0.5 text-xs"
                                style={{
                                    background: 'var(--oil-high)',
                                    color: 'var(--g-on-surface-variant)',
                                }}
                            >
                                {tag}
                            </span>
                        ))}
                    </div>
                )}

                <div className="relative flex flex-wrap gap-2">
                    {roadmap.status === 'draft' && (
                        <button
                            type="button"
                            onClick={() => handleStatusChange('active')}
                            disabled={changingStatus}
                            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"
                            style={{ background: 'var(--g-done)', color: 'var(--oil-base)' }}
                        >
                            <span className="material-symbols-outlined text-[16px]">publish</span>
                            {changingStatus ? 'Publishing…' : 'Publish'}
                        </button>
                    )}
                    {roadmap.status !== 'draft' && (
                        <a
                            href={`/roadmaps/${roadmap._id}/print`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium"
                            style={{
                                background: 'var(--oil-high)',
                                border: '1px solid var(--gb-1)',
                                color: 'var(--g-on-surface)',
                            }}
                        >
                            <span className="material-symbols-outlined text-[16px]">picture_as_pdf</span>
                            Export PDF
                        </a>
                    )}
                    <button
                        type="button"
                        onClick={() => setShowRegenerate(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium"
                        style={{
                            background: 'var(--g-accent-dim)',
                            color: 'var(--g-accent)',
                            border: '1px solid rgba(62,140,130,0.3)',
                        }}
                    >
                        <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
                        Regenerate
                    </button>
                    {isCreator && (
                        <button
                            type="button"
                            onClick={handleDelete}
                            disabled={deletingRoadmap}
                            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50"
                            style={{
                                border: '1px solid rgba(226,87,76,0.3)',
                                color: 'var(--g-error)',
                            }}
                        >
                            {deletingRoadmap ? 'Deleting…' : 'Delete'}
                        </button>
                    )}
                </div>
            </div>

            {/* Phases */}
            <PhaseAccordion
                phases={roadmap.phases}
                linkedItems={linkedItems}
                progressStats={progressStats}
                onConvertTask={handleConvertTask}
                onEditTask={handleEditTask}
                onToggleCompleteTask={handleToggleComplete}
                togglingTaskIds={togglingTaskIds}
            />

            {/* Convert task modal */}
            {convertingTask && (
                <ConvertTaskModal
                    roadmapId={roadmap._id}
                    phaseId={convertingTask.phaseId}
                    milestoneId={convertingTask.milestoneId}
                    task={convertingTask.task}
                    projects={projects}
                    onClose={() => setConvertingTask(null)}
                    onConverted={handleConverted}
                />
            )}

            {/* Edit task modal */}
            {editingTask && (
                <EditTaskModal
                    roadmapId={roadmap._id}
                    task={editingTask.task}
                    onClose={() => setEditingTask(null)}
                    onSaved={handleTaskSaved}
                />
            )}

            {/* Regenerate modal */}
            {showRegenerate && (
                <RegenerateRoadmapModal
                    roadmapId={roadmap._id}
                    roadmapTitle={roadmap.title}
                    hasLinkedTasks={hasLinkedTasks}
                    onClose={() => setShowRegenerate(false)}
                    onRegenerated={handleRegenerated}
                />
            )}
        </>
    );
}
