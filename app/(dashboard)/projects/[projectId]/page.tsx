import { getSession } from '@/lib/auth/session';
import { redirect, notFound } from 'next/navigation';
import { ProjectService } from '@/lib/services/project.service';
import { ProjectTabs } from '@/components/projects/ProjectTabs';
import { ProjectDetailClient } from '@/components/projects/ProjectDetailClient';
import Link from 'next/link';
import { ProjectDeleteButton } from '@/components/projects/ProjectDeleteButton';

interface ProjectDetailPageProps {
    params: Promise<{
        projectId: string;
    }>;
}

export default async function ProjectDetailPage({ params }: ProjectDetailPageProps) {
    const session = await getSession();

    if (!session.isAuthenticated) {
        redirect('/login');
    }

    const { projectId } = await params;
    const projectService = new ProjectService();
    const project = await projectService.getProjectWithStats(projectId);

    if (!project) {
        notFound();
    }

    const subprojects = await projectService.getSubprojectsWithStats(projectId);
    
    // Fetch parent project if this is a subproject
    let parentProject = null;
    if (project.parentProjectId) {
        try {
            parentProject = await projectService.getProjectById(project.parentProjectId);
        } catch (error) {
            console.error('Failed to fetch parent project:', error);
        }
    }

    return (
        <div className="w-full">
            {/* Back Button */}
            <div className="mb-4 flex items-center gap-4 sm:mb-6">
                <Link
                    href="/projects"
                    className="inline-flex items-center gap-2 text-sm transition-colors"
                    style={{ color: 'var(--g-on-surface-variant)' }}
                >
                    <span className="material-symbols-outlined text-[18px]">arrow_back</span>
                    Back to Projects
                </Link>
                {parentProject && (
                    <>
                        <span style={{ color: 'var(--g-outline)' }}>|</span>
                        <Link
                            href={`/projects/${parentProject._id}`}
                            className="inline-flex items-center gap-2 text-sm transition-colors"
                            style={{ color: 'var(--g-accent)' }}
                        >
                            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
                            Back to {parentProject.name}
                        </Link>
                    </>
                )}
            </div>

            {/* Project Header */}
            <div className="mb-6 sm:mb-8">
                <div className="mb-4 flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                        <h1 className="mb-2 break-words text-2xl font-bold sm:text-3xl" style={{ color: 'var(--g-on-surface)' }}>
                            {project.name}
                        </h1>
                        <p className="text-sm sm:text-base" style={{ color: 'var(--g-on-surface-variant)' }}>
                            {project.description}
                        </p>
                    </div>
                    <ProjectDeleteButton
                        projectId={project._id}
                        projectName={project.name}
                        isSubproject={!!project.parentProjectId}
                        parentProjectId={project.parentProjectId}
                        parentProjectName={project.parentProjectName}
                    />
                </div>

                {/* Project Stats */}
                <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
                    <div className="flex items-center" style={{ color: 'var(--g-accent)' }}>
                        <span className="material-symbols-outlined text-[20px] mr-2">task_alt</span>
                        <span className="font-medium">{project.openTasksCount} Open Tasks</span>
                    </div>
                    <div className="flex items-center" style={{ color: 'var(--g-error)' }}>
                        <span className="material-symbols-outlined text-[20px] mr-2">bug_report</span>
                        <span className="font-medium">{project.openBugsCount} Open Bugs</span>
                    </div>
                    <div className="flex items-center" style={{ color: 'var(--g-on-surface-variant)' }}>
                        <span className="material-symbols-outlined text-[20px] mr-2">list</span>
                        <span className="font-medium">{project.backlogCount} Backlog Items</span>
                    </div>
                </div>

                {/* Tags */}
                {project.tags && project.tags.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-4">
                        {project.tags.map((tag, index) => (
                            <span
                                key={index}
                                className="rounded-full px-3 py-1 text-sm"
                                style={{
                                    background: 'var(--oil-low)',
                                    border: '1px solid var(--gb-1)',
                                    color: 'var(--g-on-surface-variant)',
                                }}
                            >
                                {tag}
                            </span>
                        ))}
                    </div>
                )}
            </div>

            {/* Subprojects Section - Only show for parent projects */}
            {!project.parentProjectId && (
                <div className="mb-6">
                    <div className="flex items-center justify-between mb-3">
                        <h2 className="text-lg font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                            Subprojects {subprojects.length > 0 && `(${subprojects.length})`}
                        </h2>
                        <Link
                            href={`/projects/new?parent=${projectId}`}
                            className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors"
                            style={{
                                background: 'var(--g-accent)',
                                color: 'var(--g-on-primary)',
                            }}
                        >
                            <span className="material-symbols-outlined text-[18px]">add_circle</span>
                            Create Subproject
                        </Link>
                    </div>
                </div>
            )}
            
            {/* Always render ProjectDetailClient for drag and drop functionality */}
            <ProjectDetailClient 
                project={project}
                subprojects={subprojects}
                projectId={projectId}
                parentProject={parentProject}
            />

            {/* Project Tabs */}
            <ProjectTabs projectId={projectId} currentUserId={session.userId} />
        </div>
    );
}
