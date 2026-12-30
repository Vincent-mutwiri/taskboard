'use client';

import { ProjectStatsBreakdown, ProjectWithStats } from '@/lib/types/project.types';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { ProjectForm } from './ProjectForm';
import { DeleteProjectModal } from './DeleteProjectModal';

interface ProjectCardProps {
    project: ProjectWithStats;
    onTaskDrop?: (taskId: string, projectId: string) => void;
}

export function ProjectCard({ project, onTaskDrop }: ProjectCardProps) {
    const router = useRouter();
    const [showEditModal, setShowEditModal] = useState(false);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [isDragOver, setIsDragOver] = useState(false);
    
    const completionPercentage = project.totalTasksCount > 0
        ? Math.round((project.completedTasksCount / project.totalTasksCount) * 100)
        : 0;

    const handleClick = () => {
        router.push(`/projects/${project._id}`);
    };

    const handleEdit = (e: React.MouseEvent) => {
        e.stopPropagation();
        setShowEditModal(true);
    };

    const handleAddSubproject = (e: React.MouseEvent) => {
        e.stopPropagation();
        router.push(`/projects/new?parent=${project._id}`);
    };

    const handleDelete = (e: React.MouseEvent) => {
        e.stopPropagation();
        setShowDeleteModal(true);
    };

    const handleEditSuccess = () => {
        setShowEditModal(false);
        router.refresh();
    };

    const subprojectsCount = project.subprojectsBreakdown?.length || 0;

    return (
        <>
            <div
                onClick={handleClick}
                onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDragOver(true);
                }}
                onDragLeave={(e) => {
                    e.preventDefault();
                    setIsDragOver(false);
                }}
                onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDragOver(false);
                    
                    const taskId = e.dataTransfer.getData('text/plain');
                    const projectId = e.dataTransfer.getData('application/project');
                    
                    if (taskId && !projectId && onTaskDrop) {
                        onTaskDrop(taskId, project._id);
                    }
                }}
                className={`group relative p-4 rounded-xl transition-all duration-300 shadow-xl cursor-pointer ${
                    isDragOver 
                        ? 'ring-2 ring-[var(--g-accent)] bg-[var(--oil-low)]' 
                        : 'hover:bg-[var(--oil-low)]'
                }`}
                style={{
                    background: 'var(--oil-lowest)',
                    border: '1px solid var(--gb-1)',
                    backdropFilter: 'blur(32px)',
                    WebkitBackdropFilter: 'blur(32px)',
                }}
            >
                <div className="flex flex-col md:flex-row gap-4 items-start">
                    {/* Project Visual/Icon */}
                    <div 
                        className="relative w-full md:w-32 h-28 rounded-lg overflow-hidden shrink-0 flex items-center justify-center p-2 group-hover:scale-[1.02] transition-transform duration-300"
                        style={{ background: 'var(--oil-low)' }}
                    >
                        {project.imageUrl ? (
                            <img
                                src={project.imageUrl}
                                alt={project.name}
                                className="w-full h-full object-cover rounded-lg"
                            />
                        ) : (
                            <svg className="w-full h-full text-[var(--g-outline)] opacity-20 group-hover:opacity-40 transition-opacity" fill="none" viewBox="0 0 120 100" xmlns="http://www.w3.org/2000/svg">
                                <rect height="80" rx="6" stroke="currentColor" strokeDasharray="3 3" strokeWidth="1.5" width="100" x="10" y="10" />
                                <circle cx="40" cy="45" r="16" stroke="currentColor" strokeWidth="1.5" />
                                <path d="M40 33v24M28 45h24" stroke="currentColor" strokeWidth="1.5" />
                                <rect fill="currentColor" fillOpacity="0.25" height="8" rx="2" width="30" x="70" y="30" />
                                <rect fill="currentColor" fillOpacity="0.15" height="5" rx="2" width="24" x="70" y="42" />
                            </svg>
                        )}
                    </div>

                    {/* Project Details */}
                    <div className="flex-1 flex flex-col justify-between w-full min-w-0">
                        <div>
                            {/* Header */}
                            <div className="flex items-start justify-between gap-2 mb-1.5">
                                <h3 className="text-[16px] font-semibold tracking-tight truncate flex-1 min-w-0" style={{ color: 'var(--g-on-surface)' }}>
                                    {project.name}
                                </h3>
                                {project.archived && (
                                    <span 
                                        className="px-1.5 py-0.5 rounded text-[9px] uppercase font-semibold tracking-wider whitespace-nowrap"
                                        style={{ 
                                            color: 'var(--g-outline)',
                                            background: 'var(--oil-high)',
                                            fontFamily: 'var(--font-jetbrains, monospace)'
                                        }}
                                    >
                                        Archived
                                    </span>
                                )}
                            </div>

                            {/* Description */}
                            <p className="text-[12px] line-clamp-1 mb-3" style={{ color: 'var(--g-on-surface-variant)' }}>
                                {project.description || 'No description provided'}
                            </p>
                        </div>

                        {/* Progress Section */}
                        <div className="flex flex-col gap-1.5">
                            <div 
                                className="flex items-baseline justify-between text-[11px]"
                                style={{ fontFamily: 'var(--font-jetbrains, monospace)' }}
                            >
                                <div className="flex items-center gap-1.5">
                                    <span className="font-bold text-[13px]" style={{ color: 'var(--g-accent)' }}>
                                        {completionPercentage}%
                                    </span>
                                    <span style={{ color: 'var(--g-on-surface-variant)' }}>Complete</span>
                                </div>
                                <div className="flex items-center gap-2 text-[10px]" style={{ color: 'var(--g-outline)' }}>
                                    <span>{project.completedTasksCount}/{project.totalTasksCount}</span>
                                    <span>•</span>
                                    <span>{project.openBugsCount || 0} bugs</span>
                                    <span>•</span>
                                    <span>{project.backlogCount || 0} backlog</span>
                                </div>
                            </div>

                            {/* Progress Bar */}
                            <div 
                                className="w-full h-1.5 rounded-full overflow-hidden"
                                style={{ background: 'var(--oil-high)' }}
                            >
                                <div 
                                    className="h-full rounded-full transition-all duration-500"
                                    style={{ 
                                        width: `${completionPercentage}%`,
                                        background: 'var(--g-accent)'
                                    }}
                                />
                            </div>
                        </div>

                        {/* Card Bottom Bar */}
                        <div className="flex items-center justify-end pt-2 mt-2">
                            {/* Action Buttons */}
                            <div className="flex items-center gap-0.5" style={{ color: 'var(--g-on-surface-variant)' }}>
                                {!project.parentProjectId && (
                                    <button
                                        onClick={handleAddSubproject}
                                        className="p-1 rounded transition-colors"
                                        style={{ background: 'transparent' }}
                                        onMouseEnter={(e) => e.currentTarget.style.background = 'var(--oil-high)'}
                                        onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                                        title="Add subproject"
                                    >
                                        <span className="material-symbols-outlined text-[16px]">add_circle</span>
                                    </button>
                                )}
                                <button
                                    onClick={handleEdit}
                                    className="p-1 rounded transition-colors"
                                    style={{ background: 'transparent' }}
                                    onMouseEnter={(e) => e.currentTarget.style.background = 'var(--oil-high)'}
                                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                                    title="Edit project"
                                >
                                    <span className="material-symbols-outlined text-[16px]">edit</span>
                                </button>
                                <button
                                    onClick={handleDelete}
                                    className="p-1 rounded transition-colors"
                                    style={{ background: 'transparent' }}
                                    onMouseEnter={(e) => e.currentTarget.style.background = 'var(--oil-high)'}
                                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                                    title="Request deletion"
                                >
                                    <span className="material-symbols-outlined text-[16px]">delete</span>
                                </button>
                                <button
                                    onClick={handleClick}
                                    className="p-1 rounded transition-colors"
                                    style={{ background: 'transparent' }}
                                    onMouseEnter={(e) => e.currentTarget.style.background = 'var(--oil-high)'}
                                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                                    title="View project details"
                                >
                                    <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Edit Modal */}
            {showEditModal && (
                <Modal
                    isOpen={showEditModal}
                    onClose={() => setShowEditModal(false)}
                    title="Edit Project"
                >
                    <ProjectForm
                        initialData={project}
                        onSuccess={handleEditSuccess}
                        onCancel={() => setShowEditModal(false)}
                    />
                </Modal>
            )}

            {/* Delete Modal */}
            <DeleteProjectModal
                isOpen={showDeleteModal}
                onClose={() => setShowDeleteModal(false)}
                projectId={project._id}
                projectName={project.name}
                isSubproject={!!project.parentProjectId}
                parentProjectId={project.parentProjectId}
                parentProjectName={project.parentProjectName}
            />
        </>
    );
}
