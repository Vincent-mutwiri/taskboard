'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { Project } from '@/lib/types/project.types';

export type MoveTarget =
    | { type: 'doc'; parentId: string | null }
    | { type: 'project'; projectId: string };

type FolderOption = {
    _id: string | null;
    label: string;
    depth: number;
    pathLabel: string;
};

interface MoveDialogProps {
    /** Node being moved — used to load destinations and exclude self/descendants */
    movingNodeId: string;
    currentParentId: string | null;
    currentProjectId?: string;
    /** Optional seed options (may be empty — dialog loads live targets) */
    parentOptions?: Array<{ _id: string | null; label: string; depth: number }>;
    projects?: Project[];
    onConfirm: (target: MoveTarget) => void;
    onCancel: () => void;
    isSaving: boolean;
    errorMessage: string | null;
}

export function MoveDialog({
    movingNodeId,
    currentParentId,
    currentProjectId,
    parentOptions = [],
    projects: seedProjects = [],
    onConfirm,
    onCancel,
    isSaving,
    errorMessage,
}: MoveDialogProps) {
    const [tab, setTab] = useState<'docs' | 'projects'>('docs');
    const [selectedDoc, setSelectedDoc] = useState<string>(currentParentId ?? '__root__');
    const [selectedProject, setSelectedProject] = useState<string>(currentProjectId ?? '');
    const [query, setQuery] = useState('');
    const [dropdownOpen, setDropdownOpen] = useState(true);
    const [folders, setFolders] = useState<FolderOption[]>(() =>
        [
            {
                _id: null,
                label: 'Docs library (top level)',
                depth: 0,
                pathLabel: 'Library root · entry point',
            },
            ...parentOptions.map(opt => ({
                _id: opt._id,
                label: opt.label,
                depth: opt.depth + 1,
                pathLabel: opt.label,
            })),
        ]
    );
    const [projects, setProjects] = useState<Array<{ _id: string; name: string }>>(
        () => seedProjects.map(p => ({ _id: p._id, name: p.name }))
    );
    const [loadingTargets, setLoadingTargets] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    const backdropRef = useRef<HTMLDivElement>(null);
    const searchRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                if (dropdownOpen) setDropdownOpen(false);
                else onCancel();
            }
        };
        document.addEventListener('keydown', handler);
        return () => document.removeEventListener('keydown', handler);
    }, [onCancel, dropdownOpen]);

    useEffect(() => {
        let cancelled = false;
        setLoadingTargets(true);
        setLoadError(null);

        void (async () => {
            try {
                const res = await fetch(
                    `/api/docs/move-targets?excludeId=${encodeURIComponent(movingNodeId)}`,
                    { credentials: 'same-origin' }
                );
                if (!res.ok) throw new Error('Failed to load destinations');
                const data = (await res.json()) as {
                    folders: FolderOption[];
                    projects: Array<{ _id: string; name: string }>;
                };
                if (cancelled) return;
                setFolders(data.folders ?? []);
                setProjects(data.projects ?? []);
            } catch (err) {
                if (!cancelled) {
                    setLoadError(err instanceof Error ? err.message : 'Failed to load destinations');
                }
            } finally {
                if (!cancelled) setLoadingTargets(false);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [movingNodeId]);

    useEffect(() => {
        setQuery('');
        setDropdownOpen(true);
        const id = requestAnimationFrame(() => searchRef.current?.focus());
        return () => cancelAnimationFrame(id);
    }, [tab]);

    const docDirty = selectedDoc !== (currentParentId ?? '__root__');
    const projectDirty = selectedProject !== '' && selectedProject !== currentProjectId;
    const canConfirm = tab === 'docs' ? docDirty : projectDirty;

    const filteredFolders = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return folders;
        return folders.filter(
            f =>
                f.label.toLowerCase().includes(q) ||
                f.pathLabel.toLowerCase().includes(q)
        );
    }, [folders, query]);

    const filteredProjects = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return projects;
        return projects.filter(p => p.name.toLowerCase().includes(q));
    }, [projects, query]);

    const selectedFolder = folders.find(f =>
        selectedDoc === '__root__' ? f._id === null : f._id === selectedDoc
    );

    const selectedProjectLabel =
        projects.find(p => p._id === selectedProject)?.name ?? null;

    const handleConfirm = () => {
        if (tab === 'docs') {
            onConfirm({ type: 'doc', parentId: selectedDoc === '__root__' ? null : selectedDoc });
        } else {
            onConfirm({ type: 'project', projectId: selectedProject });
        }
    };

    const selectFolder = (folder: FolderOption) => {
        setSelectedDoc(folder._id === null ? '__root__' : folder._id);
        setDropdownOpen(false);
        setQuery('');
    };

    const selectProject = (id: string) => {
        setSelectedProject(id);
        setDropdownOpen(false);
        setQuery('');
    };

    return (
        <div
            ref={backdropRef}
            className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
            style={{ background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(6px)' }}
            onClick={e => {
                if (e.target === backdropRef.current) onCancel();
            }}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="move-dialog-title"
                className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl"
                style={{
                    background: 'var(--oil-lowest)',
                    border: '1px solid var(--gb-1)',
                    boxShadow: 'var(--g-shadow-1)',
                }}
            >
                {/* Header */}
                <div className="relative overflow-hidden px-5 pb-4 pt-5">
                    <div
                        className="pointer-events-none absolute inset-0 opacity-80"
                        style={{
                            background:
                                'radial-gradient(ellipse at top right, var(--g-accent-dim), transparent 55%)',
                        }}
                    />
                    <div className="relative flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                            <span
                                className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-2xl"
                                style={{
                                    background: 'var(--g-accent-dim)',
                                    color: 'var(--g-accent)',
                                    border: '1px solid rgba(62,140,130,0.28)',
                                }}
                            >
                                <span className="material-symbols-outlined text-[22px]">drive_file_move</span>
                            </span>
                            <div>
                                <h2
                                    id="move-dialog-title"
                                    className="text-base font-semibold tracking-tight"
                                    style={{ color: 'var(--g-on-surface)' }}
                                >
                                    Move to…
                                </h2>
                                <p className="mt-0.5 text-xs" style={{ color: 'var(--g-outline)' }}>
                                    Choose an entry point or parent folder
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={onCancel}
                            className="rounded-xl p-1.5 transition-colors hover:bg-[var(--oil-high)]"
                            style={{ color: 'var(--g-outline)' }}
                            aria-label="Close"
                        >
                            <span className="material-symbols-outlined text-[18px]">close</span>
                        </button>
                    </div>

                    <div
                        className="relative mt-4 grid grid-cols-2 gap-1 rounded-xl p-1"
                        style={{ background: 'var(--oil-low)', border: '1px solid var(--gb-1)' }}
                    >
                        {(
                            [
                                { id: 'docs' as const, label: 'Folders', icon: 'folder_open' },
                                {
                                    id: 'projects' as const,
                                    label: 'Projects',
                                    icon: 'folder_special',
                                    count: projects.length,
                                },
                            ] as const
                        ).map(item => {
                            const active = tab === item.id;
                            return (
                                <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => setTab(item.id)}
                                    className="inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all"
                                    style={
                                        active
                                            ? {
                                                  background: 'var(--g-accent)',
                                                  color: 'var(--g-on-primary)',
                                                  boxShadow: '0 4px 14px rgba(62,140,130,0.28)',
                                              }
                                            : { color: 'var(--g-on-surface-variant)' }
                                    }
                                >
                                    <span className="material-symbols-outlined text-[16px]">{item.icon}</span>
                                    {item.label}
                                    {'count' in item && (
                                        <span
                                            className="rounded-full px-1.5 py-0.5 text-[10px]"
                                            style={{
                                                background: active
                                                    ? 'rgba(255,255,255,0.18)'
                                                    : 'var(--oil-high)',
                                            }}
                                        >
                                            {item.count}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Searchable dropdown */}
                <div className="px-5 pb-3">
                    <p
                        className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide"
                        style={{ color: 'var(--g-outline)' }}
                    >
                        {tab === 'docs' ? 'Destination folder' : 'Destination project'}
                    </p>

                    {/* Trigger / selected value */}
                    <button
                        type="button"
                        onClick={() => setDropdownOpen(o => !o)}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left"
                        style={{
                            background: 'var(--oil-low)',
                            border: '1px solid var(--gb-1)',
                            color: 'var(--g-on-surface)',
                        }}
                        aria-expanded={dropdownOpen}
                        aria-haspopup="listbox"
                    >
                        <span
                            className="material-symbols-outlined text-[18px]"
                            style={{ color: 'var(--g-accent)' }}
                        >
                            {tab === 'docs' ? 'folder' : 'folder_special'}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">
                            {tab === 'docs'
                                ? selectedFolder?.pathLabel ?? selectedFolder?.label ?? 'Select a folder'
                                : selectedProjectLabel ?? 'Select a project'}
                        </span>
                        <span
                            className="material-symbols-outlined text-[18px] transition-transform"
                            style={{
                                color: 'var(--g-outline)',
                                transform: dropdownOpen ? 'rotate(180deg)' : undefined,
                            }}
                        >
                            expand_more
                        </span>
                    </button>

                    {dropdownOpen && (
                        <div
                            ref={listRef}
                            className="mt-2 overflow-hidden rounded-2xl"
                            style={{
                                background: 'var(--oil-base)',
                                border: '1px solid var(--gb-1)',
                                boxShadow: 'var(--g-shadow-1)',
                            }}
                        >
                            <div className="p-2" style={{ borderBottom: '1px solid var(--gb-1)' }}>
                                <label className="relative block">
                                    <span
                                        className="material-symbols-outlined pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[16px]"
                                        style={{ color: 'var(--g-outline)' }}
                                    >
                                        search
                                    </span>
                                    <input
                                        ref={searchRef}
                                        value={query}
                                        onChange={e => setQuery(e.target.value)}
                                        placeholder={
                                            tab === 'docs'
                                                ? 'Search entry points & parents…'
                                                : 'Search projects…'
                                        }
                                        className="w-full rounded-xl py-2 pl-9 pr-3 text-sm outline-none"
                                        style={{
                                            background: 'var(--oil-low)',
                                            border: '1px solid var(--gb-1)',
                                            color: 'var(--g-on-surface)',
                                        }}
                                    />
                                </label>
                            </div>

                            <div className="max-h-56 overflow-y-auto" role="listbox">
                                {loadingTargets ? (
                                    <div
                                        className="flex items-center justify-center gap-2 px-4 py-8 text-sm"
                                        style={{ color: 'var(--g-outline)' }}
                                    >
                                        <span className="material-symbols-outlined animate-spin text-[18px]">
                                            progress_activity
                                        </span>
                                        Loading destinations…
                                    </div>
                                ) : loadError ? (
                                    <div
                                        className="px-4 py-6 text-center text-sm"
                                        style={{ color: 'var(--g-error)' }}
                                    >
                                        {loadError}
                                    </div>
                                ) : tab === 'docs' ? (
                                    filteredFolders.length === 0 ? (
                                        <div
                                            className="px-4 py-6 text-center text-sm"
                                            style={{ color: 'var(--g-outline)' }}
                                        >
                                            No folders match “{query}”
                                        </div>
                                    ) : (
                                        filteredFolders.map(folder => {
                                            const value =
                                                folder._id === null ? '__root__' : folder._id;
                                            const selected = selectedDoc === value;
                                            const isCurrent =
                                                value === (currentParentId ?? '__root__');
                                            return (
                                                <button
                                                    key={`${value}-${folder.pathLabel}`}
                                                    type="button"
                                                    role="option"
                                                    aria-selected={selected}
                                                    onClick={() => selectFolder(folder)}
                                                    className="flex w-full items-start gap-2 px-3 py-2.5 text-left transition-colors"
                                                    style={{
                                                        background: selected
                                                            ? 'var(--g-accent-dim)'
                                                            : 'transparent',
                                                        borderBottom: '1px solid var(--gb-1)',
                                                        paddingLeft: `${12 + Math.min(folder.depth, 6) * 10}px`,
                                                    }}
                                                >
                                                    <span
                                                        className="material-symbols-outlined mt-0.5 text-[18px]"
                                                        style={{
                                                            color: selected
                                                                ? 'var(--g-accent)'
                                                                : 'var(--g-outline)',
                                                        }}
                                                    >
                                                        {folder.depth === 0
                                                            ? 'home_storage'
                                                            : folder.depth === 1
                                                              ? 'topic'
                                                              : 'folder'}
                                                    </span>
                                                    <span className="min-w-0 flex-1">
                                                        <span
                                                            className="block truncate text-sm font-semibold"
                                                            style={{
                                                                color: selected
                                                                    ? 'var(--g-accent)'
                                                                    : 'var(--g-on-surface)',
                                                            }}
                                                        >
                                                            {folder.label}
                                                        </span>
                                                        <span
                                                            className="block truncate text-[11px]"
                                                            style={{ color: 'var(--g-outline)' }}
                                                        >
                                                            {folder.pathLabel}
                                                        </span>
                                                    </span>
                                                    {isCurrent && (
                                                        <span
                                                            className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                                                            style={{
                                                                background: 'var(--oil-high)',
                                                                color: 'var(--g-on-surface-variant)',
                                                            }}
                                                        >
                                                            Current
                                                        </span>
                                                    )}
                                                    {selected && (
                                                        <span
                                                            className="material-symbols-outlined text-[18px]"
                                                            style={{ color: 'var(--g-accent)' }}
                                                        >
                                                            check_circle
                                                        </span>
                                                    )}
                                                </button>
                                            );
                                        })
                                    )
                                ) : filteredProjects.length === 0 ? (
                                    <div
                                        className="px-4 py-6 text-center text-sm"
                                        style={{ color: 'var(--g-outline)' }}
                                    >
                                        {projects.length === 0
                                            ? 'No projects available.'
                                            : `No projects match “${query}”`}
                                    </div>
                                ) : (
                                    filteredProjects.map(project => {
                                        const selected = selectedProject === project._id;
                                        const isCurrent = currentProjectId === project._id;
                                        return (
                                            <button
                                                key={project._id}
                                                type="button"
                                                role="option"
                                                aria-selected={selected}
                                                onClick={() => selectProject(project._id)}
                                                className="flex w-full items-center gap-3 px-3 py-2.5 text-left"
                                                style={{
                                                    background: selected
                                                        ? 'var(--g-accent-dim)'
                                                        : 'transparent',
                                                    borderBottom: '1px solid var(--gb-1)',
                                                }}
                                            >
                                                <span
                                                    className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl"
                                                    style={{
                                                        background: selected
                                                            ? 'var(--g-accent)'
                                                            : 'var(--oil-high)',
                                                        color: selected
                                                            ? 'var(--g-on-primary)'
                                                            : 'var(--g-accent)',
                                                    }}
                                                >
                                                    <span className="material-symbols-outlined text-[16px]">
                                                        folder_special
                                                    </span>
                                                </span>
                                                <span
                                                    className="min-w-0 flex-1 truncate text-sm font-semibold"
                                                    style={{
                                                        color: selected
                                                            ? 'var(--g-accent)'
                                                            : 'var(--g-on-surface)',
                                                    }}
                                                >
                                                    {project.name}
                                                </span>
                                                {isCurrent && (
                                                    <span
                                                        className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                                                        style={{
                                                            background: 'var(--oil-high)',
                                                            color: 'var(--g-on-surface-variant)',
                                                        }}
                                                    >
                                                        Current
                                                    </span>
                                                )}
                                                {selected && (
                                                    <span
                                                        className="material-symbols-outlined text-[18px]"
                                                        style={{ color: 'var(--g-accent)' }}
                                                    >
                                                        check_circle
                                                    </span>
                                                )}
                                            </button>
                                        );
                                    })
                                )}
                            </div>
                        </div>
                    )}

                    <p className="mt-2 text-[11px]" style={{ color: 'var(--g-outline)' }}>
                        {tab === 'docs'
                            ? 'Entry points are top-level spaces. Nested rows are parent folders you can move into.'
                            : 'Moves this item into the selected project’s docs space.'}
                    </p>

                    {(errorMessage || loadError) && (
                        <p
                            className="mt-3 rounded-xl px-3 py-2 text-xs"
                            style={{
                                background: 'rgba(226,87,76,0.12)',
                                border: '1px solid rgba(226,87,76,0.28)',
                                color: 'var(--g-error)',
                            }}
                            role="alert"
                        >
                            {errorMessage || loadError}
                        </p>
                    )}
                </div>

                <div
                    className="flex flex-wrap items-center justify-end gap-2 px-5 py-4"
                    style={{ borderTop: '1px solid var(--gb-1)' }}
                >
                    <button
                        type="button"
                        onClick={onCancel}
                        className="rounded-xl px-4 py-2 text-sm font-medium"
                        style={{
                            border: '1px solid var(--gb-1)',
                            color: 'var(--g-on-surface-variant)',
                            background: 'transparent',
                        }}
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        disabled={!canConfirm || isSaving || loadingTargets}
                        onClick={handleConfirm}
                        className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
                        style={{
                            background: 'var(--g-accent)',
                            color: 'var(--g-on-primary)',
                        }}
                    >
                        <span className="material-symbols-outlined text-[16px]">
                            {isSaving ? 'progress_activity' : 'drive_file_move'}
                        </span>
                        {isSaving ? 'Moving…' : 'Move here'}
                    </button>
                </div>
            </div>
        </div>
    );
}
