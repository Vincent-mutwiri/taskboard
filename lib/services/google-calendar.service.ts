import { UserRepository } from '@/lib/db/repositories/user.repository';
import type { CreateMeetingInput, Meeting, UpdateMeetingInput } from '@/lib/types/meeting.types';
import { GoogleCalendarAuthorizationError } from '@/lib/utils/errors';
import { decryptSecret } from '@/lib/utils/secrets';
import { randomUUID } from 'crypto';

interface GoogleCalendarAttendee {
    email: string;
}

interface GoogleCalendarEvent {
    id: string;
    htmlLink?: string;
    hangoutLink?: string;
}

export class GoogleCalendarService {
    private users = new UserRepository();

    private isInvalidGrantResponse(body: string): boolean {
        try {
            const parsed = JSON.parse(body) as { error?: string };
            return parsed.error === 'invalid_grant';
        } catch {
            return body.includes('invalid_grant');
        }
    }

    private async getAccessTokenForUser(userId: string): Promise<string> {
        const user = await this.users.findById(userId);
        if (!user?.googleCalendarConnected || !user.googleCalendarRefreshToken) {
            throw new Error('Google Calendar is not connected for this user');
        }

        const refreshToken = decryptSecret(user.googleCalendarRefreshToken);
        const clientId = process.env.GOOGLE_CLIENT_ID;
        const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
        if (!clientId || !clientSecret) {
            throw new Error('Google OAuth credentials are missing');
        }

        const params = new URLSearchParams({
            client_id: clientId,
            client_secret: clientSecret,
            refresh_token: refreshToken,
            grant_type: 'refresh_token',
        });

        const res = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: params.toString(),
        });
        if (!res.ok) {
            const body = await res.text();
            if (this.isInvalidGrantResponse(body)) {
                await this.users.disconnectGoogleCalendar(userId);
                throw new GoogleCalendarAuthorizationError();
            }
            throw new Error(`Failed to refresh Google access token: ${body}`);
        }
        const data = (await res.json()) as { access_token?: string };
        if (!data.access_token) {
            throw new Error('Google access token missing in refresh response');
        }
        return data.access_token;
    }

    private toEventPayload(
        input: CreateMeetingInput | UpdateMeetingInput,
        attendeeEmails: string[],
        options?: { ensureMeetLink?: boolean }
    ): Record<string, unknown> {
        const maybeScheduledAt = input.scheduledAt ? new Date(input.scheduledAt) : undefined;
        const duration = input.duration ?? 60;
        const endAt = maybeScheduledAt
            ? new Date(maybeScheduledAt.getTime() + duration * 60 * 1000)
            : undefined;

        return {
            ...(input.title ? { summary: input.title } : {}),
            ...(input.description ? { description: input.description } : {}),
            ...(input.location ? { location: input.location } : { location: 'Google Meet (Virtual)' }),
            ...(maybeScheduledAt && endAt
                ? {
                      start: { dateTime: maybeScheduledAt.toISOString() },
                      end: { dateTime: endAt.toISOString() },
                  }
                : {}),
            ...(attendeeEmails.length > 0
                ? { attendees: attendeeEmails.map(email => ({ email } satisfies GoogleCalendarAttendee)) }
                : {}),
            ...(options?.ensureMeetLink
                ? {
                      conferenceData: {
                          createRequest: {
                              requestId: randomUUID(),
                              conferenceSolutionKey: { type: 'hangoutsMeet' },
                          },
                      },
                  }
                : {}),
        };
    }

    async createEvent(
        userId: string,
        input: CreateMeetingInput,
        attendeeEmails: string[]
    ): Promise<GoogleCalendarEvent> {
        const accessToken = await this.getAccessTokenForUser(userId);
        const body = this.toEventPayload(input, attendeeEmails, { ensureMeetLink: true });
        const res = await fetch(
            'https://www.googleapis.com/calendar/v3/calendars/primary/events?sendUpdates=all&conferenceDataVersion=1',
            {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(body),
            }
        );
        if (!res.ok) {
            const error = await res.text();
            throw new Error(`Failed to create Google Calendar event: ${error}`);
        }
        return res.json();
    }

    async updateEvent(
        userId: string,
        meeting: Meeting,
        patch: UpdateMeetingInput,
        attendeeEmails: string[]
    ): Promise<GoogleCalendarEvent> {
        if (!meeting.googleEventId) {
            throw new Error('Meeting is not linked to a Google Calendar event');
        }
        const accessToken = await this.getAccessTokenForUser(userId);
        const payload = this.toEventPayload(
            {
                ...meeting,
                ...patch,
                scheduledAt: patch.scheduledAt ?? meeting.scheduledAt,
                duration: patch.duration ?? meeting.duration,
                attendeeIds: patch.attendeeIds ?? meeting.attendeeIds,
            },
            attendeeEmails,
            { ensureMeetLink: !meeting.meetingLink }
        );
        const calendarId = encodeURIComponent(meeting.googleCalendarId ?? 'primary');
        const eventId = encodeURIComponent(meeting.googleEventId);
        const res = await fetch(
            `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events/${eventId}?sendUpdates=all&conferenceDataVersion=1`,
            {
                method: 'PATCH',
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(payload),
            }
        );
        if (!res.ok) {
            const error = await res.text();
            throw new Error(`Failed to update Google Calendar event: ${error}`);
        }
        return res.json();
    }

    async deleteEvent(userId: string, meeting: Meeting): Promise<void> {
        if (!meeting.googleEventId) {
            return;
        }
        const accessToken = await this.getAccessTokenForUser(userId);
        const calendarId = encodeURIComponent(meeting.googleCalendarId ?? 'primary');
        const eventId = encodeURIComponent(meeting.googleEventId);
        const res = await fetch(
            `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events/${eventId}?sendUpdates=all`,
            {
                method: 'DELETE',
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                },
            }
        );
        if (!res.ok && res.status !== 404) {
            const error = await res.text();
            throw new Error(`Failed to delete Google Calendar event: ${error}`);
        }
    }
}
