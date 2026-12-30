import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { MeetingService } from '@/lib/services/meeting.service';
import { CreateMeetingSchema } from '@/lib/schemas/meeting.schema';
import { formatErrorResponse, AuthenticationError, ValidationError } from '@/lib/utils/errors';
import { GamificationService } from '@/lib/services/gamification.service';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import { GoogleCalendarService } from '@/lib/services/google-calendar.service';
import { MeetingNotificationService } from '@/lib/services/meeting-notification.service';

export async function GET() {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        const meetingService = new MeetingService();
        const { meetings } = await meetingService.getAllMeetings();

        return NextResponse.json({ meetings });
    } catch (error) {
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}

export async function POST(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        const body = await request.json();
        const validatedData = CreateMeetingSchema.parse(body);
        const { sendEmailInvites, ...meetingInput } = validatedData;
        const users = new UserRepository();
        const organizer = await users.findById(session.userId);
        if (!organizer?.googleCalendarConnected || !organizer.googleCalendarRefreshToken) {
            return NextResponse.json(
                { error: { message: 'Connect Google Calendar before scheduling meetings' } },
                { status: 400 }
            );
        }

        const attendeeUsers = await users.findByIds(meetingInput.attendeeIds);
        if (attendeeUsers.length !== new Set(meetingInput.attendeeIds).size) {
            throw new ValidationError('Suspended users cannot be added to meetings');
        }
        const attendeeEmails = [
            ...attendeeUsers.map(user => user.email),
            ...(meetingInput.externalAttendeeEmails ?? []),
        ];
        const calendar = new GoogleCalendarService();
        const event = await calendar.createEvent(session.userId, meetingInput, attendeeEmails);

        const meetingService = new MeetingService();
        const meeting = await meetingService.createMeeting(
            {
                ...meetingInput,
                meetingLink: event.hangoutLink || event.htmlLink || meetingInput.meetingLink,
                googleEventId: event.id,
                googleCalendarId: 'primary',
                syncStatus: 'synced',
                syncError: undefined,
            },
            session.userId
        );

        const gamification = new GamificationService();
        // Organizer earns organizing points; each attendee earns attendance points
        gamification.awardPoints(session.userId, 'meeting_organized');
        for (const attendeeId of meeting.attendeeIds) {
            if (attendeeId !== session.userId) {
                gamification.awardPoints(attendeeId, 'meeting_attended');
            }
        }

        if (sendEmailInvites && organizer) {
            const notifier = new MeetingNotificationService();
            try {
                await notifier.sendScheduledInvite({
                    to: attendeeEmails,
                    title: meeting.title,
                    organizerName: organizer.name,
                    scheduledAtIso: new Date(meeting.scheduledAt).toISOString(),
                    timeZone: meetingInput.timeZone,
                    durationMinutes: meeting.duration,
                    meetingLink: meeting.meetingLink,
                    location: meeting.location,
                    agenda: meeting.description,
                });
            } catch (emailError) {
                console.error('Failed to send meeting invite emails:', emailError);
            }
        }

        return NextResponse.json({ meeting }, { status: 201 });
    } catch (error) {
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
