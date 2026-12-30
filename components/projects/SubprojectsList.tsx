'use client';

import { ProjectWithStats } from '@/lib/types/project.types';
import { FolderOpen } from 'lucide-react';
import { ProjectCard } from './ProjectCard';

interface SubprojectsListProps {
    subprojects: ProjectWithStats[];
    onTaskDrop?: (taskId: string, projectId: string) => void;
}

export function SubprojectsList({ subprojects, onTaskDrop }: SubprojectsListProps) {

    return (
        <>
            <div className="rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900/50">
                <h2 className="mb-3 text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                    <FolderOpen size={20} />
                    Subprojects
                </h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {subprojects.map(subproject => (
                        <ProjectCard
                            key={subproject._id}
                            project={subproject}
                            onTaskDrop={onTaskDrop}
                        />
                    ))}
                </div>
            </div>
        </>
    );
}
