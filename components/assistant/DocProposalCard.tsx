'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import type {
    DocOp,
    DocProposalView,
    DuplicateChoice,
    DuplicateMatch,
    NodeRef,
    ProposalEdits,
    ProposalIssue,
} from '@/lib/types/doc-ai.types';
import { computeEffectiveOps, duplicateChoice } from '@/lib/docs-ai/effective-ops';
import { childrenIn, findCreate, parentLabel, simulate, type PreviewNode } from '@/lib/docs-ai/preview';
import { DocAiRequestError, docAiApi } from './doc-ai-client';
import { DocDestinationPicker, type NewDestination } from './DocDestinationPicker';

type Busy = null | 'edit' | 'apply' | 'discard' | 'undo';

const RED_BG = 'rgba(226,87,76,0.08)';
const RED_BORDER = 'rgba(226,87,76,0.3)';
const AMBER = '#e0a83c';
const AMBER_BG = 'rgba(224,168,60,0.08)';
const AMBER_BORDER = 'rgba(224,168,60,0.3)';

const OP_ICON: Record<DocOp['op'], string> = {
    create_section: 'create_new_folder',
    create_page: 'note_add',
    update_page: 'edit_document',
    move_node: 'drive_file_move',
    rename_node: 'edit',
    reorder_children: 'swap_vert',
    delete_node: 'delete',
};

const STATUS_PILL: Record<DocProposalView['status'], { label: string; color: string; bg: string }> = {
    pending: { label: 'Waiting for your approval', color: 'var(--g-accent)', bg: 'var(--g-accent-dim)' },
    applied: { label: 'Applied', color: '#34c38f', bg: 'rgba(52,195,143,0.12)' },
    discarded: { label: 'Discarded', color: 'var(--g-outline)', bg: 'var(--oil-high)' },
    undone: { label: 'Undone', color: 'var(--g-outline)', bg: 'var(--oil-high)' },
    failed: { label: 'Failed', color: 'var(--g-error)', bg: RED_BG },
};

type Crumb = { label: string; isNew: boolean };

function crumbsFor(proposal: DocProposalView, parent: NodeRef, guard = 0): Crumb[] {
    if ('root' in parent) return [{ label: 'Docs', isNew: false }];
    if ('id' in parent) {
        const n = proposal.nodes[parent.id];
        return [{ label: 'Docs', isNew: false }, ...(n ? n.path.split(' > ') : ['(missing)']).map(label => ({ label, isNew: false }))];
    }
    const create = findCreate(proposal.ops, parent.ref);
    if (!create || guard > 10) return [{ label: '(new)', isNew: true }];
    return [...crumbsFor(proposal, create.parent, guard + 1), { label: create.title, isNew: true }];
}

function crumbsForNode(proposal: DocProposalView, nodeId: string): Crumb[] {
    const n = proposal.nodes[nodeId];
    if (!n) return [{ label: '(missing doc)', isNew: false }];
    return [{ label: 'Docs', isNew: false }, ...n.path.split(' > ').map(label => ({ label, isNew: false }))];
}

function Breadcrumb({ crumbs }: { crumbs: Crumb[] }) {
    return (
        <span className="flex min-w-0 flex-wrap items-center gap-0.5 text-[11.5px]" style={{ color: 'var(--g-outline)' }}>
            {crumbs.map((c, i) => (
                <span key={`${c.label}-${i}`} className="inline-flex items-center gap-0.5">
                    {i > 0 && <span className="material-symbols-outlined text-[13px] opacity-60">chevron_right</span>}
                    <span
                        className={c.isNew ? 'rounded px-1 font-semibold' : ''}
                        style={c.isNew ? { color: 'var(--g-accent)', background: 'var(--g-accent-dim)' } : undefined}
                    >
                        {c.label}
                    </span>
                </span>
            ))}
        </span>
    );
}

function NewBadge({ children = 'NEW' }: { children?: string }) {
    return (
        <span
            className="shrink-0 rounded-full px-1.5 py-0.5 text-[9.5px] font-bold tracking-wide"
            style={{ background: 'var(--g-accent)', color: 'var(--g-on-primary)' }}
        >
            {children}
        </span>
    );
}

function Checkbox({ checked, onChange, disabled, danger, label }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; danger?: boolean; label: string }) {
    const color = danger ? 'var(--g-error)' : 'var(--g-accent)';
    return (
        <button
            type="button"
            role="checkbox"
            aria-checked={checked}
            aria-label={label}
            disabled={disabled}
            onClick={() => onChange(!checked)}
            className="mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] transition-colors disabled:cursor-not-allowed disabled:opacity-50"
            style={{
                background: checked ? color : 'transparent',
                border: `1.5px solid ${checked ? color : 'var(--g-outline)'}`,
                color: 'var(--g-on-primary)',
            }}
        >
            {checked && <span className="material-symbols-outlined text-[14px] font-bold">check</span>}
        </button>
    );
}

