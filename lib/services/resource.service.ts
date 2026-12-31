import { ResourceRepository } from '../db/repositories/resource.repository';
import { UploadService } from './upload.service';
import { requireOwnedProject } from '../auth/ownership';
import { ActivityService } from './activity.service';
import { Resource, CreateResourceInput, ResourceKind } from '../types/resource.types';

export class ResourceService {
    private resourceRepository: ResourceRepository;
    private uploadService: UploadService;
    private activityService: ActivityService;

    constructor() {
        this.resourceRepository = new ResourceRepository();
        this.uploadService = new UploadService();
        this.activityService = new ActivityService();
    }

    /**
     * Create a new resource with file upload
     */
    async createResource(input: CreateResourceInput, uploadedByUserId: string): Promise<Resource> {
        const projectIds = this.normalizeProjectIds(input.projectIds, input.projectId);
        await Promise.all(projectIds.map(id => requireOwnedProject(id, uploadedByUserId)));
        let fileName = input.title || 'Resource link';
        let fileType = 'text/uri-list';
        let fileSize = 0;
        let resourceUrl = input.externalUrl || '';
        let kind: ResourceKind = input.kind || 'link';

        if (input.file) {
            resourceUrl = await this.uploadService.uploadResource(input.file, uploadedByUserId);
            fileName = input.file.name;
            fileType = input.file.type || 'application/octet-stream';
            fileSize = input.file.size;
            kind = input.kind || (fileType === 'application/pdf' ? 'pdf' : 'file');
        }

        // Create resource record in database
        const resource = await this.resourceRepository.create({
            title: input.title || fileName,
            description: input.description,
            kind,
            fileName,
            fileType,
            fileSize,
            s3Url: resourceUrl,
            externalUrl: input.externalUrl,
            projectId: projectIds[0],
            projectIds,
            uploadedByUserId,
        });

        try {
            await this.activityService.record({
                type: 'resource_uploaded',
                actorUserId: uploadedByUserId,
                audienceUserIds: [uploadedByUserId],
                projectId: projectIds[0],
                resourceId: resource._id,
                title: `Resource added: ${resource.title}`,
            });
        } catch (e) {
            console.error('Activity log failed:', e);
        }

        return resource;
    }

    /**
     * Get resource by ID
     */
    async getResourceById(resourceId: string): Promise<Resource | null> {
        return await this.resourceRepository.findById(resourceId);
    }

    /**
     * Get all resources the user uploaded
     */
    async getAllResources(userId: string): Promise<Resource[]> {
        return await this.resourceRepository.findByUploader(userId);
    }

    /**
     * Get resources by project
     */
    async getResourcesByProject(projectId: string): Promise<Resource[]> {
        return await this.resourceRepository.findByProject(projectId);
    }

    /**
     * Delete a resource
     */
    async deleteResource(resourceId: string): Promise<boolean> {
        return await this.resourceRepository.delete(resourceId);
    }

    private normalizeProjectIds(projectIds?: string[], projectId?: string): string[] {
        return [...new Set([...(projectIds || []), projectId].filter((id): id is string => Boolean(id)))];
    }
}
