import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { ResourceService } from '@/lib/services/resource.service';
import { RESOURCE_KINDS, validateResourceFile } from '@/lib/schemas/resource.schema';
import { formatErrorResponse, AuthenticationError, ValidationError } from '@/lib/utils/errors';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';
import { parsePaginationParams, calculateSkip, createPaginationResult } from '@/lib/utils/pagination';
import { ResourceRepository } from '@/lib/db/repositories/resource.repository';
import { requireOwnedProject } from '@/lib/auth/ownership';
import { GamificationService } from '@/lib/services/gamification.service';
import { ResourceKind } from '@/lib/types/resource.types';

const resourceService = new ResourceService();
const resourceRepository = new ResourceRepository();
const gamificationService = new GamificationService();

function isResourceKind(value: string): value is ResourceKind {
    return RESOURCE_KINDS.includes(value as ResourceKind);
}

/**
 * GET /api/resources
 * List your own resources or filter by one of your projects with pagination
 */
export async function GET(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        const searchParams = request.nextUrl.searchParams;
        const projectId = searchParams.get('projectId');

        // Parse pagination params
        const { page, limit } = parsePaginationParams(searchParams);
        const skip = calculateSkip(page, limit);

        let resources;
        let total = 0;

        if (projectId) {
            await requireOwnedProject(projectId, session.userId);
            resources = await resourceRepository.findByProject(projectId, { skip, limit });
            const allResources = await resourceRepository.findByProject(projectId);
            total = allResources.length;
        } else {
            resources = await resourceRepository.findByUploader(session.userId, { skip, limit });
            const allResources = await resourceRepository.findByUploader(session.userId);
            total = allResources.length;
        }

        const result = createPaginationResult(resources, page, limit, total);
        return NextResponse.json(result);
    } catch (error) {
        console.error('Error fetching resources:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}

/**
 * POST /api/resources
 * Create a new resource with file upload or external URL
 */
export async function POST(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        await validateCsrfFromRequest(request);

        // Parse multipart form data
        const formData = await request.formData();
        const fileValue = formData.get('file');
        const file = fileValue instanceof File && fileValue.size > 0 ? fileValue : null;
        const title = (formData.get('title') as string | null)?.trim();
        const description = (formData.get('description') as string | null)?.trim();
        const kindValue = (formData.get('kind') as string | null)?.trim();
        const externalUrl = (formData.get('externalUrl') as string | null)?.trim();
        const projectId = formData.get('projectId') as string | null;
        const projectIds = [
            ...formData.getAll('projectIds').map(value => String(value)),
            projectId || '',
        ].filter(Boolean);

        if (kindValue && !isResourceKind(kindValue)) {
            throw new ValidationError('Unsupported resource type');
        }
        const kind = kindValue && isResourceKind(kindValue) ? kindValue : undefined;

        if (!file && !externalUrl) {
            throw new ValidationError('Add a file or a resource URL');
        }

        if (externalUrl) {
            try {
                new URL(externalUrl);
            } catch {
                throw new ValidationError('Enter a valid resource URL');
            }
        }

        if (file) {
            const validation = validateResourceFile(file);
            if (!validation.valid) {
                throw new ValidationError(validation.error || 'Invalid file');
            }
        }

        const resource = await resourceService.createResource(
            {
                title: title || undefined,
                description: description || undefined,
                kind,
                file: file || undefined,
                externalUrl: externalUrl || undefined,
                projectId: projectIds[0],
                projectIds,
            },
            session.userId
        );

        gamificationService.awardPoints(session.userId, 'resource_uploaded');

        return NextResponse.json({ resource }, { status: 201 });
    } catch (error) {
        console.error('Error creating resource:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
