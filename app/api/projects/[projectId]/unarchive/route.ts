import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { ProjectService } from '@/lib/services/project.service';
import { AuthenticationError, formatErrorResponse } from '@/lib/utils/errors';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';

export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ projectId: string }> }
) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) throw new AuthenticationError();

        await validateCsrfFromRequest(request);

        const { projectId } = await params;
        const projectService = new ProjectService();
        const project = await projectService.unarchiveProject(projectId, session.userId);

        if (!project) {
            return NextResponse.json({ error: { message: 'Project not found' } }, { status: 404 });
        }

        return NextResponse.json({ project });
    } catch (error) {
        console.error('Error unarchiving project:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
