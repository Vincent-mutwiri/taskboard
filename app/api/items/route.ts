import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { ItemService } from '@/lib/services/item.service';
import { CreateItemInput } from '@/lib/types/item.types';
import type { ItemPriority, ItemStatus } from '@/lib/types/item.types';
import { formatErrorResponse, AuthenticationError, ValidationError } from '@/lib/utils/errors';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';
import { parsePaginationParams, calculateSkip, createPaginationResult } from '@/lib/utils/pagination';
import { ItemRepository, type ItemQueryFilters } from '@/lib/db/repositories/item.repository';
import { GamificationService } from '@/lib/services/gamification.service';

const itemService = new ItemService();
const itemRepository = new ItemRepository();
const gamificationService = new GamificationService();

const STATUSES: ItemStatus[] = ['backlog', 'todo', 'in_progress', 'blocked', 'done'];
const PRIORITIES: ItemPriority[] = ['low', 'medium', 'high', 'critical'];

function parseStatus(value: string | null): ItemStatus | undefined {
    if (!value) {
        return undefined;
    }
    return STATUSES.includes(value as ItemStatus) ? (value as ItemStatus) : undefined;
}

function parsePriority(value: string | null): ItemPriority | undefined {
    if (!value) {
        return undefined;
    }
    return PRIORITIES.includes(value as ItemPriority) ? (value as ItemPriority) : undefined;
}

/**
 * GET /api/items
 *
 * Query parameters:
 * - assigneeId, projectId, type, backlog (legacy: forces status=backlog when projectId set)
 * - status, priority, q | search, tags (comma-separated), dueAfter, dueBefore (ISO dates)
 * - page, limit
 */
export async function GET(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        const searchParams = request.nextUrl.searchParams;
        const assigneeIdParam = searchParams.get('assigneeId');
        const projectId = searchParams.get('projectId');
        const type = searchParams.get('type') as 'task' | 'bug' | null;
        const backlogLegacy = searchParams.get('backlog') === 'true';

        const statusFromQuery = parseStatus(searchParams.get('status'));
        const excludeDone = searchParams.get('excludeDone') === 'true';
        const priority = parsePriority(searchParams.get('priority'));
        const q = searchParams.get('q') || searchParams.get('search') || undefined;
        const tagsRaw = searchParams.get('tags');
        const tags = tagsRaw
            ? tagsRaw
                  .split(',')
                  .map(t => t.trim())
                  .filter(Boolean)
            : undefined;
        const dueAfterStr = searchParams.get('dueAfter');
        const dueBeforeStr = searchParams.get('dueBefore');
        const dueAfter = dueAfterStr ? new Date(dueAfterStr) : undefined;
        const dueBefore = dueBeforeStr ? new Date(dueBeforeStr) : undefined;

        const { page, limit } = parsePaginationParams(searchParams);
        const skip = calculateSkip(page, limit);

        const effectiveStatus = backlogLegacy ? 'backlog' : statusFromQuery;

        const commonFilters: Omit<ItemQueryFilters, 'skip' | 'limit'> = {};
        if (type === 'task' || type === 'bug') {
            commonFilters.type = type;
        }
        if (effectiveStatus) {
            commonFilters.status = effectiveStatus;
        } else if (excludeDone) {
            commonFilters.excludeDone = true;
        }
        if (priority) {
            commonFilters.priority = priority;
        }
        if (q) {
            commonFilters.q = q;
        }
        if (tags?.length) {
            commonFilters.tags = tags;
        }
        if (dueAfter && !Number.isNaN(dueAfter.getTime())) {
            commonFilters.dueAfter = dueAfter;
        }
        if (dueBefore && !Number.isNaN(dueBefore.getTime())) {
            commonFilters.dueBefore = dueBefore;
        }

        let items;
        let total = 0;

        if (searchParams.get('assignedByOthers') === 'true') {
            commonFilters.createdByNot = session.userId;
        }

        const fetchAll = searchParams.get('all') === 'true';

        if (projectId) {
            items = await itemRepository.findByProject(projectId, {
                ...commonFilters,
                skip,
                limit,
            });
            total = await itemRepository.countByProject(projectId, commonFilters);
        } else if (fetchAll) {
            // Team-wide view: all items regardless of assignee
            items = await itemRepository.findAll({ ...commonFilters, skip, limit });
            total = await itemRepository.countAll(commonFilters);
        } else {
            const assigneeId = assigneeIdParam || session.userId;
            items = await itemRepository.findByAssignee(assigneeId, {
                ...commonFilters,
                skip,
                limit,
            });
            total = await itemRepository.countByAssignee(assigneeId, commonFilters);
        }

        const result = createPaginationResult(items, page, limit, total);
        return NextResponse.json({
            ...result,
            /** @deprecated Use `data` — alias for older clients */
            items: result.data,
        });
    } catch (error) {
        console.error('Error fetching items:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}

/**
 * POST /api/items — create item (JSON or multipart for bug images)
 */
export async function POST(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        await validateCsrfFromRequest(request);

        const contentType = request.headers.get('content-type') || '';

        let input: CreateItemInput;
        let imageFiles: File[] = [];

        if (contentType.includes('multipart/form-data')) {
            const formData = await request.formData();

            const itemDataStr = formData.get('itemData') as string;
            if (!itemDataStr) {
                throw new ValidationError('Missing item data');
            }

            input = JSON.parse(itemDataStr);

            const images = formData.getAll('images');
            imageFiles = images.filter((file): file is File => file instanceof File);
        } else {
            input = await request.json();
        }

        if (imageFiles.length > 0) {
            input.images = imageFiles;
        }

        const item = await itemService.createItem(input, session.userId);

        gamificationService.awardPoints(session.userId, 'item_created');

        return NextResponse.json({ item }, { status: 201 });
    } catch (error) {
        console.error('Error creating item:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
