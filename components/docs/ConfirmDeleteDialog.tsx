'use client';

import { useEffect, useRef, useState } from 'react';

interface ConfirmDeleteDialogProps {
    /** Title of the doc being deleted — shown in the dialog body */
    docTitle: string;
    /** Number of children. If > 0 the dialog shows a blocker message instead of confirm. */
    childCount: number;
    /** Called when the user confirms deletion */
    onConfirm: () => void;
    /** Called when the user cancels or closes the dialog */
    onCancel: () => void;
}

/**
 * Modal delete confirmation dialog (oil-glass).
 *
 * If childCount > 0 it shows a blocker (no confirm offered).
 * If childCount === 0 it shows a confirmation step where the Delete button is
 * disabled for one frame to prevent accidental same-click fires.
 */
export function ConfirmDeleteDialog({
    docTitle,
    childCount,
    onConfirm,
    onCancel,
}: ConfirmDeleteDialogProps) {
    const [deleteEnabled, setDeleteEnabled] = useState(false);
    const backdropRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const id = requestAnimationFrame(() => setDeleteEnabled(true));
        return () => cancelAnimationFrame(id);
    }, []);

    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onCancel();
        };
        document.addEventListener('keydown', handler);
        return () => document.removeEventListener('keydown', handler);
    }, [onCancel]);

    const hasChildren = childCount > 0;

    return (
        <div
            ref={backdropRef}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            style={{ background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}
            onClick={e => {
                if (e.target === backdropRef.current) onCancel();
            }}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="delete-dialog-title"
                className="w-full max-w-md overflow-hidden rounded-2xl"
                style={{
                    background: 'var(--oil-lowest)',
                    border: '1px solid var(--gb-1)',
                    boxShadow: 'var(--g-shadow-1)',
                }}
            >
                <div
                    className="flex items-start justify-between gap-3 px-5 py-4"
                    style={{ borderBottom: '1px solid var(--gb-1)' }}
                >
                    <div className="flex items-center gap-3">
                        <span
                            className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full"
                            style={{ background: 'rgba(226,87,76,0.12)', color: 'var(--g-error)' }}
                        >
                            <span className="material-symbols-outlined text-[20px]">
                                {hasChildren ? 'folder_off' : 'delete'}
                            </span>
                        </span>
                        <h2
                            id="delete-dialog-title"
                            className="text-base font-semibold"
                            style={{ color: 'var(--g-on-surface)' }}
                        >
                            {hasChildren ? 'Cannot delete' : 'Delete page'}
                        </h2>
                    </div>
                    <button
                        type="button"
                        onClick={onCancel}
                        className="rounded-xl p-1.5 transition-colors hover:bg-[var(--oil-high)]"
                        style={{ color: 'var(--g-outline)' }}
                        aria-label="Close"
                    >
                        <span className="material-symbols-outlined text-[18px]">close</span>
                    </button>
                </div>

                <div className="px-5 py-4">
                    {hasChildren ? (
                        <p className="text-sm leading-relaxed" style={{ color: 'var(--g-on-surface-variant)' }}>
                            <span className="font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                                &quot;{docTitle}&quot;
                            </span>{' '}
                            contains{' '}
                            <span className="font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                                {childCount} item{childCount !== 1 ? 's' : ''}
                            </span>
                            . Remove all items before deleting this folder.
                        </p>
                    ) : (
                        <>
                            <p className="text-sm leading-relaxed" style={{ color: 'var(--g-on-surface-variant)' }}>
                                Delete{' '}
                                <span className="font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                                    &quot;{docTitle}&quot;
                                </span>
                                ?
                            </p>
                            <p className="mt-2 text-xs" style={{ color: 'var(--g-outline)' }}>
                                This can&apos;t be undone.
                            </p>
                        </>
                    )}
                </div>

                <div
                    className="flex justify-end gap-2 px-5 py-4"
                    style={{ borderTop: '1px solid var(--gb-1)' }}
                >
                    <button
                        type="button"
                        onClick={onCancel}
                        className="rounded-xl px-4 py-2 text-sm font-medium"
                        style={{
                            border: '1px solid var(--gb-1)',
                            background: 'transparent',
                            color: 'var(--g-on-surface-variant)',
                        }}
                    >
                        {hasChildren ? 'Got it' : 'Cancel'}
                    </button>
                    {!hasChildren && (
                        <button
                            type="button"
                            onClick={onConfirm}
                            disabled={!deleteEnabled}
                            className="rounded-xl px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50"
                            style={{
                                background: 'var(--g-error)',
                                color: '#fff',
                            }}
                        >
                            Delete
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
