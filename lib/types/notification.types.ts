export type NotificationEventType = 'assigned' | 'status_changed';
/** `skipped` = preference off, self-assign, or SMTP unavailable (logged, no email sent). */
export type NotificationStatus = 'success' | 'failed' | 'skipped';

export interface NotificationLog {
    _id: string;
    userId: string;
    itemId: string;
    eventType: NotificationEventType;
    sentAt: Date;
    status: NotificationStatus;
    errorMessage?: string;
}
