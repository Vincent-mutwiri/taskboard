import { getSmtpTransporter, isSmtpConfigured } from '@/lib/email-transport';
import { escapeHtml } from '@/lib/utils/validators';

interface MeetingInvitePayload {
    to: string[];
    title: string;
    organizerName: string;
    scheduledAtIso: string;
    timeZone?: string;
    durationMinutes: number;
    meetingLink?: string;
    location?: string;
    agenda?: string;
}

export class MeetingNotificationService {
    private formatWhen(scheduledAtIso: string, timeZone?: string): string {
        const preferredTimeZone = timeZone || process.env.APP_TIME_ZONE || 'Africa/Nairobi';

        try {
            return new Intl.DateTimeFormat('en-US', {
                dateStyle: 'medium',
                timeStyle: 'short',
                timeZone: preferredTimeZone,
                timeZoneName: 'short',
            }).format(new Date(scheduledAtIso));
        } catch {
            return new Intl.DateTimeFormat('en-US', {
                dateStyle: 'medium',
                timeStyle: 'short',
                timeZone: 'Africa/Nairobi',
                timeZoneName: 'short',
            }).format(new Date(scheduledAtIso));
        }
    }

    async sendScheduledInvite(payload: MeetingInvitePayload): Promise<void> {
        const recipients = Array.from(new Set(payload.to.map(email => email.trim().toLowerCase()).filter(Boolean)));
        if (recipients.length === 0 || !isSmtpConfigured()) {
            return;
        }

        const when = this.formatWhen(payload.scheduledAtIso, payload.timeZone);
        const locationText = payload.meetingLink || payload.location || 'Google Meet (Virtual)';
        const subject = `Meeting scheduled: ${payload.title}`;
        const html = `
            <div style="font-family: Arial, sans-serif; line-height: 1.5; color: #1f2937;">
                <h2 style="margin-bottom: 8px;">New Meeting Scheduled</h2>
                <p><strong>${escapeHtml(payload.organizerName)}</strong> scheduled a meeting and invited you.</p>
                <p><strong>Title:</strong> ${escapeHtml(payload.title)}</p>
                <p><strong>When:</strong> ${escapeHtml(when)}</p>
                <p><strong>Duration:</strong> ${payload.durationMinutes} minutes</p>
                <p><strong>Location:</strong> ${escapeHtml(locationText)}</p>
                ${
                    payload.agenda
                        ? `<p><strong>Agenda:</strong><br/>${escapeHtml(payload.agenda)}</p>`
                        : ''
                }
            </div>
        `.trim();
        const text = [
            'New Meeting Scheduled',
            '',
            `${payload.organizerName} scheduled a meeting and invited you.`,
            `Title: ${payload.title}`,
            `When: ${when}`,
            `Duration: ${payload.durationMinutes} minutes`,
            `Location: ${locationText}`,
            payload.agenda ? `Agenda: ${payload.agenda}` : '',
        ]
            .filter(Boolean)
            .join('\n');

        await getSmtpTransporter().sendMail({
            from: process.env.SMTP_FROM_EMAIL!,
            to: recipients.join(','),
            subject,
            text,
            html,
        });
    }

    async sendUpdatedInvite(payload: MeetingInvitePayload): Promise<void> {
        const recipients = Array.from(new Set(payload.to.map(email => email.trim().toLowerCase()).filter(Boolean)));
        if (recipients.length === 0 || !isSmtpConfigured()) {
            return;
        }

        const when = this.formatWhen(payload.scheduledAtIso, payload.timeZone);
        const locationText = payload.meetingLink || payload.location || 'Google Meet (Virtual)';
        const subject = `Meeting updated: ${payload.title}`;
        const html = `
            <div style="font-family: Arial, sans-serif; line-height: 1.5; color: #1f2937;">
                <h2 style="margin-bottom: 8px;">Meeting Updated</h2>
                <p><strong>${escapeHtml(payload.organizerName)}</strong> updated a meeting you are invited to.</p>
                <p><strong>Title:</strong> ${escapeHtml(payload.title)}</p>
                <p><strong>When:</strong> ${escapeHtml(when)}</p>
                <p><strong>Duration:</strong> ${payload.durationMinutes} minutes</p>
                <p><strong>Location:</strong> ${escapeHtml(locationText)}</p>
                ${
                    payload.agenda
                        ? `<p><strong>Agenda:</strong><br/>${escapeHtml(payload.agenda)}</p>`
                        : ''
                }
            </div>
        `.trim();
        const text = [
            'Meeting Updated',
            '',
            `${payload.organizerName} updated a meeting you are invited to.`,
            `Title: ${payload.title}`,
            `When: ${when}`,
            `Duration: ${payload.durationMinutes} minutes`,
            `Location: ${locationText}`,
            payload.agenda ? `Agenda: ${payload.agenda}` : '',
        ]
            .filter(Boolean)
            .join('\n');

        await getSmtpTransporter().sendMail({
            from: process.env.SMTP_FROM_EMAIL!,
            to: recipients.join(','),
            subject,
            text,
            html,
        });
    }
}
