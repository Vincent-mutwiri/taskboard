'use client';

import { useState } from 'react';
import { DeleteProjectModal } from './DeleteProjectModal';

interface ProjectDeleteButtonProps {
    projectId: string;
    projectName: string;
    isSubproject: boolean;
    parentProjectId?: string;
    parentProjectName?: string;
}

export function ProjectDeleteButton({
    projectId,
    projectName,
    isSubproject,
    parentProjectId,
    parentProjectName,
}: ProjectDeleteButtonProps) {
    const [showModal, setShowModal] = useState(false);

    return (
        <>
            <button
                onClick={() => setShowModal(true)}
                className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors"
                style={{
                    background: 'var(--oil-low)',
                    border: '1px solid var(--g-error)',
                    color: 'var(--g-error)',
                }}
            >
                <span className="material-symbols-outlined text-[18px]">delete</span>
                Request Deletion
            </button>

            <DeleteProjectModal
                isOpen={showModal}
                onClose={() => setShowModal(false)}
                projectId={projectId}
                projectName={projectName}
                isSubproject={isSubproject}
                parentProjectId={parentProjectId}
                parentProjectName={parentProjectName}
            />
        </>
    );
}