function IssueLine({ issue }: { issue: ProposalIssue }) {
    const isError = issue.severity === 'error';
    return (
        <p className="mt-1 flex items-start gap-1 text-[11.5px]" style={{ color: isError ? 'var(--g-error)' : AMBER }}>
            <span className="material-symbols-outlined mt-px text-[14px]">{isError ? 'error' : 'info'}</span>
            <span>{issue.message}</span>
        </p>
    );
}

/** Only worth the user's attention when the AI is unsure. */
function lowConfidence(c?: number): boolean {
    return c !== undefined && c < 0.6;
}

const COLLAPSED_CHANGES = 6;
const COLLAPSED_WARNINGS = 2;

const COUNT_LABEL: Record<DocOp['op'], [string, string]> = {
    create_section: ['new section', 'new sections'],
    create_page: ['new page', 'new pages'],
    update_page: ['page update', 'page updates'],
    move_node: ['move', 'moves'],
    rename_node: ['rename', 'renames'],
    reorder_children: ['reorder', 'reorders'],
    delete_node: ['delete', 'deletes'],
};

function countSummary(ops: DocOp[]): string {
    const counts = new Map<DocOp['op'], number>();
    for (const o of ops) counts.set(o.op, (counts.get(o.op) ?? 0) + 1);
    return [...counts].map(([op, n]) => `${n} ${COUNT_LABEL[op][n === 1 ? 0 : 1]}`).join(' · ');
}

// ---------------------------------------------------------------------------

