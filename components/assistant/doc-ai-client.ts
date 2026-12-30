'use client';

import { useEffect, useState } from 'react';
import { fetchWithCsrf, postFormDataWithProgress } from '@/lib/utils/client-fetch';
import type { DocAiProgressEvent, DocProposalView, ProposalEdits, ProposalIssue } from '@/lib/types/doc-ai.types';

export class DocAiRequestError extends Error {
    constructor(message: string, public status: number, public issues: ProposalIssue[] = []) {
        super(message);
    }
}

async function readProposal(res: Response): Promise<DocProposalView> {
    const data = (await res.json().catch(() => ({}))) as {
        proposal?: DocProposalView;
        error?: { message?: string; details?: unknown };
    };
    if (!res.ok || !data.proposal) {
        const issues = Array.isArray(data.error?.details) ? (data.error!.details as ProposalIssue[]) : [];
        throw new DocAiRequestError(data.error?.message || `Request failed (${res.status})`, res.status, issues);
    }
    return data.proposal;
}

const base = (id: string) => `/api/assistant/docs/proposals/${encodeURIComponent(id)}`;

export const docAiApi = {
    edit: async (id: string, edits: ProposalEdits) =>
        readProposal(await fetchWithCsrf(base(id), {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(edits),
        })),
    apply: async (id: string) =>
        readProposal(await fetchWithCsrf(`${base(id)}/apply`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })),
    discard: async (id: string) => readProposal(await fetchWithCsrf(`${base(id)}/discard`, { method: 'POST' })),
    undo: async (id: string) => readProposal(await fetchWithCsrf(`${base(id)}/undo`, { method: 'POST' })),
    plan: async (instruction: string, progressKey?: string) =>
        readProposal(await fetchWithCsrf('/api/assistant/docs/plan', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ instruction, progressKey }),
        })),
    intake: async (params: { files: File[]; note?: string; progressKey?: string; onUploadProgress?: (pct: number) => void }) => {
        const form = new FormData();
        params.files.forEach(f => form.append('files', f));
        if (params.note?.trim()) form.append('note', params.note.trim());
        if (params.progressKey) form.append('progressKey', params.progressKey);
        return readProposal(await postFormDataWithProgress('/api/assistant/docs/intake', form, params.onUploadProgress));
    },
};

export function newProgressKey(): string {
    return `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/** Latest realtime progress message for a request (pushed over the activity WebSocket). */
export function useDocAiProgress(progressKey: string | null): DocAiProgressEvent | null {
    const [event, setEvent] = useState<DocAiProgressEvent | null>(null);
    useEffect(() => {
        if (!progressKey) return;
        const handler = (e: Event) => {
            const detail = (e as CustomEvent<DocAiProgressEvent>).detail;
            if (detail?.proposalKey === progressKey) setEvent(detail);
        };
        window.addEventListener('docs-ai:progress', handler);
        return () => window.removeEventListener('docs-ai:progress', handler);
    }, [progressKey]);
    return progressKey && event?.proposalKey === progressKey ? event : null;
}

export function formatBytes(n: number): string {
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
    return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
