import { ItemStatus } from '../types/item.types';
import { escapeHtml } from './validators';

export interface AssignmentEmailData {
    assigneeName: string;
    assignedByName: string;
    itemTitle: string;
    itemType: string;
    projectName: string;
    priority: string;
    viewLink: string;
    settingsLink: string;
}

export interface StatusChangeEmailData {
    assigneeName: string;
    changedByName: string;
    itemTitle: string;
    projectName: string;
    oldStatus: string;
    newStatus: string;
    viewLink: string;
    settingsLink: string;
}

export interface CommentNotificationEmailData {
    recipientName: string;
    commenterName: string;
    itemTitle: string;
    itemType: string;
    projectName: string;
    itemStatus: string;
    itemPriority: string;
    itemDueDate?: string;
    commentContent: string;
    recentComments: Array<{
        userName: string;
        content: string;
        createdAt: string;
    }>;
    viewLink: string;
    settingsLink: string;
}

export interface ChatMessageEmailData {
    recipientName: string;
    senderName: string;
    conversationLabel: string;
    messageBody: string;
    chatLink: string;
    settingsLink: string;
}

export interface InvitationEmailData {
    recipientName: string;
    inviterName: string;
    signupLink: string;
    platformName: string;
}

export interface DigestCommentItem {
    commenterName: string;
    content: string;
    createdAt: string;
}

export interface CommentDigestGroup {
    itemTitle: string;
    itemType: string;
    projectName: string;
    itemStatus: string;
    itemPriority: string;
    itemDueDate?: string;
    itemLink: string;
    comments: DigestCommentItem[];
}

export interface CommentDigestEmailData {
    recipientName: string;
    timeframeLabel: string;
    totalComments: number;
    groups: CommentDigestGroup[];
    pendingTasks?: Array<{
        title: string;
        projectName?: string;
        status: string;
        priority: string;
        dueDate?: string;
        itemLink: string;
    }>;
    upcomingMeetings?: Array<{
        title: string;
        scheduledAt: string;
        durationMinutes: number;
        location?: string;
        meetingLink?: string;
    }>;
    previousDayActivities?: Array<{
        title: string;
        body?: string;
        actorName?: string;
        createdAt: string;
        activityLink: string;
    }>;
    settingsLink: string;
    title?: string;
    intro?: string;
    footerNote?: string;
}

export interface DeletionRequestCreatedEmailData {
    recipientName: string;
    requesterName: string;
    projectName: string;
    deletionMode: string;
    reason: string;
    reviewLink: string;
}

export interface DeletionApprovedEmailData {
    recipientName: string;
    projectName: string;
    deletionMode: string;
    approverName: string;
}

export interface DeletionDeniedEmailData {
    recipientName: string;
    projectName: string;
    denialReason: string;
    adminName: string;
}

export interface ProjectDeletedEmailData {
    recipientName: string;
    projectName: string;
    deletedByName: string;
    deletionMode: string;
}

function h(s: string): string {
    return escapeHtml(s);
}

/**
 * Plain-text body for clients that do not render HTML.
 */
export function getAssignmentEmailText(data: AssignmentEmailData): string {
    const lines = [
        `Hi ${data.assigneeName},`,
        '',
        `${data.assignedByName} assigned a ${data.itemType} to you.`,
        '',
        data.itemTitle,
        `Project: ${data.projectName}`,
        `Priority: ${data.priority}`,
        '',
        `Open: ${data.viewLink}`,
        '',
        `Manage notifications: ${data.settingsLink}`,
    ];
    return lines.join('\n');
}

export function getStatusChangeEmailText(data: StatusChangeEmailData): string {
    const lines = [
        `Hi ${data.assigneeName},`,
        '',
        `${data.changedByName} updated the status of a work item assigned to you.`,
        '',
        data.itemTitle,
        `Project: ${data.projectName}`,
        `${data.oldStatus} → ${data.newStatus}`,
        '',
        `Open: ${data.viewLink}`,
        '',
        `Manage notifications: ${data.settingsLink}`,
    ];
    return lines.join('\n');
}

