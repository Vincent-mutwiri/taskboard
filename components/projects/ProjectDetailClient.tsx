'use client';

import { Project, ProjectWithStats } from '@/lib/types/project.types';
import { SubprojectsList } from './SubprojectsList';
import { useState, useEffect, useRef } from 'react';
import { getCsrfToken } from '@/lib/utils/client-fetch';
import { useRouter } from 'next/navigation';

interface ProjectDetailClientProps {
    project: Project;
    subprojects: ProjectWithStats[];
    projectId: string;
    parentProject: Project | null;
}

export function ProjectDetailClient({ project, subprojects, projectId, parentProject }: ProjectDetailClientProps) {
    const router = useRouter();
    const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
    const scrollIntervalRef = useRef<NodeJS.Timeout | null>(null);

    useEffect(() => {
        const handleDragStart = (e: DragEvent) => {
            const target = e.target as Element | null;
            const itemCard = target?.closest?.('[data-item-card]');
            if (itemCard) {
                setDraggedTaskId('dragging');
            }
        };

        const handleDragEnd = () => {
            setDraggedTaskId(null);
            if (scrollIntervalRef.current) {
                clearInterval(scrollIntervalRef.current);
                scrollIntervalRef.current = null;
            }
        };

        const handleDragOver = (e: DragEvent) => {
            if (!draggedTaskId) return;
            
            const y = e.clientY;
            const threshold = 100;
            
            if (y < threshold) {
                if (!scrollIntervalRef.current) {
                    scrollIntervalRef.current = setInterval(() => {
                        window.scrollBy(0, -10);
                    }, 16);
                }
            } else if (y > window.innerHeight - threshold) {
                if (!scrollIntervalRef.current) {
                    scrollIntervalRef.current = setInterval(() => {
                        window.scrollBy(0, 10);
                    }, 16);
                }
            } else {
                if (scrollIntervalRef.current) {
                    clearInterval(scrollIntervalRef.current);
                    scrollIntervalRef.current = null;
                }
            }
        };

        window.addEventListener('dragstart', handleDragStart);
        window.addEventListener('dragend', handleDragEnd);
        window.addEventListener('dragover', handleDragOver);

        return () => {
            window.removeEventListener('dragstart', handleDragStart);
            window.removeEventListener('dragend', handleDragEnd);
            window.removeEventListener('dragover', handleDragOver);
            if (scrollIntervalRef.current) {
                clearInterval(scrollIntervalRef.current);
            }
        };
    }, [draggedTaskId]);

    const handleTaskDrop = async (taskId: string, targetProjectId: string) => {
        console.log('handleTaskDrop called:', { taskId, targetProjectId, currentProjectId: projectId });
        
        try {
            const csrfToken = await getCsrfToken();
            const response = await fetch(`/api/items/${taskId}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-Token': csrfToken,
                },
                body: JSON.stringify({ projectId: targetProjectId }),
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.message || 'Failed to move task');
            }

            console.log('Task moved successfully, navigating...', { 
                targetProjectId, 
                currentProjectId: projectId,
                isMovingToParent: parentProject && targetProjectId === parentProject._id,
                isMovingToDifferentProject: targetProjectId !== projectId
            });
            
            // Navigate to the target project if it's different from current
            if (targetProjectId !== projectId) {
                router.push(`/projects/${targetProjectId}`);
            } else {
                // Refresh current page if moving within same project
                router.refresh();
            }
        } catch (error) {
            console.error('Error moving task:', error);
            alert(error instanceof Error ? error.message : 'Failed to move task');
        }
    };

    return (
        <>
            {/* Drop zone for parent project (only show if this is a subproject) */}
            {parentProject && (
                <div
                    onDragOver={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                    }}
                    onDrop={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const taskId = e.dataTransfer.getData('text/plain');
                        const projectDrag = e.dataTransfer.getData('application/project');
                        console.log('Parent project drop:', { taskId, projectDrag, parentProjectId: parentProject._id });
                        // Only handle task drops, not project drops
                        if (taskId && !projectDrag) {
                            handleTaskDrop(taskId, parentProject._id);
                        }
                    }}
                    className={`mb-6 rounded-lg border-2 border-dashed p-4 text-center text-sm transition-colors`}
                    style={draggedTaskId ? {
                        borderColor: '#10b981',
                        background: 'rgba(16, 185, 129, 0.1)',
                        color: '#10b981'
                    } : {
                        borderColor: '#10b981',
                        background: 'var(--oil-lowest)',
                        color: '#10b981'
                    }}
                >
                    ↑ Drop here to move task to parent project: {parentProject.name}
                </div>
            )}

            {/* Subprojects Section - Only show for parent projects */}
            {!project.parentProjectId && subprojects.length > 0 && (
                <div className="mb-6">
                    <SubprojectsList 
                        subprojects={subprojects} 
                        onTaskDrop={handleTaskDrop}
                    />
                </div>
            )}

            {/* Drop zone for current project (only show if this project has subprojects) */}
            {!project.parentProjectId && subprojects.length > 0 && (
                <div
                    onDragOver={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                    }}
                    onDrop={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const taskId = e.dataTransfer.getData('text/plain');
                        const projectDrag = e.dataTransfer.getData('application/project');
                        // Only handle task drops, not project drops
                        if (taskId && !projectDrag) {
                            handleTaskDrop(taskId, projectId);
                        }
                    }}
                    className={`mb-6 rounded-lg border-2 border-dashed p-4 text-center text-sm transition-colors`}
                    style={draggedTaskId ? {
                        borderColor: 'var(--g-accent)',
                        background: 'rgba(41, 183, 171, 0.1)',
                        color: 'var(--g-accent)'
                    } : {
                        borderColor: 'var(--g-accent)',
                        background: 'var(--oil-lowest)',
                        color: 'var(--g-accent)'
                    }}
                >
                    Drop here to move task to this project: {project.name}
                </div>
            )}
        </>
    );
}
