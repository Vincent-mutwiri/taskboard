import { getSession } from '@/lib/auth/session';
import { redirect } from 'next/navigation';
import { ProjectService } from '@/lib/services/project.service';
import Link from 'next/link';
import { ArchivedProjectsClient } from '@/components/projects/ArchivedProjectsClient';

export default async function ArchivedProjectsPage() {
    const session = await getSession();
    if (!session.isAuthenticated) {
        redirect('/login');
    }

    const projectService = new ProjectService();
    const archivedProjects = await projectService.getArchivedProjects(session.userId);

    return (
        <div>
            <div className="mb-6 flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                        Archived Projects
                    </h1>
                    <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
                        Projects that have been archived. You can restore them if needed.
                    </p>
                </div>
                <Link
                    href="/projects"
                    className="text-sm font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                >
                    Back to Projects
                </Link>
            </div>

            {archivedProjects.length === 0 ? (
                <div className="rounded-lg border border-gray-200 bg-white p-8 text-center dark:border-gray-800 dark:bg-gray-900/50">
                    <p className="text-gray-500 dark:text-gray-400">No archived projects found.</p>
                </div>
            ) : (
                <ArchivedProjectsClient projects={archivedProjects} />
            )}
        </div>
    );
}
