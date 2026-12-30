'use client';

import { useState, useEffect, useMemo } from 'react';
import { useToast } from '@/components/providers/ToastProvider';
import { fetchWithCsrf } from '@/lib/utils/client-fetch';
import { notifyGamificationChanged } from '@/lib/utils/gamification-client';
import { User } from '@/lib/types/user.types';

export interface TaskCreationProject {
    _id: string;
    name: string;
    parentProjectId?: string;
}

interface TaskCreationModalProps {
    isOpen: boolean;
    onClose: () => void;
    userId: string;
    projects: TaskCreationProject[];
    onCreated?: () => void;
}

export function TaskCreationModal({ isOpen, onClose, userId, projects, onCreated }: TaskCreationModalProps) {
    const toast = useToast();
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [projectId, setProjectId] = useState('');
    const [selectedParentId, setSelectedParentId] = useState('');
    const [selectedSubprojectId, setSelectedSubprojectId] = useState('');
    const [assigneeId, setAssigneeId] = useState(userId);
    const [priority, setPriority] = useState<'low' | 'medium' | 'high' | 'critical'>('medium');
    const [dueDate, setDueDate] = useState('');
    const [users, setUsers] = useState<User[]>([]);
    const [submitting, setSubmitting] = useState(false);

    const projectMap = useMemo(
        () => new Map(projects.map((project) => [project._id, project])),
        [projects]
    );

    const parentProjects = useMemo(
        () => projects
            .filter((project) => !project.parentProjectId || !projectMap.has(project.parentProjectId))
            .sort((a, b) => a.name.localeCompare(b.name)),
        [projects, projectMap]
    );

    const availableSubprojects = useMemo(
        () => selectedParentId
            ? projects
                .filter((project) => project.parentProjectId === selectedParentId)
                .sort((a, b) => a.name.localeCompare(b.name))
            : [],
        [projects, selectedParentId]
    );

    const hasSubprojects = availableSubprojects.length > 0;

    useEffect(() => {
        if (!isOpen) return;
        
        // Initialize with first project
        const firstParent = parentProjects[0];
        if (firstParent) {
            setProjectId(firstParent._id);
            setSelectedParentId(firstParent._id);
            setSelectedSubprojectId('');
        }

        // Fetch users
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
    }, [isOpen, parentProjects]);

    const handleParentProjectChange = (parentId: string) => {
        setSelectedParentId(parentId);
        setSelectedSubprojectId('');
        setProjectId(parentId);
    };

    const handleSubprojectChange = (subprojectId: string) => {
        setSelectedSubprojectId(subprojectId);
        setProjectId(subprojectId || selectedParentId);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const t = title.trim();
        if (!t) {
            toast('Enter a task title', 'error');
            return;
        }
        const pid = projectId || parentProjects[0]?._id;
        if (!pid) {
            toast('Create a project first', 'error');
            return;
        }

        setSubmitting(true);
        try {
            const body: Record<string, unknown> = {
                title: t,
                description: description.trim() || '—',
                type: 'task',
                status: 'todo',
                priority,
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
            
            // Reset form
            setTitle('');
            setDescription('');
            setDueDate('');
            setPriority('medium');
            
            window.dispatchEvent(new CustomEvent('activity:refresh'));
            window.dispatchEvent(new CustomEvent('notifications:refresh'));
            
            onCreated?.();
            onClose();
        } catch (err) {
            toast(err instanceof Error ? err.message : 'Could not create task', 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const handleClose = () => {
        if (!submitting) {
            onClose();
        }
    };

    if (!isOpen) return null;

    // Show loading or empty state if no projects
    if (projects.length === 0) {
        return (
            <div
                className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
                onClick={handleClose}
            >
                {/* Backdrop */}
                <div
                    className="absolute inset-0"
                    style={{
                        background: 'rgba(8,12,14,0.75)',
                        backdropFilter: 'blur(4px)',
                        WebkitBackdropFilter: 'blur(4px)',
                    }}
                />

                {/* Modal */}
                <div
                    className="relative w-full sm:max-w-md sm:rounded-xl overflow-hidden p-6"
                    style={{
                        background: 'var(--oil-lowest)',
                        border: '1px solid var(--gb-1)',
                        boxShadow: 'var(--g-shadow-3)',
                        borderBottomLeftRadius: 0,
                        borderBottomRightRadius: 0,
                    }}
                    onClick={(e) => e.stopPropagation()}
                >
                    <div className="text-center">
                        <p className="text-[15px] mb-4" style={{ color: 'var(--g-on-surface)' }}>
                            Please create a project first before adding tasks.
                        </p>
                        <button
                            onClick={handleClose}
                            className="px-4 py-2.5 rounded-lg text-[14px] font-medium"
                            style={{
                                background: 'var(--g-accent)',
                                color: 'var(--g-on-primary)',
                            }}
                        >
                            Got it
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
            onClick={handleClose}
        >
            {/* Backdrop */}
            <div
                className="absolute inset-0"
                style={{
                    background: 'rgba(8,12,14,0.75)',
                    backdropFilter: 'blur(4px)',
                    WebkitBackdropFilter: 'blur(4px)',
                }}
            />

            {/* Modal */}
            <div
                className="relative w-full sm:max-w-2xl sm:rounded-xl overflow-hidden"
                style={{
                    background: 'var(--oil-lowest)',
                    border: '1px solid var(--gb-1)',
                    boxShadow: 'var(--g-shadow-3)',
                    maxHeight: '90vh',
                    borderBottomLeftRadius: 0,
                    borderBottomRightRadius: 0,
                }}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div
                    className="flex items-center justify-between px-5 py-4 flex-shrink-0"
                    style={{ borderBottom: '1px solid var(--gb-1)' }}
                >
                    <h2 className="text-[17px] font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                        Create New Task
                    </h2>
                    <button
                        onClick={handleClose}
                        disabled={submitting}
                        className="w-8 h-8 rounded-full flex items-center justify-center transition-colors"
                        style={{
                            background: 'var(--oil-low)',
                            border: '1px solid var(--gb-1)',
                            color: 'var(--g-on-surface-variant)',
                        }}
                        aria-label="Close"
                    >
                        <span className="material-symbols-outlined text-[20px]">close</span>
                    </button>
                </div>

                {/* Content */}
                <form onSubmit={handleSubmit} className="overflow-y-auto" style={{ maxHeight: 'calc(90vh - 140px)' }}>
                    <div className="px-5 py-4 space-y-4">
                        {/* Title */}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-[13px] font-medium" style={{ color: 'var(--g-on-surface)' }}>
                                Title <span style={{ color: 'var(--g-error)' }}>*</span>
                            </label>
                            <input
                                type="text"
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                placeholder="What needs to be done?"
                                autoComplete="off"
                                className="px-3 py-2.5 rounded-lg text-[14px] w-full"
                                style={{
                                    background: 'var(--oil-low)',
                                    border: '1px solid var(--gb-1)',
                                    color: 'var(--g-on-surface)',
                                }}
                            />
                        </div>

                        {/* Description */}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-[13px] font-medium" style={{ color: 'var(--g-on-surface)' }}>
                                Description
                            </label>
                            <textarea
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                placeholder="Add details about this task..."
                                rows={3}
                                className="px-3 py-2.5 rounded-lg text-[14px] w-full resize-none"
                                style={{
                                    background: 'var(--oil-low)',
                                    border: '1px solid var(--gb-1)',
                                    color: 'var(--g-on-surface)',
                                }}
                            />
                        </div>

                        {/* Project Selection */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="flex flex-col gap-1.5">
                                <label className="text-[13px] font-medium" style={{ color: 'var(--g-on-surface)' }}>
                                    Parent Project
                                </label>
                                <select
                                    value={selectedParentId}
                                    onChange={(e) => handleParentProjectChange(e.target.value)}
                                    className="px-3 py-2.5 rounded-lg text-[14px] w-full"
                                    style={{
                                        background: 'var(--oil-low)',
                                        border: '1px solid var(--gb-1)',
                                        color: 'var(--g-on-surface)',
                                    }}
                                >
                                    {parentProjects.map((project) => (
                                        <option key={project._id} value={project._id}>
                                            {project.name}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-[13px] font-medium" style={{ color: 'var(--g-on-surface)' }}>
                                    Subproject
                                </label>
                                {hasSubprojects ? (
                                    <select
                                        value={selectedSubprojectId}
                                        onChange={(e) => handleSubprojectChange(e.target.value)}
                                        className="px-3 py-2.5 rounded-lg text-[14px] w-full"
                                        style={{
                                            background: 'var(--oil-low)',
                                            border: '1px solid var(--gb-1)',
                                            color: 'var(--g-on-surface)',
                                        }}
                                    >
                                        <option value="">None (use parent)</option>
                                        {availableSubprojects.map((subproject) => (
                                            <option key={subproject._id} value={subproject._id}>
                                                {subproject.name}
                                            </option>
                                        ))}
                                    </select>
                                ) : (
                                    <input
                                        type="text"
                                        value="No subprojects"
                                        readOnly
                                        className="px-3 py-2.5 rounded-lg text-[14px] w-full"
                                        style={{
                                            background: 'var(--oil-low)',
                                            border: '1px solid var(--gb-1)',
                                            color: 'var(--g-on-surface-variant)',
                                        }}
                                    />
                                )}
                            </div>
                        </div>

                        {/* Assign To and Priority */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="flex flex-col gap-1.5">
                                <label className="text-[13px] font-medium" style={{ color: 'var(--g-on-surface)' }}>
                                    Assign To
                                </label>
                                <select
                                    value={assigneeId}
                                    onChange={(e) => setAssigneeId(e.target.value)}
                                    className="px-3 py-2.5 rounded-lg text-[14px] w-full"
                                    style={{
                                        background: 'var(--oil-low)',
                                        border: '1px solid var(--gb-1)',
                                        color: 'var(--g-on-surface)',
                                    }}
                                >
                                    <option value="">Unassigned</option>
                                    {users.map((user) => (
                                        <option key={user._id} value={user._id}>
                                            {user._id === userId ? 'Me' : user.name}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-[13px] font-medium" style={{ color: 'var(--g-on-surface)' }}>
                                    Priority
                                </label>
                                <select
                                    value={priority}
                                    onChange={(e) => setPriority(e.target.value as 'low' | 'medium' | 'high' | 'critical')}
                                    className="px-3 py-2.5 rounded-lg text-[14px] w-full"
                                    style={{
                                        background: 'var(--oil-low)',
                                        border: '1px solid var(--gb-1)',
                                        color: 'var(--g-on-surface)',
                                    }}
                                >
                                    <option value="low">Low</option>
                                    <option value="medium">Medium</option>
                                    <option value="high">High</option>
                                    <option value="critical">Critical</option>
                                </select>
                            </div>
                        </div>

                        {/* Due Date */}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-[13px] font-medium" style={{ color: 'var(--g-on-surface)' }}>
                                Due Date
                            </label>
                            <input
                                type="date"
                                value={dueDate}
                                onChange={(e) => setDueDate(e.target.value)}
                                className="px-3 py-2.5 rounded-lg text-[14px] w-full"
                                style={{
                                    background: 'var(--oil-low)',
                                    border: '1px solid var(--gb-1)',
                                    color: 'var(--g-on-surface)',
                                }}
                            />
                        </div>
                    </div>
                </form>

                {/* Footer */}
                <div
                    className="flex items-center justify-end gap-3 px-5 py-4 flex-shrink-0"
                    style={{ borderTop: '1px solid var(--gb-1)' }}
                >
                    <button
                        type="button"
                        onClick={handleClose}
                        disabled={submitting}
                        className="px-4 py-2.5 rounded-lg text-[14px] font-medium transition-colors"
                        style={{
                            background: 'var(--oil-low)',
                            border: '1px solid var(--gb-1)',
                            color: 'var(--g-on-surface-variant)',
                        }}
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        onClick={handleSubmit}
                        disabled={submitting}
                        className="px-5 py-2.5 rounded-lg text-[14px] font-semibold transition-colors disabled:opacity-50 flex items-center gap-2"
                        style={{
                            background: 'var(--g-accent)',
                            color: 'var(--g-on-primary)',
                        }}
                    >
                        {submitting ? (
                            <>
                                <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                                Creating...
                            </>
                        ) : (
                            'Create Task'
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}
