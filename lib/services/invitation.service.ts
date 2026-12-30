import crypto from 'crypto';
import { AllowedUserRepository } from '@/lib/db/repositories/allowed-user.repository';
import { InvitationRepository } from '@/lib/db/repositories/invitation.repository';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import { getSmtpTransporter, isSmtpConfigured } from '@/lib/email-transport';
import { getInvitationEmailTemplate, getInvitationEmailText } from '@/lib/utils/email-templates';
import { AuthorizationError, NotFoundError, ValidationError } from '@/lib/utils/errors';
import { validateEmail } from '@/lib/utils/validators';

export class InvitationService {
    private invitations = new InvitationRepository();
    private allowedUsers = new AllowedUserRepository();
    private users = new UserRepository();

    async createInvitation(input: { email: string; name: string; invitedByUserId: string }) {
        const email = validateEmail(input.email);
        const existingUser = await this.users.findByEmail(email);
        if (existingUser) {
            throw new ValidationError('A user with this email already exists');
        }

        const existingInvitation = await this.invitations.findPendingForEmail(email);
        if (existingInvitation) {
            throw new ValidationError('This email already has a pending invitation');
        }

        const token = crypto.randomBytes(32).toString('base64url');
        const tokenHash = hashInvitationToken(token);
        const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 14);

        const invitation = await this.invitations.create({
            email,
            name: input.name,
            invitedByUserId: input.invitedByUserId,
            tokenHash,
            expiresAt,
        });

        await this.allowedUsers.addEmail(email);
        await this.sendInvitationEmail(invitation._id, token, email, input.name, input.invitedByUserId);

        return invitation;
    }

    async acceptInvitationForSignup(email: string, userId: string) {
        const invitation = await this.invitations.findPendingForEmail(email);
        if (!invitation) {
            return null;
        }
        await this.invitations.updateStatus(invitation._id, 'accepted', { invitedUserId: userId });
        return invitation;
    }

    async approveUser(invitationId: string, approvedByUserId: string) {
        const approver = await this.users.findById(approvedByUserId);
        if (approver?.role !== 'admin') {
            throw new AuthorizationError('Only admins can approve users');
        }

        const invitation = await this.invitations.findById(invitationId);
        if (!invitation) {
            throw new NotFoundError('Invitation');
        }

        const user = invitation.invitedUserId
            ? await this.users.findById(invitation.invitedUserId)
            : await this.users.findByEmail(invitation.email);

        if (!user) {
            throw new ValidationError('The invited user has not signed up yet');
        }

        await this.users.updateRole(user._id, 'member', {
            approvedByUserId,
            approvedAt: new Date(),
        });

        return this.invitations.updateStatus(invitation._id, 'approved', { approvedByUserId });
    }

    private async sendInvitationEmail(
        invitationId: string,
        token: string,
        email: string,
        name: string,
        invitedByUserId: string
    ): Promise<void> {
        if (!isSmtpConfigured()) {
            console.warn('Invitation email skipped: SMTP not configured');
            return;
        }

        const inviter = await this.users.findById(invitedByUserId);
        const baseUrl = (process.env.APP_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
        const signupLink = `${baseUrl}/login?invitation=${encodeURIComponent(invitationId)}&token=${encodeURIComponent(token)}`;
        const payload = {
            recipientName: name,
            inviterName: inviter?.name ?? 'A teammate',
            signupLink,
            platformName: process.env.APP_NAME || 'Taskboard',
        };

        await getSmtpTransporter().sendMail({
            from: process.env.SMTP_FROM_EMAIL!,
            to: email,
            subject: `${payload.inviterName} invited you to ${payload.platformName}`,
            text: getInvitationEmailText(payload),
            html: getInvitationEmailTemplate(payload),
        });
    }
}

export function hashInvitationToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
}
