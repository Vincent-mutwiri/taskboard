import { DeletionRequestRepository } from '@/lib/db/repositories/deletion-request.repository';
import { ProjectRepository } from '@/lib/db/repositories/project.repository';
import { ItemRepository } from '@/lib/db/repositories/item.repository';
import { ResourceRepository } from '@/lib/db/repositories/resource.repository';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import { ActivityService } from './activity.service';
import { getSmtpTransporter, isSmtpConfigured } from '@/lib/email-transport';
import {
    getDeletionRequestCreatedEmailTemplate,
    getDeletionRequestCreatedEmailText,
    getDeletionApprovedEmailTemplate,
    getDeletionApprovedEmailText,
    getDeletionDeniedEmailTemplate,
    getDeletionDeniedEmailText,
    getProjectDeletedEmailTemplate,
    getProjectDeletedEmailText,
} from '@/lib/utils/email-templates';
import { AuthorizationError, NotFoundError, ValidationError } from '@/lib/utils/errors';
import type {
    DeletionRequest,
    CreateDeletionRequestInput,
    DeletionRequestWithDetails,
    DeletionMode,
    DeletionRequestStatus,
} from '@/lib/types/deletion-request.types';

export class DeletionRequestService {
    private deletionRequestRepo: DeletionRequestRepository;
    private projectRepo: ProjectRepository;
    private itemRepo: ItemRepository;
    private resourceRepo: ResourceRepository;
    private userRepo: UserRepository;
    private activityService: ActivityService;

    constructor() {
        this.deletionRequestRepo = new DeletionRequestRepository();
        this.projectRepo = new ProjectRepository();
        this.itemRepo = new ItemRepository();
        this.resourceRepo = new ResourceRepository();
        this.userRepo = new UserRepository();
        this.activityService = new ActivityService();
    }

