'use client';

import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Folder, FolderOpen } from 'lucide-react';
import type { Project } from '@/lib/types/project.types';

interface ProjectTreeViewProps {
    projects: Project[];
    selectedProjectId: string;
    onSelect: (projectId: string) => void;
    currentProjectId?: string;
}

function getDepth(projectId: string, projectMap: Map<string, Project>): number {
    let depth = 0;
    let current = projectMap.get(projectId);

    while (current?.parentProjectId) {
        depth += 1;
        current = projectMap.get(current.parentProjectId);
        if (depth > 10) break;
    }

    return depth;
}

export function ProjectTreeView({ projects, selectedProjectId, onSelect, currentProjectId }: ProjectTreeViewProps) {
    const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

    const { projectMap, roots, childrenByParent } = useMemo(() => {
        const map = new Map(projects.map(project => [project._id, project]));
        const children = new Map<string, Project[]>();
        const rootProjects: Project[] = [];

        for (const project of projects) {
            const parentId = project.parentProjectId;
            if (parentId && map.has(parentId)) {
                const items = children.get(parentId) ?? [];
                items.push(project);
                children.set(parentId, items);
            } else {
                rootProjects.push(project);
            }
        }

        rootProjects.sort((a, b) => a.name.localeCompare(b.name));
        for (const [parentId, items] of children) {
            items.sort((a, b) => a.name.localeCompare(b.name));
            children.set(parentId, items);
        }

        return { projectMap: map, roots: rootProjects, childrenByParent: children };
    }, [projects]);

    const autoExpandedIds = useMemo(() => {
        const next = new Set<string>();
        for (const project of roots) {
            if ((childrenByParent.get(project._id)?.length ?? 0) > 0) {
                next.add(project._id);
            }
        }

        const selected = projectMap.get(selectedProjectId);
        if (selected?.parentProjectId) {
            next.add(selected.parentProjectId);
        }

        const current = currentProjectId ? projectMap.get(currentProjectId) : undefined;
        if (current?.parentProjectId) {
            next.add(current.parentProjectId);
        }

        return next;
    }, [childrenByParent, currentProjectId, projectMap, roots, selectedProjectId]);

    const toggleExpanded = (projectId: string) => {
        setExpandedIds(prev => {
            const next = new Set(prev);
            if (next.has(projectId)) {
                next.delete(projectId);
            } else {
                next.add(projectId);
            }
            return next;
        });
    };

    const renderProject = (project: Project) => {
        const children = childrenByParent.get(project._id) ?? [];
        const hasChildren = children.length > 0;
        const depth = getDepth(project._id, projectMap);
        const isSelected = project._id === selectedProjectId;
        const isCurrent = project._id === currentProjectId;
        const isExpanded = expandedIds.has(project._id) || autoExpandedIds.has(project._id);

        return (
            <div key={project._id} className="space-y-1">
                <div
                    className={`flex items-center gap-2 rounded-md border px-3 py-2 transition-colors ${isSelected
                        ? 'border-blue-300 bg-blue-50 dark:border-blue-700 dark:bg-blue-950/30'
                        : isCurrent
                            ? 'border-gray-300 bg-gray-50 dark:border-gray-700 dark:bg-gray-800/60'
                            : 'border-gray-200 bg-white hover:bg-gray-50 dark:border-gray-800 dark:bg-gray-900 dark:hover:bg-gray-800/50'
                    }`}
                    style={{ marginLeft: `${depth * 14}px` }}
                >
                    {hasChildren ? (
                        <button
                            type="button"
                            onClick={() => toggleExpanded(project._id)}
                            className="flex h-7 w-7 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700"
                            aria-label={isExpanded ? `Collapse ${project.name}` : `Expand ${project.name}`}
                        >
                            {isExpanded ? <ChevronDown className="h-4 w-4" aria-hidden /> : <ChevronRight className="h-4 w-4" aria-hidden />}
                        </button>
                    ) : (
                        <span className="flex h-7 w-7 items-center justify-center text-gray-400 dark:text-gray-500">
                            {isCurrent ? <FolderOpen className="h-4 w-4" aria-hidden /> : <Folder className="h-4 w-4" aria-hidden />}
                        </span>
                    )}

                    <input
                        type="radio"
                        name="project-tree-selection"
                        checked={isSelected}
                        onChange={() => onSelect(project._id)}
                        className="h-4 w-4 border-gray-300 text-blue-600 focus:ring-blue-500"
                        aria-label={`Select ${project.name}`}
                    />

                    <button
                        type="button"
                        onClick={() => onSelect(project._id)}
                        className="min-w-0 flex-1 text-left"
                    >
                        <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-medium text-gray-900 dark:text-white">
                                {project.name}
                            </span>
                            {isCurrent && (
                                <span className="rounded-full bg-gray-200 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                                    Current
                                </span>
                            )}
                            {isSelected && !isCurrent && (
                                <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                                    Selected
                                </span>
                            )}
                        </div>
                        {project.description && (
                            <p className="mt-0.5 truncate text-xs text-gray-500 dark:text-gray-400">
                                {project.description}
                            </p>
                        )}
                    </button>
                </div>

                {hasChildren && isExpanded && (
                    <div className="space-y-1">
                        {children.map(child => renderProject(child))}
                    </div>
                )}
            </div>
        );
    };

    if (roots.length === 0) {
        return (
            <div className="rounded-md border border-dashed border-gray-300 px-4 py-8 text-center text-sm text-gray-500 dark:border-gray-700 dark:text-gray-400">
                No projects available.
            </div>
        );
    }

    return <div className="space-y-2">{roots.map(project => renderProject(project))}</div>;
}