export function DocProposalCard({ proposal, onChange }: { proposal: DocProposalView; onChange: (p: DocProposalView) => void }) {
    const [busy, setBusy] = useState<Busy>(null);
    const [error, setError] = useState<string | null>(null);
    const [picker, setPicker] = useState<{ opId: string; excludeId?: string; current: NodeRef; selfRef?: string } | null>(null);
    const [editingTitle, setEditingTitle] = useState<{ opId: string; value: string } | null>(null);
    const [showAllWarnings, setShowAllWarnings] = useState(false);
    const [showAllChanges, setShowAllChanges] = useState(false);

    const pending = proposal.status === 'pending';
    const effective = useMemo(() => computeEffectiveOps(proposal), [proposal]);
    const cascaded = useMemo(() => new Set(effective.cascaded), [effective]);
    const issuesByOp = useMemo(() => {
        const m = new Map<string, ProposalIssue[]>();
        for (const i of proposal.issues ?? []) {
            if (!i.opId) continue;
            m.set(i.opId, [...(m.get(i.opId) ?? []), i]);
        }
        return m;
    }, [proposal.issues]);
    const globalIssues = (proposal.issues ?? []).filter(i => !i.opId);
    const errorCount = (proposal.issues ?? []).filter(i => i.severity === 'error').length;

    const changeOps = proposal.ops.filter(o => o.op !== 'delete_node');
    const deleteOps = proposal.ops.filter(o => o.op === 'delete_node') as Extract<DocOp, { op: 'delete_node' }>[];
    const isReorg =
        proposal.ops.some(o => o.op === 'move_node' || o.op === 'rename_node' || o.op === 'reorder_children' || o.op === 'delete_node') ||
        effective.ops.some(o => o.op === 'delete_node');
    const [showDiff, setShowDiff] = useState(false);
    const visibleChangeOps = showAllChanges ? changeOps : changeOps.slice(0, COLLAPSED_CHANGES);

    const run = async (kind: Exclude<Busy, null>, fn: () => Promise<DocProposalView>) => {
        setBusy(kind);
        setError(null);
        try {
            const next = await fn();
            onChange(next);
            if (kind === 'apply' || kind === 'undo') window.dispatchEvent(new CustomEvent('docs:changed'));
        } catch (e) {
            if (e instanceof DocAiRequestError && e.issues.length) {
                onChange({ ...proposal, issues: e.issues });
            }
            setError(e instanceof Error ? e.message : 'Something went wrong');
        } finally {
            setBusy(null);
        }
    };
    const edit = (edits: ProposalEdits) => run('edit', () => docAiApi.edit(proposal._id, edits));

    const newDestinations = (forOp?: DocOp): NewDestination[] => {
        // A new item can't go inside itself or its own new children.
        const blocked = new Set<string>();
        if (forOp && (forOp.op === 'create_section' || forOp.op === 'create_page')) {
            blocked.add(forOp.ref);
            let grew = true;
            while (grew) {
                grew = false;
                for (const o of proposal.ops) {
                    if ((o.op === 'create_section' || o.op === 'create_page') && 'ref' in o.parent && blocked.has(o.parent.ref) && !blocked.has(o.ref)) {
                        blocked.add(o.ref);
                        grew = true;
                    }
                }
            }
        }
        return proposal.ops
            .filter((o): o is Extract<DocOp, { op: 'create_section' | 'create_page' }> =>
                (o.op === 'create_section' || o.op === 'create_page') && o.enabled && !blocked.has(o.ref))
            .map(o => ({
                ref: o.ref,
                title: o.title,
                pathLabel: [...crumbsFor(proposal, o.parent).map(c => c.label), o.title].join(' / '),
            }));
    };

    const enabledChangeCount = effective.ops.length;

    return (
        <div
            className="overflow-hidden rounded-[12px]"
            style={{ background: 'var(--oil-lowest)', border: '1px solid var(--gb-1)', boxShadow: 'var(--g-shadow-1)' }}
        >
            {/* Header */}
            <div className="relative px-4 pb-3 pt-4">
                <div
                    className="pointer-events-none absolute inset-0 opacity-70"
                    style={{ background: 'radial-gradient(ellipse at top right, var(--g-accent-dim), transparent 60%)' }}
                />
                <div className="relative flex items-start gap-3">
                    <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]"
                        style={{ background: 'var(--g-accent-dim)', color: 'var(--g-accent)', border: '1px solid rgba(62,140,130,0.28)' }}
                    >
                        <span className="material-symbols-outlined text-[20px]">
                            {proposal.source === 'upload' ? 'upload_file' : proposal.source === 'scan' ? 'content_copy' : 'account_tree'}
                        </span>
                    </span>
                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--g-outline)' }}>
                                Docs proposal
                            </span>
                            <span
                                className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                                style={{ color: STATUS_PILL[proposal.status].color, background: STATUS_PILL[proposal.status].bg }}
                            >
                                {STATUS_PILL[proposal.status].label}
                            </span>
                        </div>
                        <p className="mt-1 text-[14px] font-medium leading-snug" style={{ color: 'var(--g-on-surface)' }}>
                            {proposal.summary}
                        </p>
                        {proposal.ops.length > 0 && (
                            <p className="mt-1 text-[12px]" style={{ color: 'var(--g-outline)' }}>
                                {countSummary(proposal.ops)}
                            </p>
                        )}
                    </div>
                </div>

                {proposal.files.length > 0 && (
                    <div className="relative mt-3 flex flex-wrap gap-1.5">
                        {proposal.files.map(f => (
                            <span
                                key={f.index}
                                className="inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px]"
                                style={{
                                    background: f.error ? RED_BG : 'var(--oil-low)',
                                    border: `1px solid ${f.error ? RED_BORDER : 'var(--gb-1)'}`,
                                    color: f.error ? 'var(--g-error)' : 'var(--g-on-surface-variant)',
                                }}
                                title={f.error ?? `${f.charCount.toLocaleString()} characters read`}
                            >
                                <span className="material-symbols-outlined text-[14px]">{f.error ? 'error' : 'description'}</span>
                                <span className="truncate">{f.fileName}</span>
                                {f.split && <span style={{ color: 'var(--g-accent)' }}>· split</span>}
                                {f.mediaUrl && (
                                    <a href={f.mediaUrl} target="_blank" rel="noreferrer" className="hover:underline" style={{ color: 'var(--g-accent)' }}>
                                        original
                                    </a>
                                )}
                            </span>
                        ))}
                    </div>
                )}
            </div>

            <div className="space-y-3 px-4 pb-4">
                {/* Blocking issues not tied to one op (e.g. stale proposal) */}
                {globalIssues.length > 0 && (
                    <div className="rounded-[10px] px-3 py-2" style={{ background: RED_BG, border: `1px solid ${RED_BORDER}` }}>
                        {globalIssues.map((i, k) => <IssueLine key={k} issue={i} />)}
                    </div>
                )}

                {proposal.warnings.length > 0 && (
                    <div className="rounded-[10px] px-3 py-2" style={{ background: AMBER_BG, border: `1px solid ${AMBER_BORDER}` }}>
                        {(showAllWarnings ? proposal.warnings : proposal.warnings.slice(0, COLLAPSED_WARNINGS)).map((w, k) => (
                            <p key={k} className="flex items-start gap-1.5 text-[12px] leading-snug" style={{ color: AMBER }}>
                                <span className="material-symbols-outlined mt-px text-[14px]">info</span>
                                <span>{w}</span>
                            </p>
                        ))}
                        {proposal.warnings.length > COLLAPSED_WARNINGS && (
                            <button type="button" onClick={() => setShowAllWarnings(v => !v)} className="mt-1 text-[11.5px] font-semibold hover:underline" style={{ color: AMBER }}>
                                {showAllWarnings ? 'Show less' : `Show ${proposal.warnings.length - COLLAPSED_WARNINGS} more`}
                            </button>
                        )}
                    </div>
                )}

                {/* Duplicates */}
                {proposal.duplicates.length > 0 && (
                    <section className="space-y-2">
                        <h4 className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--g-outline)' }}>
                            Possible duplicates
                        </h4>
                        {proposal.duplicates.map(d => (
                            <DuplicatePanel
                                key={d.dupId}
                                dup={d}
                                proposal={proposal}
                                disabled={!pending || busy !== null}
                                onChoose={choice => void edit({ duplicateChoices: [{ dupId: d.dupId, choice }] })}
                            />
                        ))}
                    </section>
                )}

                {/* Changes */}
                {changeOps.length > 0 && (
                    <section>
                        <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--g-outline)' }}>
                            Changes
                        </h4>
                        <ul className="divide-y overflow-hidden rounded-[10px]" style={{ border: '1px solid var(--gb-1)', borderColor: 'var(--gb-1)' }}>
                            {visibleChangeOps.map(op => {
                                const isCascaded = cascaded.has(op.opId);
                                const opIssues = issuesByOp.get(op.opId) ?? [];
                                const canMove = pending && (op.op === 'create_section' || op.op === 'create_page' || op.op === 'move_node');
                                const canRetitle = pending && (op.op === 'create_section' || op.op === 'create_page' || op.op === 'rename_node');
                                const title =
                                    op.op === 'create_section' || op.op === 'create_page' || op.op === 'rename_node'
                                        ? op.title
                                        : op.op === 'reorder_children'
                                            ? `Reorder ${parentLabel(proposal, new Map(), 'id' in op.parent ? op.parent.id : 'root' in op.parent ? '' : `ref:${op.parent.ref}`)}`
                                            : proposal.nodes[op.nodeId]?.title ?? 'Doc';
                                const kindLabel = {
                                    create_section: 'New section',
                                    create_page: 'New page',
                                    update_page: op.op === 'update_page' && op.mode === 'append' ? 'Add to page' : 'Update page',
                                    move_node: 'Move',
                                    rename_node: 'Rename',
                                    reorder_children: 'Reorder',
                                    delete_node: 'Delete',
                                }[op.op];
                                const file = op.op === 'create_page' && op.sourceFile ? proposal.files[op.sourceFile.fileIndex] : undefined;

                                return (
                                    <li
                                        key={op.opId}
                                        className="flex items-start gap-2.5 px-3 py-2.5"
                                        style={{
                                            borderColor: 'var(--gb-1)',
                                            background: opIssues.some(i => i.severity === 'error') ? RED_BG : 'var(--oil-low)',
                                            opacity: op.enabled && !isCascaded ? 1 : 0.55,
                                        }}
                                    >
                                        <Checkbox
                                            checked={op.enabled && !isCascaded}
                                            disabled={!pending || busy !== null || isCascaded}
                                            label={`Include: ${title}`}
                                            onChange={v => void edit({ toggles: [{ opId: op.opId, enabled: v }] })}
                                        />
                                        <span className="material-symbols-outlined mt-px text-[17px]" style={{ color: 'var(--g-accent)' }}>
                                            {OP_ICON[op.op]}
                                        </span>
                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--g-outline)' }}>
                                                    {kindLabel}
                                                </span>
                                                {op.op === 'create_section' && <NewBadge />}
                                                {editingTitle?.opId === op.opId ? (
                                                    <form
                                                        className="flex min-w-0 flex-1 items-center gap-1"
                                                        onSubmit={e => {
                                                            e.preventDefault();
                                                            const value = editingTitle.value.trim();
                                                            setEditingTitle(null);
                                                            if (value && value !== title) void edit({ titles: [{ opId: op.opId, title: value.slice(0, 140) }] });
                                                        }}
                                                    >
                                                        <input
                                                            autoFocus
                                                            value={editingTitle.value}
                                                            onChange={e => setEditingTitle({ opId: op.opId, value: e.target.value })}
                                                            onBlur={() => setEditingTitle(null)}
                                                            maxLength={140}
                                                            className="min-w-0 flex-1 rounded-[8px] px-2 py-0.5 text-[13.5px] outline-none"
                                                            style={{ background: 'var(--oil-high)', border: '1px solid var(--g-accent)', color: 'var(--g-on-surface)' }}
                                                        />
                                                    </form>
                                                ) : (
                                                    <span className="min-w-0 break-words text-[13.5px] font-medium" style={{ color: 'var(--g-on-surface)' }}>
                                                        {op.op === 'rename_node' && (
                                                            <span className="mr-1 line-through opacity-60">{proposal.nodes[op.nodeId]?.title}</span>
                                                        )}
                                                        {title}
                                                    </span>
                                                )}
                                                {canRetitle && editingTitle?.opId !== op.opId && (
                                                    <button
                                                        type="button"
                                                        disabled={busy !== null}
                                                        onClick={() => setEditingTitle({ opId: op.opId, value: title })}
                                                        className="rounded p-0.5 hover:bg-[var(--oil-high)]"
                                                        style={{ color: 'var(--g-outline)' }}
                                                        aria-label="Edit title"
                                                    >
                                                        <span className="material-symbols-outlined text-[14px]">edit</span>
                                                    </button>
                                                )}
                                            </div>

                                            <div className="mt-1">
                                                {(op.op === 'create_section' || op.op === 'create_page') && (
                                                    <Breadcrumb crumbs={[...crumbsFor(proposal, op.parent), { label: op.title, isNew: true }]} />
                                                )}
                                                {op.op === 'move_node' && (
                                                    <div className="space-y-0.5">
                                                        <div className="flex items-center gap-1"><span className="text-[11px]" style={{ color: 'var(--g-outline)' }}>from</span><Breadcrumb crumbs={crumbsForNode(proposal, op.nodeId)} /></div>
                                                        <div className="flex items-center gap-1"><span className="text-[11px]" style={{ color: 'var(--g-accent)' }}>to</span><Breadcrumb crumbs={[...crumbsFor(proposal, op.parent), { label: proposal.nodes[op.nodeId]?.title ?? 'Doc', isNew: false }]} /></div>
                                                    </div>
                                                )}
                                                {(op.op === 'update_page' || op.op === 'rename_node') && <Breadcrumb crumbs={crumbsForNode(proposal, op.nodeId)} />}
                                                {op.op === 'reorder_children' && (
                                                    <p className="text-[11.5px]" style={{ color: 'var(--g-outline)' }}>
                                                        New order: {op.orderedIds.map(id => proposal.nodes[id]?.title ?? '…').join(' · ')}
                                                    </p>
                                                )}
                                            </div>

                                            {(op.reason || lowConfidence(op.confidence) || file) && (
                                                <p className="mt-1 text-[12px] leading-snug" style={{ color: 'var(--g-on-surface-variant)' }}>
                                                    {op.reason}
                                                    {lowConfidence(op.confidence) && (
                                                        <span className="ml-1.5 whitespace-nowrap text-[11px] font-semibold" style={{ color: AMBER }}>
                                                            · not sure — check this one
                                                        </span>
                                                    )}
                                                    {file && <span className="ml-1.5 text-[11px]" style={{ color: 'var(--g-outline)' }}>· from {file.fileName}</span>}
                                                </p>
                                            )}
                                            {isCascaded && (
                                                <p className="mt-1 text-[11.5px]" style={{ color: 'var(--g-outline)' }}>Skipped — the item it goes into is turned off</p>
                                            )}
                                            {opIssues.map((i, k) => <IssueLine key={k} issue={i} />)}
                                        </div>
                                        {canMove && (
                                            <button
                                                type="button"
                                                disabled={busy !== null}
                                                onClick={() =>
                                                    setPicker({
                                                        opId: op.opId,
                                                        current: op.parent,
                                                        excludeId: op.op === 'move_node' ? op.nodeId : undefined,
                                                    })
                                                }
                                                className="inline-flex shrink-0 items-center gap-1 rounded-[8px] px-2 py-1 text-[11.5px] font-semibold transition-colors hover:bg-[var(--oil-high)] disabled:opacity-50"
                                                style={{ color: 'var(--g-accent)', border: '1px solid var(--gb-1)' }}
                                                title="Change location"
                                                aria-label="Change location"
                                            >
                                                <span className="material-symbols-outlined text-[15px]">drive_file_move</span>
                                                <span className="hidden sm:inline">Change location</span>
                                            </button>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                        {changeOps.length > COLLAPSED_CHANGES && (
                            <button
                                type="button"
                                onClick={() => setShowAllChanges(v => !v)}
                                className="mt-1.5 inline-flex items-center gap-1 rounded-[8px] px-2 py-1 text-[12px] font-semibold transition-colors hover:bg-[var(--oil-high)]"
                                style={{ color: 'var(--g-accent)' }}
                            >
                                <span className="material-symbols-outlined text-[16px]">{showAllChanges ? 'expand_less' : 'expand_more'}</span>
                                {showAllChanges ? 'Show fewer' : `Show all ${changeOps.length} changes`}
                            </button>
                        )}
                    </section>
                )}

                {/* Deletes — always opt-in */}
                {deleteOps.length > 0 && (
                    <section className="rounded-[10px] p-3" style={{ background: RED_BG, border: `1px solid ${RED_BORDER}` }}>
                        <h4 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--g-error)' }}>
                            <span className="material-symbols-outlined text-[15px]">delete_forever</span>
                            Delete — tick each one to confirm
                        </h4>
                        <ul className="mt-2 space-y-2">
                            {deleteOps.map(op => {
                                const node = proposal.nodes[op.nodeId];
                                const opIssues = issuesByOp.get(op.opId) ?? [];
                                return (
                                    <li key={op.opId} className="flex items-start gap-2.5">
                                        <Checkbox
                                            danger
                                            checked={op.enabled}
                                            disabled={!pending || busy !== null}
                                            label={`Confirm delete: ${node?.title ?? 'doc'}`}
                                            onChange={v => void edit({ toggles: [{ opId: op.opId, enabled: v }] })}
                                        />
                                        <div className="min-w-0 flex-1">
                                            <span className="text-[13.5px] font-medium" style={{ color: 'var(--g-on-surface)' }}>{node?.title ?? 'Doc'}</span>
                                            <div className="mt-0.5"><Breadcrumb crumbs={crumbsForNode(proposal, op.nodeId)} /></div>
                                            <p className="mt-1 text-[12px]" style={{ color: 'var(--g-on-surface-variant)' }}>{op.reason}</p>
                                            {node && node.childCount > 0 && (
                                                <p className="mt-1 text-[11.5px]" style={{ color: 'var(--g-error)' }}>
                                                    Has {node.childCount} item(s) inside — they must be moved or deleted in this proposal too
                                                </p>
                                            )}
                                            {opIssues.map((i, k) => <IssueLine key={k} issue={i} />)}
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    </section>
                )}

                {/* Before / after */}
                {isReorg && (
                    <section>
                        <button
                            type="button"
                            onClick={() => setShowDiff(v => !v)}
                            aria-expanded={showDiff}
                            className="flex w-full items-center gap-2 rounded-[10px] px-3 py-2 text-[12.5px] font-semibold transition-colors hover:bg-[var(--oil-high)]"
                            style={{ color: 'var(--g-on-surface-variant)', border: '1px solid var(--gb-1)' }}
                        >
                            <span className="material-symbols-outlined text-[17px]" style={{ color: 'var(--g-accent)' }}>account_tree</span>
                            {showDiff ? 'Hide the before / after preview' : 'Preview the new structure'}
                            <span className="material-symbols-outlined ml-auto text-[18px]">{showDiff ? 'expand_less' : 'expand_more'}</span>
                        </button>
                        {showDiff && <TreeDiff proposal={proposal} />}
                    </section>
                )}

                {/* Results */}
                {proposal.status === 'applied' && proposal.results.length > 0 && (
                    <section className="rounded-[10px] p-3" style={{ background: 'rgba(52,195,143,0.07)', border: '1px solid rgba(52,195,143,0.25)' }}>
                        <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide" style={{ color: '#34c38f' }}>Done</h4>
                        <ul className="space-y-1">
                            {proposal.results.slice(0, 12).map(r => (
                                <li key={r.opId} className="flex items-center gap-1.5 text-[13px]">
                                    <span className="material-symbols-outlined text-[15px]" style={{ color: r.op === 'delete_node' ? 'var(--g-error)' : '#34c38f' }}>
                                        {r.op === 'delete_node' ? 'delete' : 'check_circle'}
                                    </span>
                                    {r.href ? (
                                        <Link href={r.href} className="truncate font-medium hover:underline" style={{ color: 'var(--g-accent)' }}>
                                            {r.title}
                                        </Link>
                                    ) : (
                                        <span className="truncate" style={{ color: 'var(--g-on-surface-variant)' }}>
                                            {r.op === 'delete_node' ? `Deleted ${r.title}` : r.title}
                                        </span>
                                    )}
                                </li>
                            ))}
                            {proposal.results.length > 12 && (
                                <li className="text-[12px]" style={{ color: 'var(--g-outline)' }}>…and {proposal.results.length - 12} more</li>
                            )}
                        </ul>
                    </section>
                )}

                {proposal.error && (
                    <p className="rounded-[10px] px-3 py-2 text-[12px]" style={{ background: RED_BG, border: `1px solid ${RED_BORDER}`, color: 'var(--g-error)' }}>
                        {proposal.error}
                    </p>
                )}
                {error && (
                    <p role="alert" className="rounded-[10px] px-3 py-2 text-[12px]" style={{ background: RED_BG, border: `1px solid ${RED_BORDER}`, color: 'var(--g-error)' }}>
                        {error}
                    </p>
                )}
            </div>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-end gap-2 px-4 py-3" style={{ borderTop: '1px solid var(--gb-1)', background: 'var(--oil-low)' }}>
                {pending && (
                    <>
                        {errorCount > 0 && (
                            <span className="mr-auto text-[11.5px]" style={{ color: 'var(--g-error)' }}>
                                Untick or relocate the items marked in red to continue
                            </span>
                        )}
                        <button
                            type="button"
                            disabled={busy !== null}
                            onClick={() => void run('discard', () => docAiApi.discard(proposal._id))}
                            className="rounded-[10px] px-3.5 py-2 text-[13px] font-medium disabled:opacity-50"
                            style={{ border: '1px solid var(--gb-1)', color: 'var(--g-on-surface-variant)' }}
                        >
                            {busy === 'discard' ? 'Discarding…' : 'Discard'}
                        </button>
                        <button
                            type="button"
                            disabled={busy !== null || enabledChangeCount === 0 || errorCount > 0}
                            onClick={() => void run('apply', () => docAiApi.apply(proposal._id))}
                            className="inline-flex items-center gap-1.5 rounded-[10px] px-4 py-2 text-[13px] font-semibold disabled:cursor-not-allowed disabled:opacity-50"
                            style={{ background: 'var(--g-accent)', color: 'var(--g-on-primary)', boxShadow: 'var(--g-glow-sm)' }}
                        >
                            <span className={`material-symbols-outlined text-[16px] ${busy === 'apply' ? 'animate-spin' : ''}`}>
                                {busy === 'apply' ? 'progress_activity' : 'check'}
                            </span>
                            {busy === 'apply'
                                ? 'Applying…'
                                : enabledChangeCount === 0
                                    ? 'Nothing selected'
                                    : `Approve ${enabledChangeCount} change${enabledChangeCount === 1 ? '' : 's'}`}
                        </button>
                    </>
                )}
                {proposal.status === 'applied' && (
                    <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => void run('undo', () => docAiApi.undo(proposal._id))}
                        className="inline-flex items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-[13px] font-medium disabled:opacity-50"
                        style={{ border: '1px solid var(--gb-1)', color: 'var(--g-on-surface)' }}
                    >
                        <span className="material-symbols-outlined text-[16px]">undo</span>
                        {busy === 'undo' ? 'Undoing…' : 'Undo'}
                    </button>
                )}
                {proposal.status === 'undone' && (
                    <span className="text-[12px]" style={{ color: 'var(--g-outline)' }}>Undone — Docs are back to how they were.</span>
                )}
                {proposal.status === 'discarded' && (
                    <span className="text-[12px]" style={{ color: 'var(--g-outline)' }}>Discarded — nothing was changed.</span>
                )}
            </div>

            {picker && (
                <DocDestinationPicker
                    excludeId={picker.excludeId}
                    current={picker.current}
                    newDestinations={newDestinations(proposal.ops.find(o => o.opId === picker.opId))}
                    onCancel={() => setPicker(null)}
                    onPick={parent => {
                        const opId = picker.opId;
                        setPicker(null);
                        void edit({ parents: [{ opId, parent }] });
                    }}
                />
            )}
        </div>
    );
}

// ---------------------------------------------------------------------------

function DuplicatePanel({
    dup,
    proposal,
    disabled,
    onChoose,
}: {
    dup: DuplicateMatch;
    proposal: DocProposalView;
    disabled: boolean;
    onChoose: (c: DuplicateChoice) => void;
}) {
    const isScan = !!dup.incoming.nodeId;
    const selected = duplicateChoice(dup);
    const choices: Array<{ id: DuplicateChoice; label: string; danger?: boolean }> = isScan
        ? [
              { id: 'keep_both', label: 'Keep both' },
              { id: 'delete_existing', label: `Delete “${dup.existing.title}”`, danger: true },
              { id: 'discard_upload', label: `Delete “${dup.incoming.title}”`, danger: true },
          ]
        : [
              { id: 'keep_both', label: 'Keep both' },
              { id: 'replace_existing', label: 'Replace existing' },
              { id: 'delete_existing', label: 'Delete existing', danger: true },
              { id: 'discard_upload', label: 'Discard upload' },
          ];
    const labelColor = dup.label === 'duplicate' ? 'var(--g-error)' : dup.label === 'overlapping' ? AMBER : 'var(--g-outline)';
    const existingHref = proposal.nodes[dup.existing.nodeId] ? `/docs/${proposal.nodes[dup.existing.nodeId].slugPath}` : undefined;
    const incomingHref = dup.incoming.nodeId && proposal.nodes[dup.incoming.nodeId] ? `/docs/${proposal.nodes[dup.incoming.nodeId].slugPath}` : undefined;

    const Side = ({ heading, title, path, snippet, href }: { heading: string; title: string; path: string; snippet: string; href?: string }) => (
        <div className="min-w-0 rounded-[8px] p-2.5" style={{ background: 'var(--oil-lowest)', border: '1px solid var(--gb-1)' }}>
            <p className="text-[10.5px] font-semibold uppercase tracking-wide" style={{ color: 'var(--g-outline)' }}>{heading}</p>
            {href ? (
                <Link href={href} target="_blank" className="mt-0.5 block truncate text-[13px] font-medium hover:underline" style={{ color: 'var(--g-accent)' }}>{title}</Link>
            ) : (
                <p className="mt-0.5 truncate text-[13px] font-medium" style={{ color: 'var(--g-on-surface)' }}>{title}</p>
            )}
            <p className="truncate text-[11px]" style={{ color: 'var(--g-outline)' }}>{path}</p>
            <p className="mt-1.5 line-clamp-4 text-[11.5px] leading-snug" style={{ color: 'var(--g-on-surface-variant)' }}>{snippet || '(no text)'}</p>
        </div>
    );

    return (
        <div className="rounded-[10px] p-3" style={{ background: 'var(--oil-low)', border: '1px solid var(--gb-1)' }}>
            <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="rounded-full px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide" style={{ color: labelColor, border: `1px solid ${labelColor}` }}>
                    {dup.label}
                </span>
                <span className="text-[12px] font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                    {dup.exact ? 'Exact copy' : `${Math.round(dup.similarity * 100)}% similar`}
                </span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {Side({ heading: isScan ? 'Doc A (newer)' : 'Uploaded', title: dup.incoming.title, path: dup.incoming.path, snippet: dup.incoming.snippet, href: incomingHref })}
                {Side({ heading: isScan ? 'Doc B (older)' : 'Already in Docs', title: dup.existing.title, path: dup.existing.path, snippet: dup.existing.snippet, href: existingHref })}
            </div>
            {dup.rationale && <p className="mt-2 text-[12px] leading-snug" style={{ color: 'var(--g-on-surface-variant)' }}>{dup.rationale}</p>}
            <div className="mt-2.5 flex flex-wrap gap-1.5" role="radiogroup" aria-label="What to do with this duplicate">
                {choices.map(c => {
                    const active = selected === c.id;
                    const color = c.danger ? 'var(--g-error)' : 'var(--g-accent)';
                    return (
                        <button
                            key={c.id}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            disabled={disabled}
                            onClick={() => !active && onChoose(c.id)}
                            className="inline-flex max-w-full items-center gap-1 rounded-lg px-3 py-1.5 text-[12px] font-semibold transition-colors disabled:cursor-not-allowed"
                            style={{
                                background: active ? color : 'transparent',
                                color: active ? 'var(--g-on-primary)' : color,
                                border: `1px solid ${active ? color : 'var(--gb-1)'}`,
                                opacity: disabled && !active ? 0.5 : 1,
                            }}
                        >
                            <span className="truncate">{c.label}</span>
                            {dup.recommendation === c.id && (
                                <span className="material-symbols-outlined text-[13px]" title="AI recommendation">star</span>
                            )}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

// ---------------------------------------------------------------------------

const DIFF_STYLE: Record<PreviewNode['status'], { color: string; mark: string }> = {
    same: { color: 'var(--g-on-surface-variant)', mark: '' },
    new: { color: 'var(--g-accent)', mark: '+' },
    moved: { color: '#5aa9e6', mark: '→' },
    renamed: { color: AMBER, mark: '✎' },
    updated: { color: 'var(--g-on-surface)', mark: '•' },
    reordered: { color: '#a78bfa', mark: '↕' },
    deleted: { color: 'var(--g-error)', mark: '−' },
};

function TreeDiff({ proposal }: { proposal: DocProposalView }) {
    const { before, after, affectedParents } = useMemo(() => simulate(proposal), [proposal]);
    const parents = affectedParents.slice(0, 6);
    if (parents.length === 0) return null;

    const renderList = (nodes: PreviewNode[], side: 'before' | 'after') => (
        <ul className="space-y-0.5">
            {nodes.length === 0 && <li className="text-[11.5px] italic" style={{ color: 'var(--g-outline)' }}>empty</li>}
            {nodes.slice(0, 15).map(n => {
                const s = side === 'before' ? DIFF_STYLE.same : DIFF_STYLE[n.status];
                return (
                    <li key={n.key} className="flex items-baseline gap-1.5 text-[12px]" style={{ color: s.color }}>
                        <span className="w-3 shrink-0 text-center font-bold">{s.mark}</span>
                        <span className={`min-w-0 truncate ${side === 'after' && n.status === 'deleted' ? 'line-through' : ''}`}>
                            {side === 'after' && n.previousTitle ? (
                                <>
                                    <span className="mr-1 line-through opacity-60">{n.previousTitle}</span>
                                    {n.title}
                                </>
                            ) : (
                                n.title
                            )}
                        </span>
                    </li>
                );
            })}
            {nodes.length > 15 && <li className="pl-4 text-[11px]" style={{ color: 'var(--g-outline)' }}>…{nodes.length - 15} more</li>}
        </ul>
    );

    return (
        <div className="mt-2 space-y-2">
            {parents.map(p => (
                <div key={p || 'root'} className="rounded-[10px] p-2.5" style={{ background: 'var(--oil-low)', border: '1px solid var(--gb-1)' }}>
                    <p className="mb-1.5 truncate text-[11.5px] font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                        {parentLabel(proposal, after, p)}
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide" style={{ color: 'var(--g-outline)' }}>Before</p>
                            {renderList(childrenIn(before, p), 'before')}
                        </div>
                        <div>
                            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide" style={{ color: 'var(--g-accent)' }}>After</p>
                            {renderList(childrenIn(after, p), 'after')}
                        </div>
                    </div>
                </div>
            ))}
            {affectedParents.length > parents.length && (
                <p className="text-[11.5px]" style={{ color: 'var(--g-outline)' }}>…and {affectedParents.length - parents.length} more places</p>
            )}
        </div>
    );
}
