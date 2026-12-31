import { ProjectService } from '@/lib/services/project.service';
import { ItemRepository } from '@/lib/db/repositories/item.repository';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import type { User } from '@/lib/types/user.types';

const MAX_PROJECTS = 50;
const MAX_ITEMS_PER_USER = 30;
const DESC_PREVIEW = 200;

function trimDesc(s: string): string {
    const t = s.trim();
    if (t.length <= DESC_PREVIEW) return t;
    return `${t.slice(0, DESC_PREVIEW)}…`;
}

/**
 * Extracts technology / domain keywords from item tags and titles.
 * Returns a deduplicated list of common tech-stack signals.
 */
function extractTechSignals(tagSets: string[][]): string[] {
    const all = tagSets.flat().map(t => t.toLowerCase().trim());
    const freq = new Map<string, number>();
    for (const tag of all) {
        freq.set(tag, (freq.get(tag) ?? 0) + 1);
    }
    // Return tags that appear at least twice (signals actual usage pattern)
    return [...freq.entries()]
        .filter(([, count]) => count >= 2)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 30)
        .map(([tag]) => tag);
}

/**
 * Builds a compact context object for roadmap generation.
 * Includes: projects, team members (with workload), and tech stack signals.
 */
export async function buildRoadmapGenerationContext(
    userId: string,
    featureDescription: string
): Promise<string> {
    const projectService = new ProjectService();
    const itemRepository = new ItemRepository();
    const userRepository = new UserRepository();

    const now = new Date();

    // ── Projects ────────────────────────────────────────────────────────────────
    const allProjects = await projectService.getAllProjectsWithStats(userId);
    const projects = allProjects.slice(0, MAX_PROJECTS).map(p => ({
        id: p._id,
        name: p.name,
        description: trimDesc(p.description || ''),
        tags: p.tags?.slice(0, 12) ?? [],
        openTasksCount: p.openTasksCount,
        openBugsCount: p.openBugsCount,
    }));

    // ── Team members ────────────────────────────────────────────────────────────
    // Tasks are private, so the only workload shared with the model is the requester's own.
    const requester: User | null = await userRepository.findById(userId);
    const users = requester ? [requester] : [];

    // For each user: fetch their recent items to infer skills + calculate workload
    const teamMembers = await Promise.all(
        users.map(async (u) => {
            const items = await itemRepository.findByCreator(u._id, {
                limit: MAX_ITEMS_PER_USER,
            });

            const openCount = items.filter(i => i.status !== 'done').length;
            const recentTagSets = items.slice(0, 20).map(i => i.tags ?? []);
            const specialties = extractTechSignals(recentTagSets);

            // Infer domain keywords from recent item titles
            const recentTitles = items
                .slice(0, 10)
                .map(i => i.title)
                .join(', ');

            return {
                id: u._id,
                name: u.name,
                role: u.role ?? 'member',
                openItemCount: openCount,
                specialties,
                recentWorkSample: recentTitles || '(no recent work)',
            };
        })
    );

    // ── Tech stack signals ───────────────────────────────────────────────────────
    const allTagSets = allProjects.slice(0, MAX_PROJECTS).map(p => p.tags ?? []);
    const techStack = extractTechSignals(allTagSets);

    const payload = {
        generatedAt: now.toISOString(),
        requestingUserId: userId,
        featureDescription,
        organizationContext: {
            projectCount: allProjects.length,
            teamSize: users.length,
            techStack,
        },
        projects,
        teamMembers,
    };

    return JSON.stringify(payload);
}
