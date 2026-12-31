import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { DocService } from '@/lib/services/doc.service';
import { ProjectRepository } from '@/lib/db/repositories/project.repository';
import { AuthenticationError, formatErrorResponse } from '@/lib/utils/errors';

/**
 * GET /api/docs/move-targets?excludeId=<nodeId>
 *
 * Folder destinations (entry points + nested parents) and projects for Move.
 * Excludes the node being moved and its descendants.
 */
export async function GET(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) throw new AuthenticationError();

        const excludeId = request.nextUrl.searchParams.get('excludeId') || undefined;
        const docService = new DocService();
        await docService.ensureDefaults(session.userId);

        const allNodes = await docService.fetchAllNodesShallow();
        const childrenOf = new Map<string | null, typeof allNodes>();
        for (const n of allNodes) {
            const key = n.parentId ?? null;
            if (!childrenOf.has(key)) childrenOf.set(key, []);
            childrenOf.get(key)!.push(n);
        }

        const excluded = new Set<string>();
        if (excludeId) {
            excluded.add(excludeId);
            const stack = [excludeId];
            while (stack.length > 0) {
                const id = stack.pop()!;
                for (const child of childrenOf.get(id) ?? []) {
                    if (!excluded.has(child._id)) {
                        excluded.add(child._id);
                        stack.push(child._id);
                    }
                }
            }
        }

        const folders: Array<{
            _id: string | null;
            label: string;
            depth: number;
            pathLabel: string;
        }> = [
            {
                _id: null,
                label: 'Docs library (top level)',
                depth: 0,
                pathLabel: 'Library root · entry point',
            },
        ];

        function walk(parentId: string | null, depth: number, parentPath: string) {
            if (depth > 8) return;
            const kids = (childrenOf.get(parentId) ?? []).sort(
                (a, b) => a.order - b.order || a.title.localeCompare(b.title)
            );
            for (const k of kids) {
                if (excluded.has(k._id)) continue;
                const pathLabel = parentPath ? `${parentPath} / ${k.title}` : k.title;
                folders.push({
                    _id: k._id,
                    label: k.title,
                    depth: depth + 1,
                    pathLabel: depth === 0 ? `${k.title} · entry point` : pathLabel,
                });
                walk(k._id, depth + 1, pathLabel);
            }
        }

        walk(null, 0, '');

        const projectRepo = new ProjectRepository();
        const projectDocs = await projectRepo.findAllByOwner(session.userId, { limit: 300 });
        const projects = projectDocs
            .map(p => ({ _id: p._id, name: p.name }))
            .sort((a, b) => a.name.localeCompare(b.name));

        return NextResponse.json({ folders, projects });
    } catch (error) {
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
