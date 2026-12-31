import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { ProjectService } from '@/lib/services/project.service';
import { CreateProjectSchema } from '@/lib/schemas/project.schema';
import { ZodError } from 'zod';
import { formatErrorResponse, AuthenticationError, ValidationError } from '@/lib/utils/errors';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';
import { parsePaginationParams, calculateSkip, createPaginationResult } from '@/lib/utils/pagination';
import { ProjectRepository } from '@/lib/db/repositories/project.repository';
import { GamificationService } from '@/lib/services/gamification.service';

const projectService = new ProjectService();
const projectRepository = new ProjectRepository();
const gamificationService = new GamificationService();

/**
 * GET /api/projects
 * 
 * Retrieves the signed-in user's projects with optional statistics and pagination.
 * 
 * Query Parameters:
 * - includeStats: If 'true', includes task/bug counts for each project
 * - page: Page number for pagination (default: 1)
 * - limit: Projects per page (default: 50, max: 100)
 * 
 * Response:
 * - 200: Paginated list of projects with metadata
 *   - If includeStats=true, each project includes openTasksCount, openBugsCount, backlogCount
 * - 401: User not authenticated
 * - 500: Server error
 * 
 * Example: GET /api/projects?includeStats=true&page=1&limit=20
 */
export async function GET(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        const searchParams = request.nextUrl.searchParams;
        const includeStats = searchParams.get('includeStats') === 'true';

        // Parse pagination params
        const { page, limit } = parsePaginationParams(searchParams);
        const skip = calculateSkip(page, limit);

        let projects;

        if (includeStats) {
            const allProjects = await projectService.getAllProjectsWithStats(session.userId);
            const total = allProjects.length;
            projects = allProjects.slice(skip, skip + limit);
            const result = createPaginationResult(projects, page, limit, total);
            return NextResponse.json({
                ...result,
                projects: result.data,
            });
        } else {
            projects = await projectRepository.findAllByOwner(session.userId, { skip, limit });
            const allProjects = await projectRepository.findAllByOwner(session.userId);
            const total = allProjects.length;
            const result = createPaginationResult(projects, page, limit, total);
            return NextResponse.json({
                ...result,
                projects: result.data,
            });
        }
    } catch (error) {
        console.error('Error fetching projects:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}

/**
 * POST /api/projects
 * 
 * Creates a new project.
 * 
 * Request Body (JSON):
 * - name: string (required, 1-100 characters)
 * - description: string (required)
 * - tags: string[] (optional)
 * 
 * Response:
 * - 201: Project created successfully with project object
 * - 400: Validation error (invalid input data)
 * - 401: User not authenticated
 * - 500: Server error
 * 
 * Example Request:
 * {
 *   "name": "Mobile App Redesign",
 *   "description": "Complete redesign of the mobile application",
 *   "tags": ["mobile", "ui", "high-priority"]
 * }
 */
export async function POST(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        await validateCsrfFromRequest(request);

        const body = await request.json();

        // Validate request body
        const validatedData = CreateProjectSchema.parse(body);

        const project = await projectService.createProject(validatedData, session.userId);

        gamificationService.awardPoints(session.userId, 'project_created');

        return NextResponse.json({ project }, { status: 201 });
    } catch (error) {
        console.error('Error creating project:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
