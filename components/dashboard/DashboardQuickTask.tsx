'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { useToast } from '@/components/providers/ToastProvider';
import { fetchWithCsrf } from '@/lib/utils/client-fetch';
import { notifyGamificationChanged } from '@/lib/utils/gamification-client';
import { User } from '@/lib/types/user.types';

export interface DashboardQuickTaskProject {
    _id: string;
    name: string;
    parentProjectId?: string;
}

interface DashboardQuickTaskProps {
    userId: string;
    projects: Record<string, string>;
    projectList: DashboardQuickTaskProject[];
    onCreated: () => void;
}

export function DashboardQuickTask({ userId, projects, projectList, onCreated }: DashboardQuickTaskProps) {
    const toast = useToast();
    const [title, setTitle] = useState('');
    const [projectId, setProjectId] = useState('');
    const [selectedParentId, setSelectedParentId] = useState('');
    const [selectedSubprojectId, setSelectedSubprojectId] = useState('');
    const [assigneeId, setAssigneeId] = useState(userId);
    const [dueDate, setDueDate] = useState('');
    const [users, setUsers] = useState<User[]>([]);
    const [submitting, setSubmitting] = useState(false);

    const projectMap = useMemo(
        () => new Map(projectList.map((project) => [project._id, project])),
        [projectList]
    );

    const parentProjects = useMemo(
        () => projectList
            .filter((project) => !project.parentProjectId || !projectMap.has(project.parentProjectId))
            .sort((a, b) => a.name.localeCompare(b.name)),
        [projectList, projectMap]
    );

    const availableSubprojects = useMemo(
        () => selectedParentId
            ? projectList
                .filter((project) => project.parentProjectId === selectedParentId)
                .sort((a, b) => a.name.localeCompare(b.name))
            : [],
        [projectList, selectedParentId]
    );

    const selectedParentProject = selectedParentId ? projectMap.get(selectedParentId) : undefined;
    const selectedAssignedProject = projectId ? projectMap.get(projectId) : undefined;
    const hasSubprojects = availableSubprojects.length > 0;

    const sortedProjects = useMemo(
        () => Object.entries(projects).sort((a, b) => a[1].localeCompare(b[1])),
        [projects]
    );

    useEffect(() => {
        if (projectId && projectMap.has(projectId)) return;

        const firstParent = parentProjects[0];
        if (!firstParent) {
            setProjectId('');
            setSelectedParentId('');
            setSelectedSubprojectId('');
            return;
        }

        setProjectId(firstParent._id);
        setSelectedParentId(firstParent._id);
        setSelectedSubprojectId('');
    }, [parentProjects, projectId, projectMap]);

    useEffect(() => {
        const fetchUsers = async () => {
            try {
                const res = await fetch('/api/users');
                if (res.ok) {
                    const data = await res.json();
                    setUsers(data.users || []);
                }
            } catch (error) {
                console.error('Error fetching users:', error);
            }
        };
        void fetchUsers();
    }, []);

    const handleParentProjectChange = (parentId: string) => {
        setSelectedParentId(parentId);
        setSelectedSubprojectId('');
        setProjectId(parentId);
    };

    const handleSubprojectChange = (subprojectId: string) => {
        setSelectedSubprojectId(subprojectId);
        setProjectId(subprojectId || selectedParentId);
    };

    const handleSubmit = useCallback(
        async (e: FormEvent) => {
            e.preventDefault();
            const t = title.trim();
            if (!t) {
                toast('Enter a task title', 'error');
                return;
            }
            const pid = projectId && projects[projectId] ? projectId : parentProjects[0]?._id;
            if (!pid) {
                toast('Create a project first', 'error');
                return;
            }

            setSubmitting(true);
            try {
                const body: Record<string, unknown> = {
                    title: t,
                    description: '—',
                    type: 'task',
                    status: 'todo',
                    priority: 'medium',
                    projectId: pid,
                    assigneeId: assigneeId || undefined,
                    tags: [],
                };
                if (dueDate) {
                    const d = new Date(`${dueDate}T12:00:00`);
                    if (!Number.isNaN(d.getTime())) {
                        body.dueDate = d.toISOString();
                    }
                }

                const res = await fetchWithCsrf('/api/items', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body),
                });

                if (!res.ok) {
                    const err = (await res.json().catch(() => ({}))) as {
                        error?: { message?: string };
                    };
                    throw new Error(err.error?.message || 'Could not create task');
                }

                toast('Task created', 'success');
                notifyGamificationChanged();
                setTitle('');
                setDueDate('');
                window.dispatchEvent(new CustomEvent('activity:refresh'));
                window.dispatchEvent(new CustomEvent('notifications:refresh'));
                onCreated();
            } catch (err) {
                toast(err instanceof Error ? err.message : 'Could not create task', 'error');
            } finally {
                setSubmitting(false);
            }
        },
        [title, projectId, projects, dueDate, assigneeId, parentProjects, toast, onCreated]
    );

    if (sortedProjects.length === 0 || projectList.length === 0) {
        return (
            <div className="text-sm" style={{ color: 'var(--g-on-surface-variant)' }}>
                Add a{' '}
                <Link href="/projects" className="font-semibold underline" style={{ color: 'var(--g-accent)' }}>
                    project
                </Link>{' '}
                first — then you can create tasks here.
            </div>
        );
    }

    return (
        <form onSubmit={handleSubmit}>
            {/* First Row: Title, Parent Project, Subproject */}
            <div className="grid grid-cols-1 sm:grid-cols-[1.6fr_1fr_1fr] gap-2 mb-2">
                <div className="flex flex-col gap-1">
                    <label className="text-[10.5px]" style={{ color: 'var(--g-outline)' }}>What needs to be done?</label>
                    <input
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Task title"
                        autoComplete="off"
                        className="px-2.5 py-[7px] rounded-[7px] text-[12.5px] w-full"
                        style={{ background: 'var(--oil-lowest)', border: '1px solid var(--gb-1)', color: 'var(--g-on-surface)' }}
                    />
                </div>
                <div className="flex flex-col gap-1">
                    <label className="text-[10.5px]" style={{ color: 'var(--g-outline)' }}>Parent project</label>
                    <select
                        value={selectedParentId}
                        onChange={(e) => handleParentProjectChange(e.target.value)}
                        className="px-2.5 py-[7px] rounded-[7px] text-[12.5px] w-full"
                        style={{ background: 'var(--oil-lowest)', border: '1px solid var(--gb-1)', color: 'var(--g-on-surface)' }}
                    >
                        {parentProjects.map((project) => (
                            <option key={project._id} value={project._id}>
                                {project.name}
                            </option>
                        ))}
                    </select>
                </div>
                {hasSubprojects && selectedParentProject ? (
                    <div className="flex flex-col gap-1">
                        <label className="text-[10.5px]" style={{ color: 'var(--g-outline)' }}>Subproject</label>
                        <select
                            value={selectedSubprojectId}
                            onChange={(e) => handleSubprojectChange(e.target.value)}
                            className="px-2.5 py-[7px] rounded-[7px] text-[12.5px] w-full"
                            style={{ background: 'var(--oil-lowest)', border: '1px solid var(--gb-1)', color: 'var(--g-on-surface)' }}
                        >
                            <option value="">Assign to {selectedParentProject.name}</option>
                            {availableSubprojects.map((subproject) => (
                                <option key={subproject._id} value={subproject._id}>
                                    {subproject.name}
                                </option>
                            ))}
                        </select>
                    </div>
                ) : (
                    <div className="flex flex-col gap-1">
                        <label className="text-[10.5px]" style={{ color: 'var(--g-outline)' }}>Subproject</label>
                        <input
                            type="text"
                            value={selectedParentProject ? `Assign to ${selectedParentProject.name}` : ''}
                            readOnly
                            className="px-2.5 py-[7px] rounded-[7px] text-[12.5px] w-full"
                            style={{ background: 'var(--oil-lowest)', border: '1px solid var(--gb-1)', color: 'var(--g-on-surface-variant)' }}
                        />
                    </div>
                )}
            </div>

            {/* Second Row: Assign to, Due date, Add task button */}
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 items-end">
                <div className="flex flex-col gap-1">
                    <label className="text-[10.5px]" style={{ color: 'var(--g-outline)' }}>Assign to</label>
                    <select
                        value={assigneeId}
                        onChange={(e) => setAssigneeId(e.target.value)}
                        className="px-2.5 py-[7px] rounded-[7px] text-[12.5px] w-full"
                        style={{ background: 'var(--oil-lowest)', border: '1px solid var(--gb-1)', color: 'var(--g-on-surface)' }}
                    >
                        <option value="">Unassigned</option>
                        {users.map((user) => (
                            <option key={user._id} value={user._id}>
                                {user._id === userId ? 'Me' : user.name}
                            </option>
                        ))}
                    </select>
                </div>
                <div className="flex flex-col gap-1">
                    <label className="text-[10.5px]" style={{ color: 'var(--g-outline)' }}>Due date</label>
                    <input
                        type="date"
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                        placeholder="mm/dd/yyyy"
                        className="px-2.5 py-[7px] rounded-[7px] text-[12.5px] w-full"
                        style={{ background: 'var(--oil-lowest)', border: '1px solid var(--gb-1)', color: 'var(--g-on-surface)' }}
                    />
                </div>
                <button
                    type="submit"
                    disabled={submitting}
                    className="h-[34px] px-3.5 py-2 rounded-lg text-[13px] font-semibold disabled:opacity-50 flex items-center justify-center gap-1.5"
                    style={{ background: 'var(--g-accent)', color: 'var(--g-on-primary)' }}
                >
                    {submitting ? (
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                    ) : (
                        'Add task'
                    )}
                </button>
            </div>

            {/* Hint text */}
            <p className="mt-1.5 text-[11px]" style={{ color: 'var(--g-outline)' }}>
                To do · Assigned to {selectedAssignedProject?.name ?? 'the selected project'} · open the task afterwards to add tags or priority.
            </p>
        </form>
    );
}
