import { getSession } from '@/lib/auth/session';
import { redirect, notFound } from 'next/navigation';
import Link from 'next/link';
import { RoadmapRepository } from '@/lib/db/repositories/roadmap.repository';
import { ItemRepository } from '@/lib/db/repositories/item.repository';
import { ProjectRepository } from '@/lib/db/repositories/project.repository';
import { getRoadmapProgressStats } from '@/lib/utils/roadmap-progress';
import { RoadmapDetailClient } from './RoadmapDetailClient';

interface RoadmapDetailPageProps {
    params: Promise<{ roadmapId: string }>;
}

export async function generateMetadata({ params }: RoadmapDetailPageProps) {
    const { roadmapId } = await params;
    const roadmapRepository = new RoadmapRepository();
    const roadmap = await roadmapRepository.findById(roadmapId);
    return {
        title: roadmap ? `${roadmap.title} — Roadmap` : 'Roadmap',
        description: roadmap?.description ?? 'Implementation roadmap',
    };
}

export default async function RoadmapDetailPage({ params }: RoadmapDetailPageProps) {
    const session = await getSession();
    if (!session.isAuthenticated) redirect('/login');

    const { roadmapId } = await params;
    const roadmapRepository = new RoadmapRepository();
    const itemRepository = new ItemRepository();
    const projectRepository = new ProjectRepository();

    const roadmap = await roadmapRepository.findById(roadmapId);
    if (!roadmap) notFound();

    const canAccess =
        roadmap.createdByUserId === session.userId ||
        roadmap.collaboratorUserIds.includes(session.userId);
    if (!canAccess) redirect('/roadmaps');

    const [linkedItems, allProjects] = await Promise.all([
        itemRepository.findByRoadmap(roadmapId, session.userId),
        projectRepository.findAllByOwner(session.userId),
    ]);

    const progressStats = getRoadmapProgressStats(roadmap, linkedItems);

    const projects = allProjects.map(p => ({ _id: p._id, name: p.name }));

    return (
        <div className="w-full">
            <nav
                className="mb-6 flex items-center gap-2 text-sm"
                style={{ color: 'var(--g-outline)' }}
            >
                <Link
                    href="/roadmaps"
                    className="transition-colors hover:text-[var(--g-on-surface)]"
                >
                    Roadmaps
                </Link>
                <span className="material-symbols-outlined text-[14px]">chevron_right</span>
                <span className="max-w-xs truncate" style={{ color: 'var(--g-on-surface)' }}>
                    {roadmap.title}
                </span>
            </nav>

            <RoadmapDetailClient
                roadmap={roadmap}
                progressStats={progressStats}
                linkedItems={linkedItems}
                projects={projects}
                currentUserId={session.userId}
            />
        </div>
    );
}
