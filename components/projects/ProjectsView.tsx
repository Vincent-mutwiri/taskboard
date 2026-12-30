'use client';

import { ProjectWithStats } from '@/lib/types/project.types';
import { ProjectCard } from './ProjectCard';
import { useState, DragEvent } from 'react';
import { getCsrfToken } from '@/lib/utils/client-fetch';
import { ChevronDown, ChevronRight } from 'lucide-react';

interface ProjectsViewProps {
    projects: ProjectWithStats[];
}

interface ProjectNode extends ProjectWithStats {
    children: ProjectNode[];
}

export function ProjectsView({ projects: initialProjects }: ProjectsViewProps) {
    const [projects, setProjects] = useState(initialProjects);
    const [draggedProjectId, setDraggedProjectId] = useState<string | null>(null);
    const [expandedProjects, setExpandedProjects] = useState<Set<string>>(new Set());
    const [dropTargetId, setDropTargetId] = useState<string | null>(null);

    const handleTaskDrop = async (taskId: string, projectId: string) => {
        try {
            const csrfToken = await getCsrfToken();
            const response = await fetch(`/api/items/${taskId}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-Token': csrfToken,
                },
                body: JSON.stringify({ projectId }),
            });

            if (!response.ok) {
                throw new Error('Failed to move task');
            }

            alert('Task moved successfully!');
            window.location.reload();
        } catch (error) {
            console.error('Error moving task:', error);
            alert('Failed to move task');
        }
    };

    // Build hierarchical structure
    const buildTree = (projects: ProjectWithStats[]): ProjectNode[] => {
        const projectMap = new Map<string, ProjectNode>();
        const roots: ProjectNode[] = [];

        // Initialize all projects as nodes
        projects.forEach(project => {
            projectMap.set(project._id, { ...project, children: [] });
        });

        // Build parent-child relationships
        projects.forEach(project => {
            const node = projectMap.get(project._id)!;
            if (project.parentProjectId) {
                const parent = projectMap.get(project.parentProjectId);
                if (parent) {
                    parent.children.push(node);
                } else {
                    roots.push(node);
                }
            } else {
                roots.push(node);
            }
        });

        return roots;
    };

    const projectTree = buildTree(projects);

    const handleDragStart = (e: DragEvent<HTMLDivElement>, projectId: string) => {
        setDraggedProjectId(projectId);
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('application/project', projectId);
    };

    const handleDragOver = (e: DragEvent<HTMLDivElement>, targetProjectId?: string) => {
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = 'move';
        if (targetProjectId) {
            setDropTargetId(targetProjectId);
        }
    };

    const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setDropTargetId(null);
    };

    const handleDrop = async (e: DragEvent<HTMLDivElement>, targetProjectId: string | null) => {
        e.preventDefault();
        e.stopPropagation();
        setDropTargetId(null);

        // Check if it's a project being dragged
        const draggedProject = e.dataTransfer.getData('application/project');
        
        if (draggedProject) {
            // Handle project drop
            if (!draggedProject || draggedProject === targetProjectId) {
                setDraggedProjectId(null);
                return;
            }

            try {
                const csrfToken = await getCsrfToken();
                const response = await fetch(`/api/projects/${draggedProject}/move`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRF-Token': csrfToken,
                    },
                    body: JSON.stringify({ parentProjectId: targetProjectId }),
                });

                if (!response.ok) {
                    const error = await response.json();
                    throw new Error(error.message || 'Failed to move project');
                }

                const { project } = await response.json();

                // Update local state
                setProjects(prevProjects =>
                    prevProjects.map(p => (p._id === project._id ? { ...p, parentProjectId: project.parentProjectId } : p))
                );

                // Auto-expand parent if moved into a project
                if (targetProjectId) {
                    setExpandedProjects(prev => new Set(prev).add(targetProjectId));
                }
            } catch (error) {
                console.error('Error moving project:', error);
                alert(error instanceof Error ? error.message : 'Failed to move project');
            } finally {
                setDraggedProjectId(null);
            }
        }
    };

    const toggleExpanded = (projectId: string) => {
        setExpandedProjects(prev => {
            const next = new Set(prev);
            if (next.has(projectId)) {
                next.delete(projectId);
            } else {
                next.add(projectId);
            }
            return next;
        });
    };

    const renderProjectNode = (node: ProjectNode, depth: number = 0) => {
        const hasChildren = node.children.length > 0;
        const isExpanded = expandedProjects.has(node._id);
        const isDragging = draggedProjectId === node._id;
        const isDropTarget = dropTargetId === node._id;

        return (
            <div key={node._id} className={depth > 0 ? 'ml-8' : ''}>
                <div
                    draggable
                    onDragStart={(e) => handleDragStart(e, node._id)}
                    onDragOver={(e) => handleDragOver(e, node._id)}
                    onDragLeave={handleDragLeave}
                    onDrop={(e) => handleDrop(e, node._id)}
                    className={`relative transition-all ${isDragging ? 'opacity-50' : ''} ${
                        isDropTarget ? 'ring-2 ring-blue-500 rounded-lg' : ''
                    }`}
                >
                    {hasChildren && (
                        <button
                            onClick={() => toggleExpanded(node._id)}
                            className="absolute -left-6 top-6 z-10 p-1 hover:bg-gray-100 dark:hover:bg-gray-800 rounded"
                        >
                            {isExpanded ? (
                                <ChevronDown size={16} className="text-gray-600 dark:text-gray-400" />
                            ) : (
                                <ChevronRight size={16} className="text-gray-600 dark:text-gray-400" />
                            )}
                        </button>
                    )}
                    <ProjectCard project={node} onTaskDrop={handleTaskDrop} />
                </div>

                {hasChildren && isExpanded && (
                    <div className="mt-4 space-y-4">
                        {node.children.map(child => renderProjectNode(child, depth + 1))}
                    </div>
                )}
            </div>
        );
    };

    return (
        <div
            onDragOver={(e) => handleDragOver(e)}
            onDrop={(e) => handleDrop(e, null)}
            className="space-y-6 min-h-[200px]"
        >
            {draggedProjectId && (
                <div className="mb-4 p-4 bg-blue-50 dark:bg-blue-900/20 border-2 border-dashed border-blue-300 dark:border-blue-700 rounded-lg text-center text-sm text-blue-700 dark:text-blue-300">
                    Drop here to make this a root project, or drop on another project to make it a subproject
                </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {projectTree.map(node => renderProjectNode(node))}
            </div>
        </div>
    );
}
