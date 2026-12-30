import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { ProjectService } from '@/lib/services/project.service';
import { formatErrorResponse, AuthenticationError, NotFoundError } from '@/lib/utils/errors';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';
import { z } from 'zod';

const projectService = new ProjectService();

const MoveProjectSchema = z.object({
    parentProjectId: z.string().nullable(),
});

/**
 * POST /api/projects/:projectId/move
 * Move a project to a new parent or make it a root project
 */
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ projectId: string }> }
) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        await validateCsrfFromRequest(request);

        const { projectId } = await params;
        const body = await request.json();

        const { parentProjectId } = MoveProjectSchema.parse(body);

        const project = await projectService.moveProject(projectId, parentProjectId, session.userId);

        if (!project) {
            throw new NotFoundError('Project');
        }

        return NextResponse.json({ project });
    } catch (error) {
        console.error('Error moving project:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
