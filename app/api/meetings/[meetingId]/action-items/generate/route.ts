import { randomUUID } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/session';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';
import {
    AppError,
    AuthenticationError,
    ValidationError,
    formatErrorResponse,
} from '@/lib/utils/errors';
import { GeminiAssistantService, isGeminiConfigured } from '@/lib/services/gemini-assistant.service';
import { MeetingService } from '@/lib/services/meeting.service';
import { MEETING_NOTES_MAX_LENGTH } from '@/lib/schemas/meeting.schema';
import type { ActionItem } from '@/lib/types/meeting.types';

const BodySchema = z.object({
    notes: z.string().max(MEETING_NOTES_MAX_LENGTH).optional(),
});

const assistantService = new GeminiAssistantService();
const meetingService = new MeetingService();

export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ meetingId: string }> }
) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        await validateCsrfFromRequest(request);

        if (!isGeminiConfigured()) {
            throw new AppError(
                'Assistant is not configured. Set GEMINI_API_KEY or GOOGLE_API_KEY in the server environment.',
                503,
                'GEMINI_NOT_CONFIGURED'
            );
        }

        const json: unknown = await request.json();
        const parsed = BodySchema.safeParse(json);
        if (!parsed.success) {
            throw new ValidationError('Invalid request body', parsed.error.flatten());
        }

        const { meetingId } = await params;
        const meeting = await meetingService.getMeetingById(meetingId);
        const notes = parsed.data.notes ?? meeting.notes ?? '';
        if (!notes.trim() && !meeting.description.trim()) {
            throw new ValidationError('Add meeting notes or an agenda before generating action items');
        }

        const existingActionItems = meeting.actionItems ?? [];
        const existingDescriptions = existingActionItems.map(item => item.description);
        const generatedDescriptions = await assistantService.generateMeetingActionItems({
            title: meeting.title,
            description: meeting.description,
            notes,
            existingActionItems: existingDescriptions,
        });

        const normalizedExisting = new Set(existingDescriptions.map(description => normalizeDescription(description)));
        const newActionItems: ActionItem[] = generatedDescriptions
            .filter(description => !normalizedExisting.has(normalizeDescription(description)))
            .map(description => ({
                _id: randomUUID(),
                description,
                completed: false,
            }));

        if (newActionItems.length === 0) {
            const updatedMeeting = notes !== (meeting.notes ?? '')
                ? await meetingService.updateMeeting(meetingId, { notes })
                : meeting;

            return NextResponse.json({
                meeting: updatedMeeting,
                generatedCount: 0,
            });
        }

        const updatedMeeting = await meetingService.updateMeeting(meetingId, {
            notes,
            actionItems: [...existingActionItems, ...newActionItems],
        });

        return NextResponse.json({
            meeting: updatedMeeting,
            generatedCount: newActionItems.length,
        });
    } catch (error) {
        console.error('Generate meeting action items error:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}

function normalizeDescription(description: string): string {
    return description.trim().replace(/\s+/g, ' ').toLowerCase();
}
