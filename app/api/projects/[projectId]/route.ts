import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { ProjectService } from '@/lib/services/project.service';
import { UpdateProjectSchema } from '@/lib/schemas/project.schema';
import { ZodError } from 'zod';
import { formatErrorResponse, AuthenticationError, NotFoundError } from '@/lib/utils/errors';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';

const projectService = new ProjectService();

/**
 * GET /api/projects/[projectId]
 * Get a specific project by ID with optional stats
 */
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ projectId: string }> }
) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        const { projectId } = await params;
        const searchParams = request.nextUrl.searchParams;
        const includeStats = searchParams.get('includeStats') === 'true';

        let project;

        if (includeStats) {
            project = await projectService.getProjectWithStats(projectId, session.userId);
        } else {
            project = await projectService.getProjectById(projectId, session.userId);
        }

        if (!project) {
            throw new NotFoundError('Project');
        }

        return NextResponse.json({ project });
    } catch (error) {
        console.error('Error fetching project:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}

/**
 * PATCH /api/projects/[projectId]
 * Update a specific project
 */
export async function PATCH(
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

        // Validate request body
        const validatedData = UpdateProjectSchema.parse(body);

        const project = await projectService.updateProject(projectId, validatedData, session.userId);

        if (!project) {
            throw new NotFoundError('Project');
        }

        return NextResponse.json({ project });
    } catch (error) {
        console.error('Error updating project:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}

/**
 * DELETE /api/projects/[projectId]
 * Delete a project with its subprojects and tasks, straight away
 */
export async function DELETE(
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
        const deleted = await projectService.deleteProject(projectId, session.userId);

        if (!deleted) {
            throw new NotFoundError('Project');
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error deleting project:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
