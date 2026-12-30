import { getSession } from '@/lib/auth/session';
import { redirect } from 'next/navigation';
import { RoadmapRepository } from '@/lib/db/repositories/roadmap.repository';
import { RoadmapsDashboard } from '@/components/roadmaps/RoadmapsDashboard';
import type { Roadmap } from '@/lib/types/roadmap.types';

export const metadata = {
    title: 'Roadmaps',
    description: 'Plan and track complex feature implementations with AI-powered roadmaps',
};

function summarizeRoadmap(roadmap: Roadmap) {
    const { phases, ...rest } = roadmap;
    const tasks = phases.flatMap(p => p.milestones.flatMap(m => m.tasks));
    const completedCount = tasks.filter(t => t.completed === true).length;
    const progress =
        tasks.length === 0 ? 0 : Math.round((completedCount / tasks.length) * 100);

    return {
        ...rest,
        progress,
        phaseCount: phases.length,
        taskCount: tasks.length,
        completedCount,
    };
}

export default async function RoadmapsPage() {
    const session = await getSession();
    if (!session.isAuthenticated) redirect('/login');

    const roadmapRepository = new RoadmapRepository();
    const roadmaps = await roadmapRepository.findByCreatorOrCollaborator(session.userId, {
        limit: 50,
    });

    const summaries = roadmaps.map(summarizeRoadmap);

    return (
        <div className="w-full">
            <RoadmapsDashboard roadmaps={summaries} />
        </div>
    );
}
