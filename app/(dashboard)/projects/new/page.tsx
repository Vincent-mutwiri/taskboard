import { getSession } from '@/lib/auth/session';
import { notFound, redirect } from 'next/navigation';
import { ProjectForm } from '@/components/projects/ProjectForm';
import { ProjectService } from '@/lib/services/project.service';

interface NewProjectPageProps {
    searchParams: Promise<{ parent?: string }>;
}

export default async function NewProjectPage({ searchParams }: NewProjectPageProps) {
    const session = await getSession();

    if (!session.isAuthenticated) {
        redirect('/login');
    }

    const params = await searchParams;
    const parentProjectId = params.parent;

    let parentProject = null;
    if (parentProjectId) {
        const projectService = new ProjectService();
        parentProject = await projectService.getProjectById(parentProjectId, session.userId);
        if (!parentProject) notFound();
    }

    return (
        <div className="max-w-3xl mx-auto">
            <div className="mb-8">
                <h1 className="mb-2 text-3xl font-bold text-gray-900 dark:text-white">
                    {parentProject ? `Create Subproject in ${parentProject.name}` : 'Create New Project'}
                </h1>
                <p className="text-gray-600 dark:text-gray-300">
                    {parentProject 
                        ? `Create a subproject under ${parentProject.name}`
                        : 'Set up a new project to organize your tasks and bugs'
                    }
                </p>
            </div>

            <div className="rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-gray-900/50">
                <ProjectForm parentProjectId={parentProjectId} />
            </div>
        </div>
    );
}
