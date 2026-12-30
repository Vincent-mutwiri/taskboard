import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { MeetingService } from '@/lib/services/meeting.service';
import { UpdateMeetingSchema } from '@/lib/schemas/meeting.schema';
import { formatErrorResponse, AuthenticationError, ValidationError } from '@/lib/utils/errors';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import { GoogleCalendarService } from '@/lib/services/google-calendar.service';
import { MeetingNotificationService } from '@/lib/services/meeting-notification.service';
import type { UpdateMeetingInput } from '@/lib/types/meeting.types';

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ meetingId: string }> }
) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        const { meetingId } = await params;
        const meetingService = new MeetingService();
        const meeting = await meetingService.getMeetingById(meetingId);

        return NextResponse.json({ meeting });
    } catch (error) {
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}

export async function PATCH(
    request: NextRequest,
    { params }: { params: Promise<{ meetingId: string }> }
) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        const { meetingId } = await params;
        const body = await request.json();
        const validatedData = UpdateMeetingSchema.parse(body);
        const { sendEmailInvites, ...validatedMeetingPatch } = validatedData;
        const meetingPatch: UpdateMeetingInput = { ...validatedMeetingPatch };

        const meetingService = new MeetingService();
        const existing = await meetingService.getMeetingById(meetingId);
        const calendarRelevantFields = [
            'title',
            'description',
            'scheduledAt',
            'duration',
            'location',
            'attendeeIds',
            'externalAttendeeEmails',
        ];
        const shouldSyncCalendar = calendarRelevantFields.some(field =>
            Object.prototype.hasOwnProperty.call(meetingPatch, field)
        );
        let attendeeEmailsForNotifications: string[] = [];
        let organizerNameForNotifications: string | undefined;

        if (shouldSyncCalendar) {
            const users = new UserRepository();
            const organizer = await users.findById(session.userId);
            if (!organizer?.googleCalendarConnected || !organizer.googleCalendarRefreshToken) {
                return NextResponse.json(
                    { error: { message: 'Connect Google Calendar before editing meetings' } },
                    { status: 400 }
                );
            }
            organizerNameForNotifications = organizer.name;
            const attendeeIds = meetingPatch.attendeeIds ?? existing.attendeeIds;
            const attendeeUsers = await users.findByIds(attendeeIds);
            if (attendeeUsers.length !== new Set(attendeeIds).size) {
                throw new ValidationError('Suspended users cannot be added to meetings');
            }
            const attendeeEmails = [
                ...attendeeUsers.map(user => user.email),
                ...(meetingPatch.externalAttendeeEmails ?? existing.externalAttendeeEmails ?? []),
            ];
            attendeeEmailsForNotifications = attendeeEmails;
            const calendar = new GoogleCalendarService();
            const event = await calendar.updateEvent(session.userId, existing, meetingPatch, attendeeEmails);
            meetingPatch.meetingLink = event.hangoutLink || event.htmlLink || existing.meetingLink;
            meetingPatch.syncStatus = 'synced';
            meetingPatch.syncError = undefined;
        }

        const meeting = await meetingService.updateMeeting(meetingId, meetingPatch);

        if (sendEmailInvites) {
            const users = new UserRepository();
            const organizer = await users.findById(session.userId);
            const attendeeIds = meetingPatch.attendeeIds ?? existing.attendeeIds;
            const attendeeUsers = await users.findByIds(attendeeIds);
            if (attendeeUsers.length !== new Set(attendeeIds).size) {
                throw new ValidationError('Suspended users cannot be added to meetings');
            }
            const attendeeEmails = attendeeEmailsForNotifications.length
                ? attendeeEmailsForNotifications
                : [
                      ...attendeeUsers.map(user => user.email),
                      ...(meetingPatch.externalAttendeeEmails ?? existing.externalAttendeeEmails ?? []),
                  ];

            const notifier = new MeetingNotificationService();
            try {
                await notifier.sendUpdatedInvite({
                    to: attendeeEmails,
                    title: meeting.title,
                    organizerName: organizerNameForNotifications ?? organizer?.name ?? 'Organizer',
                    scheduledAtIso: new Date(meeting.scheduledAt).toISOString(),
                    timeZone: meeting.timeZone ?? existing.timeZone,
                    durationMinutes: meeting.duration,
                    meetingLink: meeting.meetingLink,
                    location: meeting.location,
                    agenda: meeting.description,
                });
            } catch (emailError) {
                console.error('Failed to send meeting update emails:', emailError);
            }
        }

        return NextResponse.json({ meeting });
    } catch (error) {
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}

export async function DELETE(
    request: NextRequest,
    { params }: { params: Promise<{ meetingId: string }> }
) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        const { meetingId } = await params;
        const meetingService = new MeetingService();
        const meeting = await meetingService.getMeetingById(meetingId);
        const calendar = new GoogleCalendarService();
        await calendar.deleteEvent(session.userId, meeting);
        await meetingService.deleteMeeting(meetingId);

        return NextResponse.json({ success: true });
    } catch (error) {
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