    async createDeletionRequest(
        input: CreateDeletionRequestInput
    ): Promise<{ request: DeletionRequest; requiresTaskReassignment: boolean }> {
        const project = await this.projectRepo.findById(input.projectId);
        if (!project) {
            throw new NotFoundError('Project');
        }

        if (input.deletionMode === 'move_to_parent' && !project.parentProjectId) {
            throw new ValidationError('"Move to parent" is only available for subprojects');
        }

        if (input.deletionMode === 'move_to_parent' && project.parentProjectId) {
            const parent = await this.projectRepo.findById(project.parentProjectId);
            if (!parent) {
                throw new NotFoundError('Parent project');
            }
        }

        const existingPending = await this.deletionRequestRepo.findPendingByProjectId(input.projectId);
        if (existingPending) {
            throw new ValidationError('A deletion request for this project is already pending');
        }

        const taskCount = await this.itemRepo.countByProject(input.projectId, { type: 'task' });
        const bugCount = await this.itemRepo.countByProject(input.projectId, { type: 'bug' });
        const totalItems = taskCount + bugCount;

        const isSubproject = !!project.parentProjectId;
        const isEmpty = totalItems === 0;
        const requiresTaskReassignment = input.deletionMode === 'archive' && totalItems > 0;

        if (input.deletionMode === 'archive' && totalItems > 0 && !input.taskReassignmentPlan) {
            return { request: await this.deletionRequestRepo.create(input), requiresTaskReassignment: true };
        }

        const shouldAutoApprove = isSubproject && isEmpty;

        const request = await this.deletionRequestRepo.create({
            ...input,
        });

        if (shouldAutoApprove) {
            const updated = await this.deletionRequestRepo.updateStatus(request._id, 'auto_approved');

            try {
                const audienceUserIds = await this.activityService.audienceAllUserIds();
                await this.activityService.record({
                    type: 'deletion_requested',
                    actorUserId: input.requestedByUserId,
                    audienceUserIds,
                    projectId: input.projectId,
                    title: `Deletion requested (auto-approved): ${project.name}`,
                    body: `Mode: ${input.deletionMode}`,
                });
            } catch (e) {
                console.error('Activity log failed:', e);
            }

            await this.executeDeletion(updated!._id);

            try {
                const requester = await this.userRepo.findById(input.requestedByUserId);
                const admins = await this.findAdminUsers();
                const ccUsers: string[] = [];

                if (project.parentProjectId) {
                    const parent = await this.projectRepo.findById(project.parentProjectId);
                    if (parent) {
                        ccUsers.push(parent.createdByUserId);
                    }
                }

                const allRecipients = [...admins.map(a => a._id), ...ccUsers];
                const uniqueRecipients = [...new Set(allRecipients)].filter(id => id !== input.requestedByUserId);

                for (const recipientId of uniqueRecipients) {
                    await this.sendAutoApprovalNotification(recipientId, request._id, project.name, input.requestedByUserId, input.deletionMode);
                }

                if (requester) {
                    await this.sendApprovalEmailToRequester(requester.email, requester.name, project.name, 'System', input.deletionMode);
                }
            } catch (e) {
                console.error('Auto-approval notification failed:', e);
            }

            return { request: updated!, requiresTaskReassignment: false };
        }

        try {
            const audienceUserIds = await this.activityService.audienceAllUserIds();
            await this.activityService.record({
                type: 'deletion_requested',
                actorUserId: input.requestedByUserId,
                audienceUserIds,
                projectId: input.projectId,
                title: `Deletion requested: ${project.name}`,
                body: `Mode: ${input.deletionMode}. Reason: ${input.reason}`,
            });
        } catch (e) {
            console.error('Activity log failed:', e);
        }

        try {
            const admins = await this.findAdminUsers();
            const requester = await this.userRepo.findById(input.requestedByUserId);

            const ccEmails: string[] = [];
            if (project.parentProjectId) {
                const parent = await this.projectRepo.findById(project.parentProjectId);
                if (parent) {
                    const parentCreator = await this.userRepo.findById(parent.createdByUserId);
                    if (parentCreator && parentCreator.notificationEnabled) {
                        ccEmails.push(parentCreator.email);
                    }
                }
            }

            const baseUrl = (process.env.APP_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
            const reviewLink = `${baseUrl}/admin/deletion-requests`;

            for (const admin of admins) {
                if (!admin.notificationEnabled || admin.suspended) continue;
                await this.sendDeletionRequestCreatedEmail(
                    admin.email,
                    admin.name,
                    requester?.name ?? 'A team member',
                    project.name,
                    input.deletionMode,
                    input.reason,
                    reviewLink
                );
            }

            for (const email of ccEmails) {
                await this.sendDeletionRequestCreatedEmail(
                    email,
                    '',
                    requester?.name ?? 'A team member',
                    project.name,
                    input.deletionMode,
                    input.reason,
                    reviewLink
                );
            }
        } catch (e) {
            console.error('Deletion request notification failed:', e);
        }

        return { request, requiresTaskReassignment };
    }

    async approveDeletionRequest(requestId: string, adminUserId: string): Promise<DeletionRequest> {
        const admin = await this.userRepo.findById(adminUserId);
        if (admin?.role !== 'admin') {
            throw new AuthorizationError('Only admins can approve deletion requests');
        }

        const request = await this.deletionRequestRepo.findById(requestId);
        if (!request) {
            throw new NotFoundError('Deletion request');
        }

        if (request.status !== 'pending') {
            throw new ValidationError('Only pending requests can be approved');
        }

        const updated = await this.deletionRequestRepo.updateStatus(requestId, 'approved', {
            reviewedByUserId: adminUserId,
        });

        if (!updated) {
            throw new NotFoundError('Deletion request');
        }

        try {
            const audienceUserIds = await this.activityService.audienceAllUserIds();
            await this.activityService.record({
                type: 'deletion_approved',
                actorUserId: adminUserId,
                audienceUserIds,
                projectId: request.projectId,
                title: `Deletion approved: ${request.projectId}`,
                body: `Mode: ${request.deletionMode}`,
            });
        } catch (e) {
            console.error('Activity log failed:', e);
        }

        await this.executeDeletion(updated._id);

        try {
            const project = await this.projectRepo.findById(request.projectId);
            const requester = await this.userRepo.findById(request.requestedByUserId);

            if (requester && requester.notificationEnabled && !requester.suspended) {
                await this.sendApprovalEmailToRequester(
                    requester.email,
                    requester.name,
                    project?.name ?? 'Project',
                    admin.name,
                    request.deletionMode
                );
            }

            if (project) {
                await this.notifyAssigneesOfDeletion(project._id, project.name, admin.name, request.deletionMode);
            }
        } catch (e) {
            console.error('Approval notification failed:', e);
        }

        return updated;
    }

    async denyDeletionRequest(requestId: string, adminUserId: string, denialReason: string): Promise<DeletionRequest> {
        const admin = await this.userRepo.findById(adminUserId);
        if (admin?.role !== 'admin') {
            throw new AuthorizationError('Only admins can deny deletion requests');
        }

        if (!denialReason || denialReason.trim().length < 5) {
            throw new ValidationError('A meaningful denial reason is required');
        }

        const request = await this.deletionRequestRepo.findById(requestId);
        if (!request) {
            throw new NotFoundError('Deletion request');
        }

        if (request.status !== 'pending') {
            throw new ValidationError('Only pending requests can be denied');
        }

        const updated = await this.deletionRequestRepo.updateStatus(requestId, 'denied', {
            adminResponse: denialReason,
            reviewedByUserId: adminUserId,
        });

        if (!updated) {
            throw new NotFoundError('Deletion request');
        }

        try {
            const audienceUserIds = await this.activityService.audienceAllUserIds();
            await this.activityService.record({
                type: 'deletion_denied',
                actorUserId: adminUserId,
                audienceUserIds,
                projectId: request.projectId,
                title: `Deletion denied`,
                body: `Reason: ${denialReason}`,
            });
        } catch (e) {
            console.error('Activity log failed:', e);
        }

        try {
            const project = await this.projectRepo.findById(request.projectId);
            const requester = await this.userRepo.findById(request.requestedByUserId);

            if (requester && requester.notificationEnabled && !requester.suspended) {
                await this.sendDenialEmailToRequester(
                    requester.email,
                    requester.name,
                    project?.name ?? 'Project',
                    admin.name,
                    denialReason
                );
            }
        } catch (e) {
            console.error('Denial notification failed:', e);
        }

        return updated;
    }

    private async executeDeletion(requestId: string): Promise<void> {
        const request = await this.deletionRequestRepo.findById(requestId);
        if (!request) return;

        const project = await this.projectRepo.findById(request.projectId);
        if (!project) return;

        switch (request.deletionMode) {
            case 'permanent':
                await this.executePermanentDeletion(request.projectId);
                break;
            case 'archive':
                await this.executeArchival(request.projectId, request.requestedByUserId, request.taskReassignmentPlan);
                break;
            case 'move_to_parent':
                await this.executeMoveToParent(request.projectId);
                break;
        }

        await this.deletionRequestRepo.updateStatus(requestId, request.status === 'auto_approved' ? 'auto_approved' : 'approved', {
            executedAt: new Date(),
        });
    }

    private async executePermanentDeletion(projectId: string): Promise<void> {
        const subprojectIds = await this.projectRepo.findSubprojectIds(projectId);

        for (const subId of subprojectIds) {
            await this.executePermanentDeletion(subId);
        }

        const items = await this.itemRepo.findByProject(projectId);
        for (const item of items) {
            await this.itemRepo.delete(item._id);
        }

        const resources = await this.resourceRepo.findByProject(projectId);
        for (const resource of resources) {
            await this.resourceRepo.delete(resource._id);
        }

        await this.projectRepo.delete(projectId);
    }

    private async executeArchival(
        projectId: string,
        userId: string,
        taskReassignmentPlan?: DeletionRequest['taskReassignmentPlan']
    ): Promise<void> {
        if (taskReassignmentPlan?.mode === 'reassign' && taskReassignmentPlan.mappings) {
            for (const mapping of taskReassignmentPlan.mappings) {
                await this.itemRepo.update(mapping.itemId, { projectId: mapping.targetProjectId });
            }
        }

        await this.projectRepo.archive(projectId, userId);
    }

    private async executeMoveToParent(projectId: string): Promise<void> {
        const project = await this.projectRepo.findById(projectId);
        if (!project?.parentProjectId) {
            throw new ValidationError('Cannot move items to parent: project has no parent');
        }

        const parent = await this.projectRepo.findById(project.parentProjectId);
        if (!parent) {
            throw new NotFoundError('Parent project');
        }

        const items = await this.itemRepo.findByProject(projectId);
        for (const item of items) {
            await this.itemRepo.update(item._id, { projectId: project.parentProjectId });
        }

        const resources = await this.resourceRepo.findByProject(projectId);
        for (const resource of resources) {
            const existingProjectIds = resource.projectIds || [];
            const newProjectIds = [...new Set([...existingProjectIds.filter(id => id !== projectId), project.parentProjectId])];
            await this.resourceRepo.update(resource._id, {
                projectId: project.parentProjectId,
                projectIds: newProjectIds,
            });
        }

        const subprojectIds = await this.projectRepo.findSubprojectIds(projectId);
        for (const subId of subprojectIds) {
            await this.projectRepo.update(subId, { parentProjectId: project.parentProjectId });
        }

        await this.projectRepo.delete(projectId);
    }

    async getDeletionRequests(options?: {
        status?: string;
        skip?: number;
        limit?: number;
    }): Promise<{ requests: DeletionRequestWithDetails[]; total: number }> {
        let requests: DeletionRequest[];
        let total: number;

        if (options?.status && options.status !== 'all') {
            requests = await this.deletionRequestRepo.findByStatus(options.status as DeletionRequestStatus, {
                skip: options?.skip,
                limit: options?.limit,
            });
            total = await this.deletionRequestRepo.countByStatus(options.status as DeletionRequestStatus);
        } else {
            requests = await this.deletionRequestRepo.findAll({
                skip: options?.skip,
                limit: options?.limit,
            });
            total = await this.deletionRequestRepo.countAll();
        }

        const requestsWithDetails = await Promise.all(
            requests.map(request => this.enrichDeletionRequest(request))
        );

        return { requests: requestsWithDetails, total };
    }

    async getDeletionRequestById(id: string): Promise<DeletionRequestWithDetails | null> {
        const request = await this.deletionRequestRepo.findById(id);
        if (!request) return null;
        return this.enrichDeletionRequest(request);
    }

    async getPendingCount(): Promise<number> {
        return this.deletionRequestRepo.countPending();
    }

    private async enrichDeletionRequest(request: DeletionRequest): Promise<DeletionRequestWithDetails> {
        const [project, requester, reviewer] = await Promise.all([
            this.projectRepo.findById(request.projectId),
            this.userRepo.findById(request.requestedByUserId),
            request.reviewedByUserId ? this.userRepo.findById(request.reviewedByUserId) : Promise.resolve(null),
        ]);

        let parentProject: any = null;
        if (project?.parentProjectId) {
            parentProject = await this.projectRepo.findById(project.parentProjectId);
        }

        const [taskCount, bugCount] = await Promise.all([
            this.itemRepo.countByProject(request.projectId, { type: 'task' }),
            this.itemRepo.countByProject(request.projectId, { type: 'bug' }),
        ]);

        return {
            ...request,
            projectName: project?.name ?? 'Unknown Project',
            requesterName: requester?.name ?? 'Unknown User',
            requesterEmail: requester?.email ?? '',
            requesterAvatarUrl: requester?.avatarUrl,
            reviewerName: reviewer?.name,
            parentProjectId: project?.parentProjectId,
            parentProjectName: parentProject?.name,
            taskCount,
            bugCount,
        };
    }

    private async findAdminUsers() {
        const allUsers = await this.userRepo.findAllIncludingSuspended();
        return allUsers.filter(u => u.role === 'admin' && !u.suspended);
    }

    private async sendDeletionRequestCreatedEmail(
        to: string,
        recipientName: string,
        requesterName: string,
        projectName: string,
        deletionMode: DeletionMode,
        reason: string,
        reviewLink: string
    ): Promise<void> {
        if (!isSmtpConfigured()) return;

        try {
            const data = { recipientName, requesterName, projectName, deletionMode, reason, reviewLink };
            await getSmtpTransporter().sendMail({
                from: process.env.SMTP_FROM_EMAIL!,
                to,
                subject: `Deletion Request: ${projectName}`,
                text: getDeletionRequestCreatedEmailText(data),
                html: getDeletionRequestCreatedEmailTemplate(data),
            });
        } catch (e) {
            console.error('Failed to send deletion request email:', e);
        }
    }

    private async sendApprovalEmailToRequester(
        to: string,
        recipientName: string,
        projectName: string,
        approverName: string,
        deletionMode: DeletionMode
    ): Promise<void> {
        if (!isSmtpConfigured()) return;

        try {
            const data = { recipientName, projectName, deletionMode, approverName };
            await getSmtpTransporter().sendMail({
                from: process.env.SMTP_FROM_EMAIL!,
                to,
                subject: `Deletion Approved: ${projectName}`,
                text: getDeletionApprovedEmailText(data),
                html: getDeletionApprovedEmailTemplate(data),
            });
        } catch (e) {
            console.error('Failed to send approval email:', e);
        }
    }

    private async sendDenialEmailToRequester(
        to: string,
        recipientName: string,
        projectName: string,
        adminName: string,
        denialReason: string
    ): Promise<void> {
        if (!isSmtpConfigured()) return;

        try {
            const data = { recipientName, projectName, denialReason, adminName };
            await getSmtpTransporter().sendMail({
                from: process.env.SMTP_FROM_EMAIL!,
                to,
                subject: `Deletion Denied: ${projectName}`,
                text: getDeletionDeniedEmailText(data),
                html: getDeletionDeniedEmailTemplate(data),
            });
        } catch (e) {
            console.error('Failed to send denial email:', e);
        }
    }

    private async notifyAssigneesOfDeletion(
        projectId: string,
        projectName: string,
        deletedByName: string,
        deletionMode: DeletionMode
    ): Promise<void> {
        if (!isSmtpConfigured()) return;

        try {
            const items = await this.itemRepo.findByProject(projectId);
            const assigneeIds = [...new Set(items.map(i => i.assigneeId).filter((id): id is string => !!id))];
            const assignees = await this.userRepo.findByIds(assigneeIds);

            for (const assignee of assignees) {
                if (!assignee.notificationEnabled || assignee.suspended) continue;

                const data = {
                    recipientName: assignee.name,
                    projectName,
                    deletedByName,
                    deletionMode,
                };
                await getSmtpTransporter().sendMail({
                    from: process.env.SMTP_FROM_EMAIL!,
                    to: assignee.email,
                    subject: `Project Deleted: ${projectName}`,
                    text: getProjectDeletedEmailText(data),
                    html: getProjectDeletedEmailTemplate(data),
                });
            }
        } catch (e) {
            console.error('Failed to notify assignees of deletion:', e);
        }
    }

    private async sendAutoApprovalNotification(
        userId: string,
        requestId: string,
        projectName: string,
        requesterId: string,
        deletionMode: DeletionMode
    ): Promise<void> {
        const user = await this.userRepo.findById(userId);
        if (!user || !user.notificationEnabled || user.suspended) return;
        if (!isSmtpConfigured()) return;

        const requester = await this.userRepo.findById(requesterId);

        try {
            const baseUrl = (process.env.APP_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
            const data = {
                recipientName: user.name,
                requesterName: requester?.name ?? 'A team member',
                projectName,
                deletionMode,
                reason: 'Empty subproject (auto-approved)',
                reviewLink: `${baseUrl}/admin/deletion-requests`,
            };
            await getSmtpTransporter().sendMail({
                from: process.env.SMTP_FROM_EMAIL!,
                to: user.email,
                subject: `Auto-Approved Deletion: ${projectName}`,
                text: getDeletionRequestCreatedEmailText(data),
                html: getDeletionRequestCreatedEmailTemplate(data),
            });
        } catch (e) {
            console.error('Failed to send auto-approval notification:', e);
        }
    }
}
