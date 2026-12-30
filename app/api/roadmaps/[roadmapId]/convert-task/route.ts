import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';
import { formatErrorResponse, AuthenticationError } from '@/lib/utils/errors';
import { RoadmapRepository } from '@/lib/db/repositories/roadmap.repository';
import { ItemService } from '@/lib/services/item.service';
import { TaskSuggestionService } from '@/lib/services/roadmap-task-suggestion.service';
import { ConvertTaskToItemSchema } from '@/lib/schemas/roadmap.schema';
import type { RoadmapTask } from '@/lib/types/roadmap.types';

const roadmapRepository = new RoadmapRepository();
const itemService = new ItemService();
const suggestionService = new TaskSuggestionService();

function findTask(
    roadmap: Awaited<ReturnType<RoadmapRepository['findById']>>,
    phaseId: string,
    milestoneId: string,
    taskId: string
): RoadmapTask | null {
    if (!roadmap) return null;
    for (const phase of roadmap.phases) {
        if (phase.id !== phaseId) continue;
        for (const milestone of phase.milestones) {
            if (milestone.id !== milestoneId) continue;
            for (const task of milestone.tasks) {
                if (task.id === taskId) return task;
            }
        }
    }
    return null;
}

function canAccess(roadmap: { createdByUserId: string; collaboratorUserIds: string[] }, userId: string): boolean {
    return roadmap.createdByUserId === userId || roadmap.collaboratorUserIds.includes(userId);
}

/**
 * GET /api/roadmaps/[roadmapId]/convert-task
 *
 * Returns suggested metadata for converting a roadmap task.
 */
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ roadmapId: string }> }
) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) throw new AuthenticationError();

        const { roadmapId } = await params;
        const roadmap = await roadmapRepository.findById(roadmapId);
        if (!roadmap) return NextResponse.json({ error: 'Roadmap not found' }, { status: 404 });

        if (!canAccess(roadmap, session.userId)) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const searchParams = request.nextUrl.searchParams;
        if (searchParams.get('suggest') !== 'true') {
            return NextResponse.json({ error: 'Unsupported convert-task query' }, { status: 400 });
        }

        const phaseId = searchParams.get('phaseId');
        const milestoneId = searchParams.get('milestoneId');
        const roadmapTaskId = searchParams.get('roadmapTaskId');
        const projectId = searchParams.get('projectId') ?? undefined;

        if (!phaseId || !milestoneId || !roadmapTaskId) {
            return NextResponse.json(
                { error: 'phaseId, milestoneId, and roadmapTaskId are required' },
                { status: 400 }
            );
        }

        const roadmapTask = findTask(roadmap, phaseId, milestoneId, roadmapTaskId);
        if (!roadmapTask) {
            return NextResponse.json({ error: 'Roadmap task not found' }, { status: 404 });
        }

        const suggestion = await suggestionService.suggestMetadata(roadmapTask, projectId);
        return NextResponse.json({ suggestion });
    } catch (error) {
        console.error('Error suggesting roadmap task conversion metadata:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}

/**
 * POST /api/roadmaps/[roadmapId]/convert-task
 *
 * Converts a roadmap task into a work item.
 * - Fetches AI-suggested metadata (assignee, priority, due date)
 * - Creates the work item via ItemService
 * - Updates roadmap task's linkedTaskIds
 */
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ roadmapId: string }> }
) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) throw new AuthenticationError();

        await validateCsrfFromRequest(request);

        const { roadmapId } = await params;
        const roadmap = await roadmapRepository.findById(roadmapId);
        if (!roadmap) return NextResponse.json({ error: 'Roadmap not found' }, { status: 404 });

        if (!canAccess(roadmap, session.userId)) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const body = await request.json();
        const input = ConvertTaskToItemSchema.parse(body);

        const roadmapTask = findTask(roadmap, input.phaseId, input.milestoneId, input.roadmapTaskId);
        if (!roadmapTask) {
            return NextResponse.json({ error: 'Roadmap task not found' }, { status: 404 });
        }

        // Build a rich description from the structured task fields
        const description = [
            `**Objective:** ${roadmapTask.objective}`,
            '',
            `**Implementation:**`,
            roadmapTask.implementation.map((step, i) => `${i + 1}. ${step}`).join('\n'),
            '',
            `**Test Requirements:** ${roadmapTask.testRequirements}`,
            '',
            `**Demo:** ${roadmapTask.demoDescription}`,
            '',
            `*Generated from roadmap: ${roadmap.title}*`,
        ].join('\n');

        // Get AI-suggested metadata (heuristic, fast)
        const suggestion = await suggestionService.suggestMetadata(roadmapTask, input.projectId);

        // Apply user overrides if provided
        const assigneeId = input.overrides?.assigneeId ?? suggestion.assigneeId;
        const priority = input.overrides?.priority ?? suggestion.priority;
        const dueDate = input.overrides?.dueDate
            ? new Date(input.overrides.dueDate)
            : suggestion.estimatedDueDate;

        const item = await itemService.createItem(
            {
                title: roadmapTask.title,
                description,
                type: 'task',
                status: 'todo',
                priority,
                projectId: input.projectId,
                assigneeId,
                tags: roadmapTask.tags,
                dueDate,
                roadmapId,
                roadmapTaskId: input.roadmapTaskId,
            },
            session.userId
        );

        // Update roadmap task's linkedTaskIds
        const updatedLinkedIds = [...roadmapTask.linkedTaskIds, item._id];
        await roadmapRepository.updateTaskLinkedItems(roadmapId, input.roadmapTaskId, updatedLinkedIds);
        await roadmapRepository.touchLastSyncedAt(roadmapId);

        return NextResponse.json(
            { item, suggestion, updatedLinkedTaskIds: updatedLinkedIds },
            { status: 201 }
        );
    } catch (error) {
        console.error('Error converting roadmap task:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