export function getCommentNotificationEmailText(data: CommentNotificationEmailData): string {
    const lines = [
        `Hi ${data.recipientName},`,
        '',
        `${data.commenterName} commented on a ${data.itemType} you're involved in.`,
        '',
        `Item: ${data.itemTitle}`,
        `Project: ${data.projectName}`,
        `Status: ${data.itemStatus}`,
        `Priority: ${data.itemPriority}`,
        ...(data.itemDueDate ? [`Due: ${data.itemDueDate}`] : []),
        '',
        `New comment:`,
        data.commentContent,
    ];

    if (data.recentComments.length > 0) {
        lines.push('', 'Recent discussion:');
        for (const comment of data.recentComments) {
            lines.push(`- ${comment.userName} (${comment.createdAt}): ${comment.content}`);
        }
    }

    lines.push('', `Open thread: ${data.viewLink}`, '', `Manage notifications: ${data.settingsLink}`);
    return lines.join('\n');
}

export function getChatMessageEmailText(data: ChatMessageEmailData): string {
    const lines = [
        `Hi ${data.recipientName},`,
        '',
        `${data.senderName} sent you a message in ${data.conversationLabel}.`,
        '',
        data.messageBody,
        '',
        `Open chat: ${data.chatLink}`,
        '',
        `Manage notifications: ${data.settingsLink}`,
    ];
    return lines.join('\n');
}

export function getInvitationEmailText(data: InvitationEmailData): string {
    return [
        `Hi ${data.recipientName},`,
        '',
        `${data.inviterName} invited you to join ${data.platformName}.`,
        '',
        'Sign in with Google to create your account:',
        data.signupLink,
        '',
        'After signup, an admin will approve your access.',
    ].join('\n');
}

