'use client';

import { useState, useEffect, useCallback } from 'react';
import { ChevronDown, ChevronUp, Lightbulb, X, CheckSquare } from 'lucide-react';
import { docsGuidance, fallbackGuidance, type GuidanceEntry } from '@/lib/docsGuidance.config';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function storageKey(sectionSlug: string) {
    return `docs-guidance-dismissed:${sectionSlug}`;
}

function readDismissed(sectionSlug: string): boolean {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem(storageKey(sectionSlug)) === 'true';
}

function writeDismissed(sectionSlug: string, value: boolean) {
    if (typeof window === 'undefined') return;
    if (value) {
        localStorage.setItem(storageKey(sectionSlug), 'true');
    } else {
        localStorage.removeItem(storageKey(sectionSlug));
    }
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface DocGuidanceBannerProps {
    /** Top-level section slug, e.g. "authentication", "api-reference" */
    sectionSlug: string;
    /** Pass true when the editor is open (Add / Edit mode) */
    isEditing: boolean;
}

// ---------------------------------------------------------------------------
// Banner body
// ---------------------------------------------------------------------------

function BannerBody({ guidance }: { guidance: GuidanceEntry }) {
    return (
        <div className="mt-4 grid gap-6 sm:grid-cols-[1fr_1fr_1fr]">
            {/* Suggested outline */}
            <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                    Suggested outline
                </p>
                <ol className="space-y-1.5">
                    {guidance.suggestedOutline.map((item, i) => (
                        <li key={i} className="flex items-start gap-2 text-sm text-gray-700 dark:text-gray-300">
                            <CheckSquare className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-amber-500 dark:text-amber-400" />
                            <span>{item}</span>
                        </li>
                    ))}
                </ol>
            </div>

            {/* Do tips */}
            <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-green-700 dark:text-green-400">
                    Do
                </p>
                <ul className="space-y-1.5">
                    {guidance.doTips.map((tip, i) => (
                        <li key={i} className="flex items-start gap-2 text-sm text-gray-700 dark:text-gray-300">
                            <span className="mt-1 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-green-500" />
                            {tip}
                        </li>
                    ))}
                </ul>
            </div>

            {/* Don't tips */}
            <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-red-600 dark:text-red-400">
                    Don&apos;t
                </p>
                <ul className="space-y-1.5">
                    {guidance.dontTips.map((tip, i) => (
                        <li key={i} className="flex items-start gap-2 text-sm text-gray-700 dark:text-gray-300">
                            <span className="mt-1 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-red-400" />
                            {tip}
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    );
}

// ---------------------------------------------------------------------------
// Toolbar tips button (shown when banner is dismissed/collapsed)
// ---------------------------------------------------------------------------

export function DocGuidanceTipsButton({
    sectionSlug,
    onClick,
}: {
    sectionSlug: string;
    onClick: () => void;
}) {
    // Only render on client — avoids hydration mismatch with localStorage
    const [mounted, setMounted] = useState(false);
    useEffect(() => setMounted(true), []);
    if (!mounted) return null;

    return (
        <button
            type="button"
            onClick={onClick}
            title={`Writing tips for "${sectionSlug}"`}
            className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-700 transition-colors hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-400 dark:hover:bg-amber-950/50"
        >
            <Lightbulb className="h-3.5 w-3.5" />
            Tips
        </button>
    );
}

// ---------------------------------------------------------------------------
// Main banner
// ---------------------------------------------------------------------------

export function DocGuidanceBanner({ sectionSlug, isEditing }: DocGuidanceBannerProps) {
    const guidance = docsGuidance[sectionSlug] ?? fallbackGuidance;

    // Hydration-safe: start with `null` (unknown) then read localStorage once mounted
    const [dismissed, setDismissed] = useState<boolean | null>(null);
    const [collapsed, setCollapsed] = useState(false);

    useEffect(() => {
        const wasDismissed = readDismissed(sectionSlug);
        setDismissed(wasDismissed);
        // Start expanded unless previously dismissed
        setCollapsed(wasDismissed);
    }, [sectionSlug]);

    const handleDismissToggle = useCallback(
        (e: React.ChangeEvent<HTMLInputElement>) => {
            const checked = e.target.checked;
            setDismissed(checked);
            writeDismissed(sectionSlug, checked);
            if (checked) setCollapsed(true);
        },
        [sectionSlug],
    );

    const handleReopen = useCallback(() => {
        setCollapsed(false);
        setDismissed(false);
        writeDismissed(sectionSlug, false);
    }, [sectionSlug]);

    // Don't render anything until we've read localStorage (avoids flash)
    if (dismissed === null) return null;

    // Not in editing mode — only show the small Tips button if dismissed/collapsed
    if (!isEditing) {
        if (dismissed || collapsed) {
            return (
                <div className="mb-3 flex justify-end">
                    <DocGuidanceTipsButton sectionSlug={sectionSlug} onClick={handleReopen} />
                </div>
            );
        }
        return null;
    }

    // Editing mode: show the Tips button stub when collapsed/dismissed
    if (dismissed || collapsed) {
        return (
            <div className="mb-4 flex justify-end">
                <DocGuidanceTipsButton sectionSlug={sectionSlug} onClick={handleReopen} />
            </div>
        );
    }

    return (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50/60 dark:border-amber-800/50 dark:bg-amber-950/20">
            {/* Header row */}
            <div className="flex items-center gap-3 px-4 py-3">
                <Lightbulb className="h-4 w-4 flex-shrink-0 text-amber-500 dark:text-amber-400" />

                <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-amber-900 dark:text-amber-200">
                        {guidance.title}
                    </p>
                    <p className="text-xs text-amber-700 dark:text-amber-400">{guidance.description}</p>
                </div>

                <div className="flex flex-shrink-0 items-center gap-3">
                    {/* Dismiss persistently */}
                    <label className="flex cursor-pointer items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                        <input
                            type="checkbox"
                            checked={dismissed ?? false}
                            onChange={handleDismissToggle}
                            className="h-3.5 w-3.5 accent-amber-500"
                        />
                        Don&apos;t show again
                    </label>

                    {/* Collapse toggle */}
                    <button
                        type="button"
                        onClick={() => setCollapsed(c => !c)}
                        className="rounded p-0.5 text-amber-600 hover:bg-amber-100 dark:text-amber-400 dark:hover:bg-amber-900/40"
                        aria-label={collapsed ? 'Expand writing tips' : 'Collapse writing tips'}
                    >
                        {collapsed ? (
                            <ChevronDown className="h-4 w-4" />
                        ) : (
                            <ChevronUp className="h-4 w-4" />
                        )}
                    </button>

                    {/* Close (same as collapse) */}
                    <button
                        type="button"
                        onClick={() => setCollapsed(true)}
                        className="rounded p-0.5 text-amber-500 hover:bg-amber-100 dark:text-amber-400 dark:hover:bg-amber-900/40"
                        aria-label="Close writing tips"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>
            </div>

            {/* Collapsible body */}
            {!collapsed && (
                <div className="border-t border-amber-200 px-4 pb-4 pt-3 dark:border-amber-800/50">
                    <BannerBody guidance={guidance} />
                </div>
            )}
        </div>
    );
}
