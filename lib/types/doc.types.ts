// ---------------------------------------------------------------------------
// DocNode — unified doc-tree node
// ---------------------------------------------------------------------------

export type DocNodeType = 'section' | 'page' | 'api' | 'component' | 'image' | 'video' | 'file';
export type DocNodeStatus = 'stable' | 'beta' | 'deprecated';

export interface DocNode {
    _id: string;
    title: string;
    slug: string;
    /** null = top-level section */
    parentId: string | null;
    /** Visual/semantic node type */
    nodeType?: DocNodeType;
    /** Publication status */
    status?: DocNodeStatus;
    /** Is this a draft (not yet published)? */
    draft?: boolean;
    /** Product area label (e.g. "Authentication", "Payments") */
    productArea?: string;
    /** Freeform tags */
    tags?: string[];
    /** Sort position among siblings (ascending) */
    order: number;
    summary?: string;
    /** Raw markdown content (for documents) */
    content?: string;
    /** Media/file URL (for images, videos, files) */
    mediaUrl?: string;
    /** Media type (image/jpeg, video/mp4, etc.) */
    mediaType?: string;
    /** Original filename */
    fileName?: string;
    /** File size in bytes */
    fileSize?: number;
    /** sha256 of normalised markdown content — exact-duplicate detection */
    contentHash?: string;
    createdByUserId: string;
    updatedByUserId: string;
    createdAt: Date;
    updatedAt: Date;
}

export interface DocNodeWithMeta extends DocNode {
    childCount: number;
    updatedByName?: string;
    createdByName?: string;
}

// ---------------------------------------------------------------------------
// Input types
// ---------------------------------------------------------------------------

export interface CreateDocNodeInput {
    title: string;
    parentId: string | null;
    nodeType?: DocNodeType;
    status?: DocNodeStatus;
    draft?: boolean;
    productArea?: string;
    tags?: string[];
    summary?: string;
    content?: string;
    mediaUrl?: string;
    mediaType?: string;
    fileName?: string;
    fileSize?: number;
    order?: number;
}

export interface UpdateDocNodeInput {
    title?: string;
    nodeType?: DocNodeType;
    status?: DocNodeStatus;
    draft?: boolean;
    productArea?: string;
    tags?: string[];
    summary?: string;
    content?: string;
    mediaUrl?: string;
    mediaType?: string;
    fileName?: string;
    fileSize?: number;
    order?: number;
    parentId?: string | null;
}

// ---------------------------------------------------------------------------
// Legacy aliases — kept for compatibility
// ---------------------------------------------------------------------------

/** @deprecated Use DocNode */
export type DocPage = DocNode;
/** @deprecated Use DocNode */
export type DocCategory = { _id: string; name: string; slug: string; createdByUserId: string; createdAt: Date };

/** @deprecated Use CreateDocNodeInput */
export type CreateDocPageInput = CreateDocNodeInput;
/** @deprecated Use UpdateDocNodeInput */
export type UpdateDocPageInput = UpdateDocNodeInput;
/** @deprecated Use CreateDocNodeInput */
export type CreateDocCategoryInput = { name: string };
