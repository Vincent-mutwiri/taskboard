'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { NodeRef } from '@/lib/types/doc-ai.types';

type Folder = { _id: string | null; label: string; depth: number; pathLabel: string };
export type NewDestination = { ref: string; title: string; pathLabel: string };

/**
 * Searchable destination list (same source as the Docs Move dialog) plus any
 * sections this proposal is about to create.
 */
export function DocDestinationPicker({
    excludeId,
    newDestinations,
    current,
    onPick,
    onCancel,
}: {
    excludeId?: string;
    newDestinations: NewDestination[];
    current: NodeRef;
    onPick: (parent: NodeRef) => void;
    onCancel: () => void;
}) {
    const [folders, setFolders] = useState<Folder[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [query, setQuery] = useState('');
    const backdropRef = useRef<HTMLDivElement>(null);
    const searchRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        let cancelled = false;
        void (async () => {
            try {
                const qs = excludeId ? `?excludeId=${encodeURIComponent(excludeId)}` : '';
                const res = await fetch(`/api/docs/move-targets${qs}`, { credentials: 'same-origin' });
                if (!res.ok) throw new Error('Failed to load destinations');
                const data = (await res.json()) as { folders: Folder[] };
                if (!cancelled) setFolders(data.folders ?? []);
            } catch (e) {
                if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load destinations');
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        const raf = requestAnimationFrame(() => searchRef.current?.focus());
        return () => {
            cancelled = true;
            cancelAnimationFrame(raf);
        };
    }, [excludeId]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [onCancel]);

    const q = query.trim().toLowerCase();
    const filteredFolders = useMemo(
        () => (q ? folders.filter(f => f.label.toLowerCase().includes(q) || f.pathLabel.toLowerCase().includes(q)) : folders),
        [folders, q],
    );
    const filteredNew = useMemo(
        () => (q ? newDestinations.filter(d => d.pathLabel.toLowerCase().includes(q)) : newDestinations),
        [newDestinations, q],
    );

    const isCurrent = (p: NodeRef) =>
        ('root' in p && 'root' in current) ||
        ('id' in p && 'id' in current && p.id === current.id) ||
        ('ref' in p && 'ref' in current && p.ref === current.ref);

    const renderRow = (key: string, { target, icon, label, sub, depth }: { target: NodeRef; icon: string; label: string; sub: string; depth: number }) => {
        const selected = isCurrent(target);
        return (
            <button
                key={key}
                type="button"
                onClick={() => onPick(target)}
                className="flex w-full items-start gap-2 px-3 py-2.5 text-left transition-colors hover:bg-[var(--oil-high)]"
                style={{
                    background: selected ? 'var(--g-accent-dim)' : 'transparent',
                    borderBottom: '1px solid var(--gb-1)',
                    paddingLeft: `${12 + Math.min(depth, 6) * 10}px`,
                }}
            >
                <span className="material-symbols-outlined mt-0.5 text-[18px]" style={{ color: selected ? 'var(--g-accent)' : 'var(--g-outline)' }}>
                    {icon}
                </span>
                <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold" style={{ color: selected ? 'var(--g-accent)' : 'var(--g-on-surface)' }}>
                        {label}
                    </span>
                    <span className="block truncate text-[11px]" style={{ color: 'var(--g-outline)' }}>{sub}</span>
                </span>
                {selected && (
                    <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ background: 'var(--oil-high)', color: 'var(--g-on-surface-variant)' }}>
                        Current
                    </span>
                )}
            </button>
        );
    };

    return (
        <div
            ref={backdropRef}
            className="fixed inset-0 z-[70] flex items-end justify-center p-0 sm:items-center sm:p-4"
            style={{ background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(6px)' }}
            onClick={e => e.target === backdropRef.current && onCancel()}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-label="Choose a location"
                className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl sm:rounded-[12px]"
                style={{ background: 'var(--oil-lowest)', border: '1px solid var(--gb-1)', boxShadow: 'var(--g-shadow-1)' }}
            >
                <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-5">
                    <div className="flex items-center gap-3">
                        <span
                            className="flex h-10 w-10 items-center justify-center rounded-[12px]"
                            style={{ background: 'var(--g-accent-dim)', color: 'var(--g-accent)', border: '1px solid rgba(62,140,130,0.28)' }}
                        >
                            <span className="material-symbols-outlined text-[22px]">drive_file_move</span>
                        </span>
                        <div>
                            <h2 className="text-base font-semibold tracking-tight" style={{ color: 'var(--g-on-surface)' }}>Change location</h2>
                            <p className="mt-0.5 text-xs" style={{ color: 'var(--g-outline)' }}>Pick where this should live</p>
                        </div>
                    </div>
                    <button type="button" onClick={onCancel} className="rounded-[10px] p-1.5 hover:bg-[var(--oil-high)]" style={{ color: 'var(--g-outline)' }} aria-label="Close">
                        <span className="material-symbols-outlined text-[18px]">close</span>
                    </button>
                </div>

                <div className="px-5 pb-3">
                    <label className="relative block">
                        <span className="material-symbols-outlined pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[16px]" style={{ color: 'var(--g-outline)' }}>
                            search
                        </span>
                        <input
                            ref={searchRef}
                            value={query}
                            onChange={e => setQuery(e.target.value)}
                            placeholder="Search sections & parents…"
                            className="w-full rounded-[10px] py-2 pl-9 pr-3 text-sm outline-none"
                            style={{ background: 'var(--oil-low)', border: '1px solid var(--gb-1)', color: 'var(--g-on-surface)' }}
                        />
                    </label>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto" style={{ borderTop: '1px solid var(--gb-1)' }}>
                    {filteredNew.length > 0 && (
                        <>
                            <p className="px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--g-accent)' }}>
                                New in this proposal
                            </p>
                            {filteredNew.map(d =>
                                renderRow(d.ref, { target: { ref: d.ref }, icon: 'create_new_folder', label: d.title, sub: d.pathLabel, depth: 0 }),
                            )}
                        </>
                    )}
                    <p className="px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--g-outline)' }}>
                        Existing Docs
                    </p>
                    {loading ? (
                        <div className="flex items-center justify-center gap-2 px-4 py-8 text-sm" style={{ color: 'var(--g-outline)' }}>
                            <span className="material-symbols-outlined animate-spin text-[18px]">progress_activity</span>
                            Loading destinations…
                        </div>
                    ) : error ? (
                        <div className="px-4 py-6 text-center text-sm" style={{ color: 'var(--g-error)' }}>{error}</div>
                    ) : filteredFolders.length === 0 ? (
                        <div className="px-4 py-6 text-center text-sm" style={{ color: 'var(--g-outline)' }}>No folders match “{query}”</div>
                    ) : (
                        filteredFolders.map(f =>
                            renderRow(`${f._id ?? 'root'}-${f.pathLabel}`, {
                                target: f._id === null ? { root: true } : { id: f._id },
                                icon: f._id === null ? 'home_storage' : f.depth === 1 ? 'topic' : 'folder',
                                label: f.label,
                                sub: f.pathLabel,
                                depth: f.depth,
                            }),
                        )
                    )}
                </div>
            </div>
        </div>
    );
}
