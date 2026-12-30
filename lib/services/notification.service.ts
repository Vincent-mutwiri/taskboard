import { getSmtpTransporter, isSmtpConfigured } from '../email-transport';
import { NotificationRepository } from '../db/repositories/notification.repository';
import { NotificationEventType, NotificationStatus } from '../types/notification.types';
import { Item, ItemStatus } from '../types/item.types';
import { User } from '../types/user.types';
import { Project } from '../types/project.types';
import {
    getAssignmentEmailTemplate,
    getAssignmentEmailText,
    getStatusChangeEmailTemplate,
    getStatusChangeEmailText,
    formatStatus,
} from '../utils/email-templates';

/**
 * Email notification data structure.
 */
export interface EmailNotification {
    to: string;
    subject: string;
    html: string;
    text: string;
}

/**
 * Service for sending email notifications and logging notification attempts.
 * 
 * Handles:
 * - SMTP email sending via nodemailer
 * - Assignment notifications when items are assigned
 * - Status change notifications when item status updates
 * - Notification logging for audit and debugging
 * - User notification preferences (respects notification_enabled flag)
 * 
 * Configuration:
 * - Uses environment variables for SMTP settings
 * - Logs all notification attempts (success and failure)
 * - Gracefully handles failures without breaking operations
 */
export class NotificationService {
    private notificationRepository: NotificationRepository;

    constructor() {
        this.notificationRepository = new NotificationRepository();
    }

    /**
     * Sends an email using the configured SMTP transporter.
     * 
     * @param notification - Email notification data (to, subject, html)
     * @throws Error if email sending fails
     * @private
     */
    private async sendEmail(notification: EmailNotification): Promise<void> {
        try {
            await getSmtpTransporter().sendMail({
                from: process.env.SMTP_FROM_EMAIL!,
                to: notification.to,
                subject: notification.subject,
                text: notification.text,
                html: notification.html,
            });
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            throw new Error(`Failed to send email: ${errorMessage}`);
        }
    }

    /**
     * Logs a notification attempt to the database for audit and debugging.
     * Records both successful and failed notification attempts.
     * 
     * @param userId - ID of the user who should receive the notification
     * @param itemId - ID of the item the notification is about
     * @param eventType - Type of event ('assigned' or 'status_changed')
     * @param status - Outcome: sent (`success`), error (`failed`), or not sent (`skipped`)
     * @param errorMessage - Optional error message if notification failed
     */
    async logNotification(
        userId: string,
        itemId: string,
        eventType: NotificationEventType,
        status: NotificationStatus,
        errorMessage?: string
    ): Promise<void> {
        await this.notificationRepository.create({
            userId,
            itemId,
            eventType,
            status,
            errorMessage,
        });
    }

