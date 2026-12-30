import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { DocService } from '@/lib/services/doc.service';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import type { DocNodeWithMeta } from '@/lib/types/doc.types';

export async function GET(req: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const docService = new DocService();
        const userRepo = new UserRepository();

        await docService.ensureDefaults(session.userId);

        const spaces = await docService.getChildren(null);

        const relevantUserIds = [...new Set(spaces.flatMap(s => [s.createdByUserId, s.updatedByUserId]))];
        const [users, childCountMap] = await Promise.all([
            userRepo.findByIds(relevantUserIds),
            docService.countChildrenBatch(spaces.map(s => s._id)),
        ]);
        const userMap = new Map(users.map(u => [u._id, u.name]));

        const enrichedSpaces: DocNodeWithMeta[] = spaces.map(space => ({
            ...space,
            childCount: childCountMap.get(space._id) ?? 0,
            updatedByName: userMap.get(space.updatedByUserId) ?? 'Unknown',
            createdByName: userMap.get(space.createdByUserId) ?? 'Unknown',
        }));

        // Sort by order field
        enrichedSpaces.sort((a, b) => (a.order ?? 999) - (b.order ?? 999));

        return NextResponse.json({ spaces: enrichedSpaces });
    } catch (error) {
        console.error('Error fetching docs spaces:', error);
        return NextResponse.json(
            { error: 'Failed to fetch documentation spaces' },
            { status: 500 }
        );
    }
}