export function getInvitationEmailTemplate(data: InvitationEmailData): string {
    const recipientName = h(data.recipientName);
    const inviterName = h(data.inviterName);
    const signupLink = h(data.signupLink);
    const platformName = h(data.platformName);

    return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; line-height: 1.6; color: #111827; max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: #2563eb; color: white; padding: 20px; border-radius: 8px 8px 0 0; }
        .content { background: #f9fafb; border: 1px solid #e5e7eb; border-top: none; padding: 28px; }
        .button { display: inline-block; background: #2563eb; color: white; padding: 12px 18px; border-radius: 6px; text-decoration: none; font-weight: 700; }
        .note { margin-top: 18px; color: #4b5563; font-size: 14px; }
    </style>
</head>
<body>
    <div class="header">
        <h1 style="margin: 0;">${platformName}</h1>
    </div>
    <div class="content">
        <p>Hi ${recipientName},</p>
        <p>${inviterName} invited you to join ${platformName}.</p>
        <p><a class="button" href="${signupLink}">Sign in with Google</a></p>
        <p class="note">After signup, an admin will approve your access before you can use the platform.</p>
    </div>
</body>
</html>
    `.trim();
}

export function getAssignmentEmailTemplate(data: AssignmentEmailData): string {
    const assigneeName = h(data.assigneeName);
    const assignedByName = h(data.assignedByName);
    const itemTitle = h(data.itemTitle);
    const itemType = h(data.itemType);
    const projectName = h(data.projectName);
    const priority = h(data.priority);
    const viewLink = h(data.viewLink);
    const settingsLink = h(data.settingsLink);
    return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <style>
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
            line-height: 1.6;
            color: #333;
            max-width: 600px;
            margin: 0 auto;
            padding: 20px;
        }
        .header {
            background-color: #4F46E5;
            color: white;
            padding: 20px;
            border-radius: 8px 8px 0 0;
        }
        .content {
            background-color: #f9fafb;
            padding: 30px;
            border: 1px solid #e5e7eb;
            border-top: none;
        }
        .item-details {
            background-color: white;
            padding: 20px;
            border-radius: 8px;
            margin: 20px 0;
            border-left: 4px solid #4F46E5;
        }
        .detail-row {
            margin: 10px 0;
        }
        .label {
            font-weight: 600;
            color: #6b7280;
            display: inline-block;
            width: 100px;
        }
        .value {
            color: #111827;
        }
        .button {
            display: inline-block;
            background-color: #4F46E5;
            color: white;
            padding: 12px 24px;
            text-decoration: none;
            border-radius: 6px;
            margin-top: 20px;
        }
        .footer {
            text-align: center;
            color: #6b7280;
            font-size: 14px;
            margin-top: 30px;
            padding-top: 20px;
            border-top: 1px solid #e5e7eb;
        }
    </style>
</head>
<body>
    <div class="header">
        <h1 style="margin: 0;">New Assignment</h1>
    </div>
    <div class="content">
        <p>Hi ${assigneeName},</p>
        <p>${assignedByName} has assigned a new ${itemType} to you.</p>
        
        <div class="item-details">
            <h2 style="margin-top: 0; color: #111827;">${itemTitle}</h2>
            <div class="detail-row">
                <span class="label">Type:</span>
                <span class="value">${itemType}</span>
            </div>
            <div class="detail-row">
                <span class="label">Project:</span>
                <span class="value">${projectName}</span>
            </div>
            <div class="detail-row">
                <span class="label">Priority:</span>
                <span class="value">${priority}</span>
            </div>
        </div>
        
        <a href="${viewLink}" class="button">View ${itemType}</a>
        
        <div class="footer">
            <p>You're receiving this email because you're assigned to this work item.</p>
            <p><a href="${settingsLink}">Notification settings</a></p>
        </div>
    </div>
</body>
</html>
    `.trim();
}

/**
 * Generate HTML email template for status change notifications
 */
export function getStatusChangeEmailTemplate(data: StatusChangeEmailData): string {
    const assigneeName = h(data.assigneeName);
    const changedByName = h(data.changedByName);
    const itemTitle = h(data.itemTitle);
    const projectName = h(data.projectName);
    const oldStatus = h(data.oldStatus);
    const newStatus = h(data.newStatus);
    const viewLink = h(data.viewLink);
    const settingsLink = h(data.settingsLink);
    return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <style>
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
            line-height: 1.6;
            color: #333;
            max-width: 600px;
            margin: 0 auto;
            padding: 20px;
        }
        .header {
            background-color: #059669;
            color: white;
            padding: 20px;
            border-radius: 8px 8px 0 0;
        }
        .content {
            background-color: #f9fafb;
            padding: 30px;
            border: 1px solid #e5e7eb;
            border-top: none;
        }
        .item-details {
            background-color: white;
            padding: 20px;
            border-radius: 8px;
            margin: 20px 0;
            border-left: 4px solid #059669;
        }
        .status-change {
            display: flex;
            align-items: center;
            gap: 10px;
            margin: 15px 0;
            font-size: 16px;
        }
        .status-badge {
            padding: 6px 12px;
            border-radius: 4px;
            font-weight: 600;
            text-transform: capitalize;
        }
        .status-old {
            background-color: #fef3c7;
            color: #92400e;
        }
        .status-new {
            background-color: #d1fae5;
            color: #065f46;
        }
        .arrow {
            color: #6b7280;
            font-size: 20px;
        }
        .detail-row {
            margin: 10px 0;
        }
        .label {
            font-weight: 600;
            color: #6b7280;
            display: inline-block;
            width: 100px;
        }
        .value {
            color: #111827;
        }
        .button {
            display: inline-block;
            background-color: #059669;
            color: white;
            padding: 12px 24px;
            text-decoration: none;
            border-radius: 6px;
            margin-top: 20px;
        }
        .footer {
            text-align: center;
            color: #6b7280;
            font-size: 14px;
            margin-top: 30px;
            padding-top: 20px;
            border-top: 1px solid #e5e7eb;
        }
    </style>
</head>
<body>
    <div class="header">
        <h1 style="margin: 0;">Status Update</h1>
    </div>
    <div class="content">
        <p>Hi ${assigneeName},</p>
        <p>${changedByName} has updated the status of a work item assigned to you.</p>
        
        <div class="item-details">
            <h2 style="margin-top: 0; color: #111827;">${itemTitle}</h2>
            <div class="detail-row">
                <span class="label">Project:</span>
                <span class="value">${projectName}</span>
            </div>
            
            <div class="status-change">
                <span class="status-badge status-old">${oldStatus}</span>
                <span class="arrow">→</span>
                <span class="status-badge status-new">${newStatus}</span>
            </div>
        </div>
        
        <a href="${viewLink}" class="button">View Work Item</a>
        
        <div class="footer">
            <p>You're receiving this email because you're assigned to this work item.</p>
            <p><a href="${settingsLink}">Notification settings</a></p>
        </div>
    </div>
</body>
</html>
    `.trim();
}

export function getChatMessageEmailTemplate(data: ChatMessageEmailData): string {
    const recipientName = h(data.recipientName);
    const senderName = h(data.senderName);
    const conversationLabel = h(data.conversationLabel);
    const messageBody = h(data.messageBody).replace(/\n/g, '<br />');
    const chatLink = h(data.chatLink);
    const settingsLink = h(data.settingsLink);

    return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; line-height: 1.6; color: #111827; max-width: 640px; margin: 0 auto; padding: 20px; }
        .header { background-color: #2563eb; color: white; padding: 20px; border-radius: 10px 10px 0 0; }
        .content { border: 1px solid #e5e7eb; border-top: none; background: #f8fafc; padding: 24px; }
        .message-box { background: white; border-left: 4px solid #2563eb; border-radius: 8px; padding: 16px; margin-top: 16px; }
        .message-meta { margin: 0 0 8px 0; font-size: 14px; color: #4b5563; }
        .message-body { margin: 0; color: #111827; white-space: normal; }
        .button { display: inline-block; margin-top: 18px; padding: 11px 18px; background: #2563eb; color: #ffffff !important; text-decoration: none; border-radius: 7px; font-weight: 600; }
        .footer { margin-top: 20px; border-top: 1px solid #e5e7eb; padding-top: 14px; font-size: 13px; color: #6b7280; text-align: center; }
    </style>
</head>
<body>
    <div class="header">
        <h1 style="margin: 0;">New Chat Message</h1>
    </div>
    <div class="content">
        <p>Hi ${recipientName},</p>
        <p><strong>${senderName}</strong> sent you a message in ${conversationLabel}.</p>

        <div class="message-box">
            <p class="message-meta">Message</p>
            <p class="message-body">${messageBody}</p>
        </div>

        <a href="${chatLink}" class="button">Open Chat</a>

        <div class="footer">
            <p>You're receiving this email because chat email notifications are enabled.</p>
            <p><a href="${settingsLink}">Manage notification settings</a></p>
        </div>
    </div>
</body>
</html>
`;
}

export function getCommentNotificationEmailTemplate(data: CommentNotificationEmailData): string {
    const recipientName = h(data.recipientName);
    const commenterName = h(data.commenterName);
    const itemTitle = h(data.itemTitle);
    const itemType = h(data.itemType);
    const projectName = h(data.projectName);
    const itemStatus = h(data.itemStatus);
    const itemPriority = h(data.itemPriority);
    const itemDueDate = data.itemDueDate ? h(data.itemDueDate) : '';
    const commentContent = h(data.commentContent).replace(/\n/g, '<br />');
    const viewLink = h(data.viewLink);
    const settingsLink = h(data.settingsLink);
    const recentCommentsHtml = data.recentComments
        .map((comment) => {
            const userName = h(comment.userName);
            const createdAt = h(comment.createdAt);
            const content = h(comment.content).replace(/\n/g, '<br />');
            return `
                <div class="thread-comment">
                    <p class="thread-meta"><strong>${userName}</strong> · ${createdAt}</p>
                    <p class="thread-body">${content}</p>
                </div>
            `;
        })
        .join('');

    return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; line-height: 1.6; color: #111827; max-width: 640px; margin: 0 auto; padding: 20px; }
        .header { background-color: #0284c7; color: white; padding: 20px; border-radius: 10px 10px 0 0; }
        .content { border: 1px solid #e5e7eb; border-top: none; background: #f8fafc; padding: 24px; }
        .card { background: white; border-radius: 10px; border-left: 4px solid #0284c7; padding: 16px; margin-top: 16px; }
        .comment-box { background: #f0f9ff; border-left: 4px solid #0ea5e9; border-radius: 8px; padding: 14px; margin-top: 12px; }
        .meta-grid { margin-top: 12px; font-size: 14px; color: #374151; }
        .meta-grid p { margin: 4px 0; }
        .thread { margin-top: 16px; background: #ffffff; border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px; }
        .thread-comment + .thread-comment { border-top: 1px solid #f1f5f9; margin-top: 10px; padding-top: 10px; }
        .thread-meta { margin: 0; font-size: 12px; color: #6b7280; }
        .thread-body { margin: 4px 0 0 0; font-size: 14px; color: #111827; }
        .button { display: inline-block; margin-top: 18px; padding: 11px 18px; background: #0284c7; color: #ffffff !important; text-decoration: none; border-radius: 7px; font-weight: 600; }
        .footer { margin-top: 20px; border-top: 1px solid #e5e7eb; padding-top: 14px; font-size: 13px; color: #6b7280; text-align: center; }
    </style>
</head>
<body>
    <div class="header">
        <h1 style="margin: 0;">New Comment</h1>
    </div>
    <div class="content">
        <p>Hi ${recipientName},</p>
        <p><strong>${commenterName}</strong> added a comment on a ${itemType} you're involved in.</p>

        <div class="card">
            <h2 style="margin-top: 0; font-size: 20px;">${itemTitle}</h2>
            <div class="meta-grid">
                <p><strong>Project:</strong> ${projectName}</p>
                <p><strong>Status:</strong> ${itemStatus}</p>
                <p><strong>Priority:</strong> ${itemPriority}</p>
                ${itemDueDate ? `<p><strong>Due:</strong> ${itemDueDate}</p>` : ''}
            </div>
            <div class="comment-box">
                <p style="margin: 0; font-weight: 600; color: #0c4a6e;">Latest comment</p>
                <p style="margin: 6px 0 0 0;">${commentContent}</p>
            </div>
        </div>

        ${recentCommentsHtml
            ? `<div class="thread">
                <p style="margin: 0 0 8px 0; font-weight: 600;">Recent discussion</p>
                ${recentCommentsHtml}
              </div>`
            : ''}

        <a class="button" href="${viewLink}">Open full thread</a>

        <div class="footer">
            <p>You're receiving this because you're part of this work item discussion.</p>
            <p><a href="${settingsLink}">Notification settings</a></p>
        </div>
    </div>
</body>
</html>
    `.trim();
}

export function getCommentDigestEmailText(data: CommentDigestEmailData): string {
    const intro = data.intro ?? `You have ${data.totalComments} new comment${data.totalComments === 1 ? '' : 's'} ${data.timeframeLabel}.`;
    const lines = [
        `Hi ${data.recipientName},`,
        '',
        intro,
        '',
    ];

    for (const group of data.groups) {
        lines.push(`${group.itemTitle} (${group.itemType})`);
        lines.push(`Project: ${group.projectName}`);
        lines.push(`Status: ${group.itemStatus} | Priority: ${group.itemPriority}${group.itemDueDate ? ` | Due: ${group.itemDueDate}` : ''}`);
        for (const comment of group.comments) {
            lines.push(`- ${comment.commenterName} (${comment.createdAt}): ${comment.content}`);
        }
        lines.push(`Open thread: ${group.itemLink}`);
        lines.push('');
    }

    if (data.pendingTasks && data.pendingTasks.length > 0) {
        lines.push('Pending tasks:');
        for (const task of data.pendingTasks) {
            lines.push(`- ${task.title} (${task.status}, ${task.priority}${task.dueDate ? `, due ${task.dueDate}` : ''})`);
            if (task.projectName) {
                lines.push(`  Project: ${task.projectName}`);
            }
            lines.push(`  Open: ${task.itemLink}`);
        }
        lines.push('');
    }

    if (data.upcomingMeetings && data.upcomingMeetings.length > 0) {
        lines.push('Upcoming meetings:');
        for (const meeting of data.upcomingMeetings) {
            lines.push(`- ${meeting.title} at ${meeting.scheduledAt} (${meeting.durationMinutes} min)`);
            if (meeting.location) {
                lines.push(`  Location: ${meeting.location}`);
            }
            if (meeting.meetingLink) {
                lines.push(`  Link: ${meeting.meetingLink}`);
            }
        }
        lines.push('');
    }

    if (data.previousDayActivities && data.previousDayActivities.length > 0) {
        lines.push("Yesterday's activity:");
        for (const activity of data.previousDayActivities) {
            lines.push(`- ${activity.createdAt}: ${activity.actorName ? `${activity.actorName} - ` : ''}${activity.title}`);
            if (activity.body) {
                lines.push(`  ${activity.body}`);
            }
            lines.push(`  Open: ${activity.activityLink}`);
        }
        lines.push('');
    }

    lines.push(`Manage notifications: ${data.settingsLink}`);
    return lines.join('\n');
}

export function getCommentDigestEmailTemplate(data: CommentDigestEmailData): string {
    const recipientName = h(data.recipientName);
    const title = h(data.title ?? 'Comment Digest');
    const intro = h(data.intro ?? `You have ${data.totalComments} new comment${data.totalComments === 1 ? '' : 's'} ${data.timeframeLabel}.`);
    const timeframeLabel = h(data.timeframeLabel);
    const settingsLink = h(data.settingsLink);
    const footerNote = h(data.footerNote ?? "You are receiving this because you're involved in these work item discussions.");
    const pendingTasksHtml = (data.pendingTasks ?? [])
        .map((task) => `
            <div class="summary-row">
                <p class="summary-title">${h(task.title)}</p>
                <p class="summary-meta">${h(task.status)} · ${h(task.priority)}${task.dueDate ? ` · Due ${h(task.dueDate)}` : ''}${task.projectName ? ` · ${h(task.projectName)}` : ''}</p>
                <a class="thread-link" href="${h(task.itemLink)}">Open task</a>
            </div>
        `)
        .join('');
    const upcomingMeetingsHtml = (data.upcomingMeetings ?? [])
        .map((meeting) => `
            <div class="summary-row">
                <p class="summary-title">${h(meeting.title)}</p>
                <p class="summary-meta">${h(meeting.scheduledAt)} · ${meeting.durationMinutes} min${meeting.location ? ` · ${h(meeting.location)}` : ''}</p>
                ${meeting.meetingLink ? `<a class="thread-link" href="${h(meeting.meetingLink)}">Join meeting</a>` : ''}
            </div>
        `)
        .join('');
    const previousDayActivitiesHtml = (data.previousDayActivities ?? [])
        .map((activity) => `
            <div class="summary-row">
                <p class="summary-title">${activity.actorName ? `${h(activity.actorName)} - ` : ''}${h(activity.title)}</p>
                <p class="summary-meta">${h(activity.createdAt)}${activity.body ? ` · ${h(activity.body)}` : ''}</p>
                <a class="thread-link" href="${h(activity.activityLink)}">Open activity</a>
            </div>
        `)
        .join('');
    const groupsHtml = data.groups
        .map((group) => {
            const itemTitle = h(group.itemTitle);
            const itemType = h(group.itemType);
            const projectName = h(group.projectName);
            const itemStatus = h(group.itemStatus);
            const itemPriority = h(group.itemPriority);
            const itemDueDate = group.itemDueDate ? h(group.itemDueDate) : '';
            const itemLink = h(group.itemLink);
            const commentsHtml = group.comments
                .map((comment) => `
                    <div class="comment">
                        <p class="comment-meta"><strong>${h(comment.commenterName)}</strong> · ${h(comment.createdAt)}</p>
                        <p class="comment-body">${h(comment.content).replace(/\n/g, '<br />')}</p>
                    </div>
                `)
                .join('');

            return `
                <section class="item-block">
                    <h3>${itemTitle}</h3>
                    <p class="meta">${itemType} · ${projectName}</p>
                    <p class="meta">Status: ${itemStatus} · Priority: ${itemPriority}${itemDueDate ? ` · Due: ${itemDueDate}` : ''}</p>
                    <div class="comments">${commentsHtml}</div>
                    <a class="thread-link" href="${itemLink}">Open thread</a>
                </section>
            `;
        })
        .join('');

    return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #111827; max-width: 680px; margin: 0 auto; padding: 20px; line-height: 1.55; }
        .header { background: #0f766e; color: #fff; border-radius: 10px 10px 0 0; padding: 20px; }
        .content { border: 1px solid #e5e7eb; border-top: none; background: #f8fafc; padding: 20px; }
        .item-block { background: #fff; border: 1px solid #e5e7eb; border-radius: 10px; padding: 14px; margin-top: 14px; }
        .summary-block { background: #ecfeff; border: 1px solid #a5f3fc; border-radius: 10px; padding: 14px; margin-top: 14px; }
        .summary-block h3 { margin: 0 0 8px 0; font-size: 16px; color: #155e75; }
        .summary-row + .summary-row { border-top: 1px solid #cffafe; margin-top: 8px; padding-top: 8px; }
        .summary-title { margin: 0; font-size: 14px; font-weight: 600; color: #0f172a; }
        .summary-meta { margin: 2px 0 0 0; font-size: 12px; color: #334155; }
        .item-block h3 { margin: 0 0 2px 0; font-size: 17px; }
        .meta { margin: 2px 0; font-size: 13px; color: #475569; }
        .comments { margin-top: 10px; border-top: 1px solid #f1f5f9; padding-top: 10px; }
        .comment + .comment { border-top: 1px solid #f8fafc; margin-top: 10px; padding-top: 10px; }
        .comment-meta { margin: 0; color: #64748b; font-size: 12px; }
        .comment-body { margin: 4px 0 0 0; font-size: 14px; color: #0f172a; }
        .thread-link { display: inline-block; margin-top: 10px; color: #0f766e; text-decoration: none; font-weight: 600; }
        .footer { margin-top: 20px; border-top: 1px solid #e5e7eb; padding-top: 12px; font-size: 13px; color: #64748b; text-align: center; }
    </style>
</head>
<body>
    <div class="header">
        <h1 style="margin: 0;">${title}</h1>
    </div>
    <div class="content">
        <p>Hi ${recipientName},</p>
        <p>${data.intro ? intro : `You have <strong>${data.totalComments}</strong> new comment${data.totalComments === 1 ? '' : 's'} ${timeframeLabel}.`}</p>
        ${pendingTasksHtml
            ? `<section class="summary-block">
                <h3>Pending tasks</h3>
                ${pendingTasksHtml}
              </section>`
            : ''}
        ${upcomingMeetingsHtml
            ? `<section class="summary-block">
                <h3>Upcoming meetings</h3>
                ${upcomingMeetingsHtml}
              </section>`
            : ''}
        ${previousDayActivitiesHtml
            ? `<section class="summary-block">
                <h3>Yesterday's activity</h3>
                ${previousDayActivitiesHtml}
              </section>`
            : ''}
        ${groupsHtml}
        <div class="footer">
            <p>${footerNote}</p>
            <p><a href="${settingsLink}">Notification settings</a></p>
        </div>
    </div>
</body>
</html>
    `.trim();
}

export function getDeletionRequestCreatedEmailText(data: DeletionRequestCreatedEmailData): string {
    return [
        `Hi ${data.recipientName},`,
        '',
        `${data.requesterName} has requested deletion of the project "${data.projectName}".`,
        '',
        `Deletion mode: ${data.deletionMode}`,
        `Reason: ${data.reason}`,
        '',
        `Review this request: ${data.reviewLink}`,
    ].join('\n');
}

export function getDeletionRequestCreatedEmailTemplate(data: DeletionRequestCreatedEmailData): string {
    const recipientName = h(data.recipientName);
    const requesterName = h(data.requesterName);
    const projectName = h(data.projectName);
    const deletionMode = h(data.deletionMode);
    const reason = h(data.reason);
    const reviewLink = h(data.reviewLink);

    return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; line-height: 1.6; color: #111827; max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #dc2626; color: white; padding: 20px; border-radius: 8px 8px 0 0; }
        .content { background-color: #f9fafb; border: 1px solid #e5e7eb; border-top: none; padding: 28px; }
        .details { background-color: white; padding: 16px; border-radius: 8px; margin: 16px 0; border-left: 4px solid #dc2626; }
        .detail-row { margin: 8px 0; }
        .label { font-weight: 600; color: #6b7280; }
        .button { display: inline-block; background-color: #dc2626; color: white; padding: 12px 18px; border-radius: 6px; text-decoration: none; font-weight: 700; }
    </style>
</head>
<body>
    <div class="header">
        <h1 style="margin: 0;">Deletion Request</h1>
    </div>
    <div class="content">
        <p>Hi ${recipientName},</p>
        <p><strong>${requesterName}</strong> has requested deletion of the project <strong>${projectName}</strong>.</p>
        <div class="details">
            <div class="detail-row"><span class="label">Deletion mode:</span> ${deletionMode}</div>
            <div class="detail-row"><span class="label">Reason:</span> ${reason}</div>
        </div>
        <a href="${reviewLink}" class="button">Review Request</a>
    </div>
</body>
</html>
    `.trim();
}

export function getDeletionApprovedEmailText(data: DeletionApprovedEmailData): string {
    return [
        `Hi ${data.recipientName},`,
        '',
        `Your deletion request for "${data.projectName}" has been approved by ${data.approverName}.`,
        '',
        `Deletion mode: ${data.deletionMode}`,
        '',
        'The deletion has been executed.',
    ].join('\n');
}

export function getDeletionApprovedEmailTemplate(data: DeletionApprovedEmailData): string {
    const recipientName = h(data.recipientName);
    const projectName = h(data.projectName);
    const deletionMode = h(data.deletionMode);
    const approverName = h(data.approverName);

    return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; line-height: 1.6; color: #111827; max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #16a34a; color: white; padding: 20px; border-radius: 8px 8px 0 0; }
        .content { background-color: #f9fafb; border: 1px solid #e5e7eb; border-top: none; padding: 28px; }
        .details { background-color: white; padding: 16px; border-radius: 8px; margin: 16px 0; border-left: 4px solid #16a34a; }
    </style>
</head>
<body>
    <div class="header">
        <h1 style="margin: 0;">Deletion Approved</h1>
    </div>
    <div class="content">
        <p>Hi ${recipientName},</p>
        <p>Your deletion request for <strong>${projectName}</strong> has been approved by <strong>${approverName}</strong>.</p>
        <div class="details">
            <p><strong>Deletion mode:</strong> ${deletionMode}</p>
        </div>
        <p>The deletion has been executed.</p>
    </div>
</body>
</html>
    `.trim();
}

export function getDeletionDeniedEmailText(data: DeletionDeniedEmailData): string {
    return [
        `Hi ${data.recipientName},`,
        '',
        `Your deletion request for "${data.projectName}" has been denied by ${data.adminName}.`,
        '',
        `Reason: ${data.denialReason}`,
    ].join('\n');
}

export function getDeletionDeniedEmailTemplate(data: DeletionDeniedEmailData): string {
    const recipientName = h(data.recipientName);
    const projectName = h(data.projectName);
    const denialReason = h(data.denialReason);
    const adminName = h(data.adminName);

    return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; line-height: 1.6; color: #111827; max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #d97706; color: white; padding: 20px; border-radius: 8px 8px 0 0; }
        .content { background-color: #f9fafb; border: 1px solid #e5e7eb; border-top: none; padding: 28px; }
        .reason-box { background-color: white; padding: 16px; border-radius: 8px; margin: 16px 0; border-left: 4px solid #d97706; }
    </style>
</head>
<body>
    <div class="header">
        <h1 style="margin: 0;">Deletion Denied</h1>
    </div>
    <div class="content">
        <p>Hi ${recipientName},</p>
        <p>Your deletion request for <strong>${projectName}</strong> has been denied by <strong>${adminName}</strong>.</p>
        <div class="reason-box">
            <p style="margin-top: 0;"><strong>Reason:</strong></p>
            <p>${denialReason}</p>
        </div>
    </div>
</body>
</html>
    `.trim();
}

export function getProjectDeletedEmailText(data: ProjectDeletedEmailData): string {
    return [
        `Hi ${data.recipientName},`,
        '',
        `The project "${data.projectName}" that you had assigned work in has been deleted by ${data.deletedByName}.`,
        '',
        `Deletion mode: ${data.deletionMode}`,
    ].join('\n');
}

export function getProjectDeletedEmailTemplate(data: ProjectDeletedEmailData): string {
    const recipientName = h(data.recipientName);
    const projectName = h(data.projectName);
    const deletedByName = h(data.deletedByName);
    const deletionMode = h(data.deletionMode);

    return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; line-height: 1.6; color: #111827; max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #7c3aed; color: white; padding: 20px; border-radius: 8px 8px 0 0; }
        .content { background-color: #f9fafb; border: 1px solid #e5e7eb; border-top: none; padding: 28px; }
        .details { background-color: white; padding: 16px; border-radius: 8px; margin: 16px 0; border-left: 4px solid #7c3aed; }
    </style>
</head>
<body>
    <div class="header">
        <h1 style="margin: 0;">Project Deleted</h1>
    </div>
    <div class="content">
        <p>Hi ${recipientName},</p>
        <p>The project <strong>${projectName}</strong> that you had assigned work in has been deleted by <strong>${deletedByName}</strong>.</p>
        <div class="details">
            <p><strong>Deletion mode:</strong> ${deletionMode}</p>
        </div>
    </div>
</body>
</html>
    `.trim();
}

/**
 * Format status for display in emails
 */
export function formatStatus(status: ItemStatus): string {
    const statusMap: Record<ItemStatus, string> = {
        backlog: 'Backlog',
        todo: 'To Do',
        in_progress: 'In Progress',
        blocked: 'Blocked',
        done: 'Done',
    };
    return statusMap[status] || status;
}
