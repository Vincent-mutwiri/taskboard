import { getSession } from '@/lib/auth/session';
import { redirect, notFound } from 'next/navigation';
import { RoadmapRepository } from '@/lib/db/repositories/roadmap.repository';
import { ItemRepository } from '@/lib/db/repositories/item.repository';
import { getRoadmapProgressStats } from '@/lib/utils/roadmap-progress';
import PrintRoadmapClient from './PrintRoadmapClient';

interface PrintRoadmapPageProps {
    params: Promise<{ roadmapId: string }>;
}

export const dynamic = 'force-dynamic';

export default async function PrintRoadmapPage({ params }: PrintRoadmapPageProps) {
    const session = await getSession();
    if (!session.isAuthenticated) redirect('/login');

    const { roadmapId } = await params;
    const roadmapRepository = new RoadmapRepository();
    const itemRepository = new ItemRepository();

    const roadmap = await roadmapRepository.findById(roadmapId);
    if (!roadmap) notFound();

    const canAccess =
        roadmap.createdByUserId === session.userId ||
        roadmap.collaboratorUserIds.includes(session.userId);
    if (!canAccess) redirect('/roadmaps');

    const linkedItems = await itemRepository.findByRoadmap(roadmapId, session.userId);
    const progressStats = getRoadmapProgressStats(roadmap, linkedItems);

    return (
        <PrintRoadmapClient
            roadmap={roadmap}
            progressStats={progressStats}
            linkedItems={linkedItems}
        />
    );
}
