export type ResourceKind = 'link' | 'video' | 'pdf' | 'file';

export interface Resource {
    _id: string;
    title: string;
    description?: string;
    kind: ResourceKind;
    fileName: string;
    fileType: string;
    fileSize: number;
    s3Url: string;
    externalUrl?: string;
    projectId?: string;
    projectIds: string[];
    uploadedByUserId: string;
    uploadedAt: Date;
}

export interface CreateResourceInput {
    title?: string;
    description?: string;
    kind?: ResourceKind;
    file?: File;
    externalUrl?: string;
    projectId?: string;
    projectIds?: string[];
}
