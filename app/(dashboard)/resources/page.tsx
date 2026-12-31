import { getSession } from '@/lib/auth/session';
import { redirect } from 'next/navigation';
import { ResourceService } from '@/lib/services/resource.service';
import { ProjectService } from '@/lib/services/project.service';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import { ResourceListClient } from '@/components/resources/ResourceListClient';

export const metadata = {
    title: 'Resources',
    description: 'Collect links, videos, PDFs, and files across projects',
};

export default async function ResourcesPage() {
    const session = await getSession();
    if (!session.isAuthenticated) redirect('/login');

    const resourceService = new ResourceService();
    const projectService = new ProjectService();
    const userRepository = new UserRepository();

    const [resources, projects, users] = await Promise.all([
        resourceService.getAllResources(session.userId),
        projectService.getAllProjects(session.userId),
        userRepository.findAll(),
    ]);

    const projectMap = new Map(projects.map(p => [p._id, p.name]));
    const userMap = new Map(users.map(u => [u._id, u.name]));

    const enrichedResources = resources.map(resource => ({
        ...resource,
        projectName: resource.projectId ? projectMap.get(resource.projectId) : undefined,
        projectNames: resource.projectIds
            .map(projectId => projectMap.get(projectId))
            .filter((name): name is string => Boolean(name)),
        uploaderName: userMap.get(resource.uploadedByUserId),
    }));

    return (
        <div className="w-full">
            <div className="mb-5 space-y-1 sm:mb-6">
                <h1
                    className="text-[26px] font-semibold tracking-tight md:text-[32px]"
                    style={{ color: 'var(--g-on-surface)', letterSpacing: '-0.02em' }}
                >
                    Resources
                </h1>
                <p className="text-[14px]" style={{ color: 'var(--g-on-surface-variant)' }}>
                    Links, videos, PDFs, and files across projects.
                </p>
            </div>

            <ResourceListClient initialResources={enrichedResources} projects={projects} />
        </div>
    );
}
