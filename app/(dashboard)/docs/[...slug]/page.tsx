import { notFound, redirect } from 'next/navigation';
import { getSession } from '@/lib/auth/session';
import { DocService } from '@/lib/services/doc.service';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import type { DocNode, DocNodeWithMeta } from '@/lib/types/doc.types';
import { DocSpaceView } from '@/components/docs/DocSpaceView';
import { DocLeafView } from '@/components/docs/DocLeafView';

// OPTIMIZATION: Enable incremental static regeneration
export const revalidate = 60; // Revalidate every 60 seconds

// OPTIMIZATION: Generate static params for common pages
export const dynamicParams = true; // Allow dynamic routes

interface PageProps {
    params: Promise<{ slug: string[] }>;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function enrichNode(
    node: DocNode,
    childCountMap: Map<string, number>,
    userMap: Map<string, string>,
): DocNodeWithMeta {
    return {
        ...node,
        childCount: childCountMap.get(node._id) ?? 0,
        updatedByName: userMap.get(node.updatedByUserId) ?? 'Unknown',
        createdByName: userMap.get(node.createdByUserId) ?? 'Unknown',
    };
}

async function buildParentOptions(
    docService: DocService,
    excludeId?: string,
): Promise<Array<{ _id: string | null; label: string; depth: number }>> {
    const allNodes = await docService.fetchAllNodesShallow();
    const childrenOf = new Map<string | null, typeof allNodes>();
    for (const n of allNodes) {
        const key = n.parentId ?? null;
        if (!childrenOf.has(key)) childrenOf.set(key, []);
        childrenOf.get(key)!.push(n);
    }
    const options: Array<{ _id: string | null; label: string; depth: number }> = [];
    function walk(parentId: string | null, depth: number) {
        if (depth > 4) return;
        const kids = (childrenOf.get(parentId) ?? []).sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
        for (const k of kids) {
            if (k._id === excludeId) continue;
            options.push({ _id: k._id, label: k.title, depth });
            walk(k._id, depth + 1);
        }
    }
    walk(null, 0);
    return options;
}

// ---------------------------------------------------------------------------
// Main page — optimized for instant rendering with minimal data fetching
// ---------------------------------------------------------------------------

export default async function DocNodePage({ params }: PageProps) {
    const session = await getSession();
    if (!session.isAuthenticated) redirect('/login');

    const { slug: slugSegments } = await params;
    if (!slugSegments?.length) notFound();

    const docService = new DocService();
    const userRepo = new UserRepository();

    await docService.ensureDefaults(session.userId);

    // OPTIMIZATION: Fetch only the current node first
    const node = await docService.resolveSlugPath(slugSegments);
    if (!node) notFound();

    // OPTIMIZATION: Parallel fetch of essential data only
    const [ancestors, directChildren] = await Promise.all([
        docService.getAncestors(node),
        docService.getChildren(node._id),
    ]);

    // OPTIMIZATION: Only fetch user data for visible nodes (not all descendants)
    const visibleUserIds = [
        ...new Set([
            node.createdByUserId, node.updatedByUserId,
            ...ancestors.flatMap(a => [a.createdByUserId, a.updatedByUserId]),
            ...directChildren.flatMap(c => [c.createdByUserId, c.updatedByUserId]),
        ]),
    ];
    const users = await userRepo.findByIds(visibleUserIds);
    const userMap = new Map(users.map(u => [u._id, u.name]));

    // OPTIMIZATION: Only count children for visible nodes
    const visibleNodeIds = [node._id, ...ancestors.map(a => a._id), ...directChildren.map(c => c._id)];
    const childCountMap = await docService.countChildrenBatch(visibleNodeIds);

    const enrichedNode = enrichNode(node, childCountMap, userMap);
    const enrichedAncestors = ancestors.map(a => enrichNode(a, childCountMap, userMap));
    const enrichedChildren = directChildren.map(c => enrichNode(c, childCountMap, userMap));

    const slugPath = slugSegments;
    const hasContent = enrichedNode.content && enrichedNode.content.trim().length > 0;
    const hasMediaContent = enrichedNode.mediaUrl && (enrichedNode.nodeType === 'image' || enrichedNode.nodeType === 'video' || enrichedNode.nodeType === 'file');
    // A node is a space if it has children, or if it's a folder-type node without content
    // Media nodes (image/video/file) should ALWAYS be treated as leaf nodes
    const isSpace = enrichedNode.childCount > 0 || (!hasContent && !hasMediaContent);

    const spaceNode = enrichedAncestors[0] ?? enrichedNode;

    // OPTIMIZATION: For leaf nodes, only fetch siblings if needed for tree rendering
    let siblingTreeNodes: DocNodeWithMeta[] = [];
    if (!isSpace && spaceNode._id !== enrichedNode._id) {
        // Fetch space descendants for tree navigation
        const spaceDesc = await docService.findDescendantsOf(spaceNode._id);
        const ids = spaceDesc.map(d => d._id);
        const counts = await docService.countChildrenBatch(ids);
        siblingTreeNodes = spaceDesc.map(d => enrichNode(d, counts, userMap));
    }

    // OPTIMIZATION: Prepare enrichedDescendants for space view
    const enrichedDescendants = isSpace 
        ? await docService.findDescendantsOf(node._id).then(async (descendants) => {
            const ids = descendants.map(d => d._id);
            const counts = await docService.countChildrenBatch(ids);
            return descendants.map(d => enrichNode(d, counts, userMap));
          })
        : [];

    // Don't build parentOptions here - let components fetch it lazily when edit panel opens
    if (isSpace) {
        return (
            <div className="w-full">
                <DocSpaceView
                    node={enrichedNode}
                    ancestors={enrichedAncestors}
                    allDescendants={enrichedDescendants}
                    children={enrichedChildren}
                    parentOptions={[]} // Will be fetched lazily
                    projects={[]}
                    slugPath={slugPath}
                />
            </div>
        );
    }

    return (
        <div className="w-full">
            <DocLeafView
                node={enrichedNode}
                ancestors={enrichedAncestors}
                allSiblingTree={siblingTreeNodes}
                spaceNode={spaceNode}
                parentOptions={[]} // Will be fetched lazily
                projects={[]}
                slugPath={slugPath}
            />
        </div>
    );
}