    /**
     * Sends an assignment notification email to the assignee.
     * 
     * Business rules:
     * - Checks user's notification_enabled preference before sending
     * - Includes item details, project, priority, and view link
     * - Logs all attempts (success and failure)
     * - Does not throw errors to avoid breaking the assignment operation
     * 
     * @param item - The item being assigned
     * @param assignee - User being assigned to the item
     * @param assignedBy - User who made the assignment
     * @param project - Project the item belongs to
     */
    async sendAssignmentNotification(
        item: Item,
        assignee: User,
        assignedBy: User,
        project: Project
    ): Promise<void> {
        if (assignee.suspended) {
            await this.logNotification(
                assignee._id,
                item._id,
                'assigned',
                'skipped',
                'User account is suspended'
            );
            return;
        }

        if (!assignee.notificationEnabled) {
            await this.logNotification(
                assignee._id,
                item._id,
                'assigned',
                'skipped',
                'User has email notifications disabled'
            );
            return;
        }

        if (!isSmtpConfigured()) {
            await this.logNotification(
                assignee._id,
                item._id,
                'assigned',
                'skipped',
                'SMTP is not configured'
            );
            console.warn('Assignment email skipped: SMTP not configured');
            return;
        }

        try {
            const baseUrl = (process.env.APP_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
            const viewLink = `${baseUrl}/dashboard?itemId=${item._id}`;
            const settingsLink = `${baseUrl}/settings`;

            const templatePayload = {
                assigneeName: assignee.name,
                assignedByName: assignedBy.name,
                itemTitle: item.title,
                itemType: item.type === 'task' ? 'Task' : 'Bug',
                projectName: project.name,
                priority: item.priority.charAt(0).toUpperCase() + item.priority.slice(1),
                viewLink,
                settingsLink,
            };

            const emailHtml = getAssignmentEmailTemplate(templatePayload);
            const emailText = getAssignmentEmailText(templatePayload);

            await this.sendEmail({
                to: assignee.email,
                subject: `New ${item.type === 'task' ? 'Task' : 'Bug'} Assigned: ${item.title}`,
                html: emailHtml,
                text: emailText,
            });

            await this.logNotification(
                assignee._id,
                item._id,
                'assigned',
                'success'
            );
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            await this.logNotification(
                assignee._id,
                item._id,
                'assigned',
                'failed',
                errorMessage
            );
            // Don't throw - we don't want to fail the operation if email fails
            console.error('Failed to send assignment notification:', errorMessage);
        }
    }

    /**
     * Sends a status change notification email to the assignee.
     * 
     * Business rules:
     * - Only sends if assignee is NOT the one making the change
     * - Checks user's notification_enabled preference before sending
     * - Includes item details, old/new status, project, and view link
     * - Logs all attempts (success and failure)
     * - Does not throw errors to avoid breaking the status update operation
     * 
     * @param item - The item whose status changed
     * @param assignee - User assigned to the item
     * @param oldStatus - Previous status value
     * @param newStatus - New status value
     * @param changedBy - User who made the status change
     * @param project - Project the item belongs to
     */
    async sendStatusChangeNotification(
        item: Item,
        assignee: User,
        oldStatus: ItemStatus,
        newStatus: ItemStatus,
        changedBy: User,
        project: Project
    ): Promise<void> {
        // Don't send notification if assignee is the one making the change
        if (assignee._id === changedBy._id) {
            return;
        }

        if (assignee.suspended) {
            await this.logNotification(
                assignee._id,
                item._id,
                'status_changed',
                'skipped',
                'User account is suspended'
            );
            return;
        }

        if (!assignee.notificationEnabled) {
            await this.logNotification(
                assignee._id,
                item._id,
                'status_changed',
                'skipped',
                'User has email notifications disabled'
            );
            return;
        }

        if (!isSmtpConfigured()) {
            await this.logNotification(
                assignee._id,
                item._id,
                'status_changed',
                'skipped',
                'SMTP is not configured'
            );
            console.warn('Status change email skipped: SMTP not configured');
            return;
        }

        try {
            const baseUrl = (process.env.APP_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
            const viewLink = `${baseUrl}/dashboard?itemId=${item._id}`;
            const settingsLink = `${baseUrl}/settings`;

            const templatePayload = {
                assigneeName: assignee.name,
                changedByName: changedBy.name,
                itemTitle: item.title,
                projectName: project.name,
                oldStatus: formatStatus(oldStatus),
                newStatus: formatStatus(newStatus),
                viewLink,
                settingsLink,
            };

            const emailHtml = getStatusChangeEmailTemplate(templatePayload);
            const emailText = getStatusChangeEmailText(templatePayload);

            await this.sendEmail({
                to: assignee.email,
                subject: `Status Updated: ${item.title}`,
                html: emailHtml,
                text: emailText,
            });

            await this.logNotification(
                assignee._id,
                item._id,
                'status_changed',
                'success'
            );
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            await this.logNotification(
                assignee._id,
                item._id,
                'status_changed',
                'failed',
                errorMessage
            );
            // Don't throw - we don't want to fail the operation if email fails
            console.error('Failed to send status change notification:', errorMessage);
        }
    }
}
