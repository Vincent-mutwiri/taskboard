import type { DocNode } from './doc.types';

// ---------------------------------------------------------------------------
// Node references — a new node gets a temporary `ref` (e.g. "n1") so later ops
// in the same proposal can target it before it has a real id.
// ---------------------------------------------------------------------------

export type NodeRef = { id: string } | { ref: string } | { root: true };

export interface SourceFileRef {
    /** Index into DocProposal.files */
    fileIndex: number;
}

interface DocOpBase {
    /** Stable id for UI toggles / PATCH edits */
    opId: string;
    /** Deletes start disabled and must be explicitly ticked */
    enabled: boolean;
    reason?: string;
    /** 0..1 */
    confidence?: number;
}

export type DocOp = DocOpBase &
    (
        | { op: 'create_section'; ref: string; title: string; parent: NodeRef; summary?: string }
        | {
              op: 'create_page';
              ref: string;
              title: string;
              parent: NodeRef;
              content: string;
              summary?: string;
              tags?: string[];
              nodeType?: 'page' | 'api' | 'component';
              sourceFile?: SourceFileRef;
          }
        | { op: 'update_page'; nodeId: string; title?: string; summary?: string; content?: string; mode?: 'replace' | 'append' }
        | { op: 'move_node'; nodeId: string; parent: NodeRef; order?: number }
        | { op: 'rename_node'; nodeId: string; title: string }
        | { op: 'reorder_children'; parent: NodeRef; orderedIds: string[] }
        | { op: 'delete_node'; nodeId: string; reason: string }
    );

export type DocOpKind = DocOp['op'];
export type DocOpOf<K extends DocOpKind> = Extract<DocOp, { op: K }>;

// ---------------------------------------------------------------------------
// Duplicates
// ---------------------------------------------------------------------------

export type DuplicateLabel = 'duplicate' | 'overlapping' | 'related';
export type DuplicateChoice = 'keep_both' | 'replace_existing' | 'delete_existing' | 'discard_upload';

export interface DuplicateSide {
    /** Existing node id, when this side already lives in Docs */
    nodeId?: string;
    /** Temp ref of a create_page op, when this side is new in this proposal */
    ref?: string;
    title: string;
    path: string;
    snippet: string;
}

export interface DuplicateMatch {
    dupId: string;
    /** The incoming doc (upload) or the first doc of an existing pair (scan) */
    incoming: DuplicateSide;
    /** The doc already in Docs */
    existing: DuplicateSide & { nodeId: string };
    /** 0..1 shingle overlap; 1 for exact hash match */
    similarity: number;
    exact: boolean;
    label: DuplicateLabel;
    recommendation: DuplicateChoice;
    rationale?: string;
    /** User's choice; falls back to recommendation */
    choice?: DuplicateChoice;
}

// ---------------------------------------------------------------------------
// Proposal
// ---------------------------------------------------------------------------

export type DocProposalStatus = 'pending' | 'applied' | 'discarded' | 'undone' | 'failed';
export type DocProposalSource = 'upload' | 'instruction' | 'scan';

export interface ProposalFile {
    index: number;
    fileName: string;
    mediaType: string;
    fileSize: number;
    /** Original file in S3 */
    mediaUrl?: string;
    charCount: number;
    extractedBy: 'text' | 'html' | 'docx' | 'gemini';
    /** Whether the content had to be split into child pages */
    split?: boolean;
    error?: string;
}

export type UndoEntry =
    | { opId: string; kind: 'created'; nodeId: string }
    | { opId: string; kind: 'updated'; nodeId: string; before: DocNode }
    | { opId: string; kind: 'deleted'; nodeId: string; before: DocNode }
    | { opId: string; kind: 'reordered'; parentId: string | null; before: Array<{ id: string; order: number }> };

export interface AppliedResult {
    opId: string;
    op: DocOpKind;
    nodeId: string;
    title: string;
    /** /docs/... link; absent for deletes */
    href?: string;
}

export interface DocProposal {
    _id: string;
    userId: string;
    status: DocProposalStatus;
    source: DocProposalSource;
    /** One-line human summary from the planner */
    summary: string;
    instruction?: string;
    userNote?: string;
    ops: DocOp[];
    duplicates: DuplicateMatch[];
    files: ProposalFile[];
    warnings: string[];
    /** nodeId → updatedAt ISO at planning time (staleness check) */
    touchedVersions: Record<string, string>;
    undoLog: UndoEntry[];
    /** temp ref → real id, after apply */
    refMap: Record<string, string>;
    results: AppliedResult[];
    error?: string;
    createdAt: Date;
    updatedAt: Date;
    appliedAt?: Date;
    undoneAt?: Date;
}

export interface ProposalNodeInfo {
    title: string;
    parentId: string | null;
    path: string;
    slugPath: string;
    order: number;
    childCount: number;
}

/** Shape sent to the client — tree context the card needs to draw paths/diffs. */
export interface DocProposalView extends DocProposal {
    /** id → { title, parentId, path } for every node the ops touch, plus their ancestors */
    nodes: Record<string, ProposalNodeInfo>;
    /** Live validation of the current selection (errors block Approve) */
    issues: ProposalIssue[];
}

export interface ProposalIssue {
    opId?: string;
    severity: 'error' | 'warning';
    code: string;
    message: string;
}

export interface ProposalEdits {
    toggles?: Array<{ opId: string; enabled: boolean }>;
    parents?: Array<{ opId: string; parent: NodeRef }>;
    titles?: Array<{ opId: string; title: string }>;
    duplicateChoices?: Array<{ dupId: string; choice: DuplicateChoice }>;
}

export interface DocAiProgressEvent {
    proposalKey: string;
    step: 'reading' | 'extracting' | 'checking_duplicates' | 'planning' | 'validating' | 'applying' | 'done' | 'error';
    message: string;
    fileName?: string;
}
