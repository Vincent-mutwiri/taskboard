import { getSmtpTransporter } from './email-transport';

export async function sendEmail({
  to,
  subject,
  html,
  text,
}: {
  to: string;
  subject: string;
  html: string;
  text?: string;
}) {
  try {
    await getSmtpTransporter().sendMail({
      from: process.env.SMTP_FROM_EMAIL,
      to,
      subject,
      html,
      text,
    });
    return { success: true };
  } catch (error) {
    console.error('Email send error:', error);
    return { success: false, error };
  }
}

export async function sendAssignmentNotification({
  assigneeEmail,
  assigneeName,
  itemTitle,
  itemType,
  itemUrl,
}: {
  assigneeEmail: string;
  assigneeName: string;
  itemTitle: string;
  itemType: 'task' | 'bug';
  itemUrl: string;
}) {
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2>New ${itemType} assigned to you</h2>
      <p>Hi ${assigneeName},</p>
      <p>You have been assigned a new ${itemType}:</p>
      <div style="background: #f5f5f5; padding: 15px; border-radius: 5px; margin: 20px 0;">
        <strong>${itemTitle}</strong>
      </div>
      <p>
        <a href="${itemUrl}" style="background: #0070f3; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; display: inline-block;">
          View ${itemType}
        </a>
      </p>
    </div>
  `;

  return sendEmail({
    to: assigneeEmail,
    subject: `New ${itemType} assigned: ${itemTitle}`,
    html,
  });
}

export async function sendStatusChangeNotification({
  assigneeEmail,
  assigneeName,
  itemTitle,
  itemType,
  oldStatus,
  newStatus,
  itemUrl,
}: {
  assigneeEmail: string;
  assigneeName: string;
  itemTitle: string;
  itemType: 'task' | 'bug';
  oldStatus: string;
  newStatus: string;
  itemUrl: string;
}) {
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2>${itemType} status updated</h2>
      <p>Hi ${assigneeName},</p>
      <p>The status of your ${itemType} has changed:</p>
      <div style="background: #f5f5f5; padding: 15px; border-radius: 5px; margin: 20px 0;">
        <strong>${itemTitle}</strong><br/>
        <span style="color: #666;">${oldStatus}</span> → <span style="color: #0070f3;">${newStatus}</span>
      </div>
      <p>
        <a href="${itemUrl}" style="background: #0070f3; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; display: inline-block;">
          View ${itemType}
        </a>
      </p>
    </div>
  `;

  return sendEmail({
    to: assigneeEmail,
    subject: `${itemType} status changed: ${itemTitle}`,
    html,
  });
}
