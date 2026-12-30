'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Calendar as CalIcon, Trash2, Edit3 } from 'lucide-react';
import type { CalendarMilestone } from '@/lib/types/calendar.types';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function localDateKey(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function milestoneDateKey(iso: string): string {
    return localDateKey(new Date(iso));
}

function monthRangeIso(year: number, month: number): { from: string; to: string } {
    const from = new Date(year, month, 1, 0, 0, 0, 0);
    const to = new Date(year, month + 1, 0, 23, 59, 59, 999);
    return { from: from.toISOString(), to: to.toISOString() };
}

function formatTodayLong(now: Date): string {
    return now.toLocaleDateString(undefined, {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
    });
}

function formatMonthYear(year: number, month: number): string {
    return new Date(year, month, 1).toLocaleDateString(undefined, {
        month: 'long',
        year: 'numeric',
    });
}

function formatTime(iso: string): string {
    return new Date(iso).toLocaleTimeString(undefined, {
        hour: 'numeric',
        minute: '2-digit',
    });
}

function dayDotClasses(
    kind: CalendarMilestone['kind'],
    isSelected: boolean
): string {
    const base = 'h-1.5 w-1.5 rounded-full';
    if (isSelected) {
        const map: Record<CalendarMilestone['kind'], string> = {
            meeting: `${base} bg-white`,
            deadline: `${base} bg-amber-200`,
            task_created: `${base} bg-sky-200`,
            task_completed: `${base} bg-emerald-200`,
        };
        return map[kind];
    }
    const map: Record<CalendarMilestone['kind'], string> = {
        meeting: `${base} bg-violet-500 dark:bg-violet-400`,
        deadline: `${base} bg-amber-500 dark:bg-amber-400`,
        task_created: `${base} bg-sky-500 dark:bg-sky-400`,
        task_completed: `${base} bg-emerald-500 dark:bg-emerald-400`,
    };
    return map[kind];
}

export function DashboardCalendar() {
    const [viewYear, setViewYear] = useState(() => new Date().getFullYear());
    const [viewMonth, setViewMonth] = useState(() => new Date().getMonth());
    const [milestones, setMilestones] = useState<CalendarMilestone[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedKey, setSelectedKey] = useState(() => localDateKey(new Date()));
    const [selectedTasks, setSelectedTasks] = useState<Set<string>>(new Set());
    const [selectMode, setSelectMode] = useState(false);

    const today = new Date();
    const todayKey = localDateKey(today);

    const byDay = useMemo(() => {
        const map = new Map<string, CalendarMilestone[]>();
        for (const m of milestones) {
            const key = milestoneDateKey(m.at);
            const list = map.get(key) ?? [];
            list.push(m);
            map.set(key, list);
        }
        for (const [, list] of map) {
            list.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
        }
        return map;
    }, [milestones]);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const { from, to } = monthRangeIso(viewYear, viewMonth);
            const params = new URLSearchParams({ from, to });
            const res = await fetch(`/api/calendar/milestones?${params}`, {
                credentials: 'same-origin',
            });
            if (!res.ok) {
                setMilestones([]);
                return;
            }
            const data = (await res.json()) as { milestones?: CalendarMilestone[] };
            setMilestones(data.milestones ?? []);
        } catch {
            setMilestones([]);
        } finally {
            setLoading(false);
        }
    }, [viewYear, viewMonth]);

    useEffect(() => {
        void load();
    }, [load]);

    useEffect(() => {
        const t = new Date();
        const isCurrentMonth =
            viewYear === t.getFullYear() && viewMonth === t.getMonth();
        setSelectedKey(
            isCurrentMonth
                ? localDateKey(t)
                : localDateKey(new Date(viewYear, viewMonth, 1))
        );
    }, [viewYear, viewMonth]);

    const calendarCells = useMemo(() => {
        const first = new Date(viewYear, viewMonth, 1);
        const startPad = first.getDay();
        const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
        const cells: { day: number | null; key: string | null }[] = [];
        for (let i = 0; i < startPad; i++) {
            cells.push({ day: null, key: null });
        }
        for (let d = 1; d <= daysInMonth; d++) {
            const key = localDateKey(new Date(viewYear, viewMonth, d));
            cells.push({ day: d, key });
        }
        return cells;
    }, [viewYear, viewMonth]);

    const goPrev = () => {
        setViewMonth(m => {
            if (m === 0) {
                setViewYear(y => y - 1);
                return 11;
            }
            return m - 1;
        });
    };

    const goNext = () => {
        setViewMonth(m => {
            if (m === 11) {
                setViewYear(y => y + 1);
                return 0;
            }
            return m + 1;
        });
    };

    const goThisMonth = () => {
        const t = new Date();
        setViewYear(t.getFullYear());
        setViewMonth(t.getMonth());
        setSelectedKey(localDateKey(t));
    };

    const selectedList = selectedKey ? byDay.get(selectedKey) ?? [] : [];

    const handleCheckboxToggle = (id: string) => {
        setSelectedTasks(prev => {
            const next = new Set(prev);
            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }
            return next;
        });
    };

    const handleSelectAll = () => {
        const taskIds = selectedList.map(m => m.id);
        if (selectedTasks.size === taskIds.length && taskIds.every(id => selectedTasks.has(id))) {
            setSelectedTasks(new Set());
        } else {
            setSelectedTasks(new Set(taskIds));
        }
    };

    const handleBulkDelete = async () => {
        if (selectedTasks.size === 0) return;
        if (!confirm(`Delete ${selectedTasks.size} selected task${selectedTasks.size > 1 ? 's' : ''}?`)) return;
        
        // TODO: Implement actual bulk delete API call
        console.log('Bulk delete:', Array.from(selectedTasks));
        setSelectedTasks(new Set());
        void load();
    };

    const handleEdit = (id: string) => {
        // TODO: Implement edit functionality
        console.log('Edit task:', id);
    };

    const handleStatusChange = (id: string) => {
        // TODO: Implement status change functionality
        console.log('Change status for task:', id);
    };

    return (
        <div
            className="@container overflow-hidden rounded-lg"
            style={{
                background: 'var(--oil-lowest)',
                border: '1px solid var(--gb-1)',
                boxShadow: 'var(--g-shadow-1)',
            }}
        >
            <div 
                className="flex items-start justify-between gap-3 px-4 py-3" 
                style={{ borderBottom: '1px solid var(--gb-1)' }}
            >
                <div className="flex min-w-0 items-start gap-3">
                    <div
                        className="hidden h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg @md:flex"
                        style={{ background: 'var(--oil-low)' }}
                    >
                        <span className="material-symbols-outlined text-[20px]" style={{ color: 'var(--g-on-surface)' }}>
                            calendar_month
                        </span>
                    </div>
                    <div className="min-w-0">
                        <h2
                            className="text-[15px] font-semibold leading-tight"
                            style={{ color: 'var(--g-on-surface)' }}
                        >
                            Schedule & milestones
                        </h2>
                        <p className="mt-0.5 text-[12px]" style={{ color: 'var(--g-on-surface-variant)' }}>
                            Today is{' '}
                            <span className="font-medium" style={{ color: 'var(--g-on-surface)' }}>
                                {formatTodayLong(today)}
                            </span>
                            <span className="hidden @lg:inline">
                                . Due dates apply only to open tasks; completed tasks show created and done days instead.
                            </span>
                        </p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={goThisMonth}
                    className="btn-oil-ghost shrink-0 whitespace-nowrap"
                    style={{ padding: '0.375rem 0.75rem', fontSize: '12px' }}
                >
                    Jump to today
                </button>
            </div>

            <div className="grid gap-4 p-3 @md:p-4 @2xl:grid-cols-[minmax(0,1fr)_minmax(0,300px)]">
                <div>
                    <div className="mb-3 flex items-center justify-between gap-2">
                        <button
                            type="button"
                            onClick={goPrev}
                            className="rounded-md p-1.5 transition-colors"
                            style={{ color: 'var(--g-on-surface-variant)', background: 'transparent' }}
                            aria-label="Previous month"
                        >
                            <ChevronLeft className="h-5 w-5" />
                        </button>
                        <p
                            className="text-[14px] font-semibold"
                            style={{ color: 'var(--g-primary)' }}
                        >
                            {formatMonthYear(viewYear, viewMonth)}
                        </p>
                        <button
                            type="button"
                            onClick={goNext}
                            className="rounded-md p-1.5 transition-colors"
                            style={{ color: 'var(--g-on-surface-variant)', background: 'transparent' }}
                            aria-label="Next month"
                        >
                            <ChevronRight className="h-5 w-5" />
                        </button>
                    </div>

                    <div className="grid grid-cols-7 gap-0.5 text-center text-[11px] font-medium" style={{ color: 'var(--g-on-surface-variant)' }}>
                        {WEEKDAYS.map(d => (
                            <div key={d} className="py-1">
                                {d}
                            </div>
                        ))}
                    </div>

                    {loading ? (
                        <div className="flex justify-center py-12">
                            <div className="h-7 w-7 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
                        </div>
                    ) : (
                        <div className="grid grid-cols-7 gap-0.5">
                            {calendarCells.map((cell, i) => {
                                if (cell.day === null || !cell.key) {
                                    return <div key={`empty-${i}`} className="h-10 @xl:h-12" />;
                                }
                                const isToday = cell.key === todayKey;
                                const isSelected = cell.key === selectedKey;
                                const dayEvents = byDay.get(cell.key) ?? [];
                                const kindsPresent = new Set(dayEvents.map(e => e.kind));
                                const dotOrder: CalendarMilestone['kind'][] = [
                                    'meeting',
                                    'deadline',
                                    'task_created',
                                    'task_completed',
                                ];
                                const dots = dotOrder.filter(k => kindsPresent.has(k));

                                return (
                                    <button
                                        key={cell.key}
                                        type="button"
                                        onClick={() => setSelectedKey(cell.key!)}
                                        className={[
                                            'relative flex h-10 flex-col items-center justify-center rounded-md p-0.5 text-sm transition-colors @xl:h-12',
                                            isSelected
                                                ? 'text-white ring-2 ring-offset-2'
                                                : 'hover:bg-opacity-50',
                                            isToday && !isSelected
                                                ? 'ring-1'
                                                : '',
                                        ].join(' ')}
                                        style={{
                                            background: isSelected ? 'var(--g-accent)' : (isToday && !isSelected ? 'transparent' : 'transparent'),
                                            color: isSelected ? 'var(--g-on-primary)' : 'var(--g-on-surface)',
                                            '--tw-ring-color': isSelected ? 'var(--g-accent)' : (isToday ? 'var(--g-accent)' : 'transparent'),
                                            '--tw-ring-offset-color': 'var(--oil-base)',
                                        } as React.CSSProperties}
                                    >
                                        <span className="leading-none">{cell.day}</span>
                                        {dots.length > 0 && (
                                            <span
                                                className="mt-0.5 flex max-w-full flex-wrap justify-center gap-0.5"
                                                aria-hidden
                                            >
                                                {dots.map(k => (
                                                    <span key={k} className={dayDotClasses(k, isSelected)} />
                                                ))}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-gray-500 dark:text-gray-400">
                        <span className="inline-flex items-center gap-1.5">
                            <span className="h-1.5 w-1.5 rounded-full bg-violet-500 dark:bg-violet-400" />
                            Meeting
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-500 dark:bg-amber-400" />
                            Due (open)
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                            <span className="h-1.5 w-1.5 rounded-full bg-sky-500 dark:bg-sky-400" />
                            Created
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
                            Done
                        </span>
                    </div>
                </div>

                <div className="rounded-lg p-3" style={{ border: '1px solid var(--oil-highest)', background: 'var(--oil-low)' }}>
                    <div className="flex items-center justify-between mb-2">
                        <p
                            className="text-[11px] font-semibold uppercase tracking-[0.08em]"
                            style={{ 
                                color: 'var(--g-on-surface-variant)',
                                fontFamily: "var(--font-jetbrains, 'JetBrains Mono', monospace)",
                            }}
                        >
                            {selectedKey
                                ? new Date(selectedKey + 'T12:00:00').toLocaleDateString(undefined, {
                                      weekday: 'long',
                                      month: 'long',
                                      day: 'numeric',
                                  })
                                : 'Select a day'}
                        </p>
                        {selectedList.length > 0 && (
                            <div className="flex items-center gap-1.5">
                                <button
                                    onClick={handleSelectAll}
                                    className="text-[10.5px] px-2 py-1 rounded-md font-medium transition-colors"
                                    style={{ 
                                        color: 'var(--g-accent)',
                                        background: selectedTasks.size === selectedList.length ? 'var(--g-accent-dim)' : 'transparent',
                                        border: '1px solid var(--oil-highest)',
                                    }}
                                >
                                    {selectedTasks.size === selectedList.length ? 'Deselect all' : 'Select all'}
                                </button>
                                {selectedTasks.size > 0 && (
                                    <>
                                        <button
                                            onClick={handleBulkDelete}
                                            className="w-7 h-7 rounded-md transition-colors flex items-center justify-center"
                                            style={{ 
                                                color: 'var(--g-error)',
                                                background: 'rgba(226,87,76,0.1)',
                                                border: '1px solid var(--g-error)',
                                            }}
                                            title={`Delete ${selectedTasks.size} selected task${selectedTasks.size > 1 ? 's' : ''}`}
                                        >
                                            <Trash2 size={14} strokeWidth={2} />
                                        </button>
                                        {selectedTasks.size === 1 && (
                                            <button
                                                onClick={() => {
                                                    const id = Array.from(selectedTasks)[0];
                                                    handleEdit(id);
                                                }}
                                                className="w-7 h-7 rounded-md transition-colors flex items-center justify-center"
                                                style={{ 
                                                    color: 'var(--g-accent)',
                                                    background: 'var(--g-accent-dim)',
                                                    border: '1px solid var(--g-accent)',
                                                }}
                                                title="Edit task"
                                            >
                                                <Edit3 size={13} strokeWidth={2} />
                                            </button>
                                        )}
                                    </>
                                )}
                            </div>
                        )}
                    </div>
                    {selectedList.length === 0 ? (
                        <p className="text-sm text-gray-500 dark:text-gray-400" style={{ color: 'var(--g-on-surface-variant)' }}>
                            Nothing on this day — no tasks or meetings.
                        </p>
                    ) : (
                        <ul className="max-h-[280px] space-y-2 overflow-y-auto pr-1">
                            {selectedList.map(m => {
                                const itemHref = `/dashboard?itemId=${encodeURIComponent(m.id)}`;
                                const isSelected = selectedTasks.has(m.id);
                                
                                if (m.kind === 'deadline') {
                                    return (
                                        <li key={`deadline-${m.id}`} className="flex items-start gap-2">
                                            <input
                                                type="checkbox"
                                                checked={isSelected}
                                                onChange={() => handleCheckboxToggle(m.id)}
                                                onClick={(e) => e.stopPropagation()}
                                                className="mt-1.5 w-4 h-4 rounded flex-shrink-0 cursor-pointer"
                                                style={{
                                                    accentColor: 'var(--g-accent)',
                                                }}
                                            />
                                            <Link
                                                href={itemHref}
                                                className="flex-1 block rounded-md border px-2.5 py-2 text-left text-sm transition-colors"
                                                style={{
                                                    borderColor: 'rgba(251,191,36,0.3)',
                                                    background: 'rgba(251,191,36,0.1)',
                                                }}
                                            >
                                                <span className="font-medium" style={{ color: 'var(--g-on-surface)' }}>
                                                    {m.title}
                                                </span>
                                                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px]" style={{ color: '#FFC107' }}>
                                                    <span>
                                                        Due {formatTime(m.at)}
                                                        {m.itemType ? ` · ${m.itemType}` : ''}
                                                    </span>
                                                    {m.projectName && (
                                                        <span style={{ color: 'var(--g-on-surface-variant)' }}>
                                                            · {m.projectName}
                                                        </span>
                                                    )}
                                                </span>
                                            </Link>
                                        </li>
                                    );
                                }
                                if (m.kind === 'task_created') {
                                    return (
                                        <li key={`task_created-${m.id}`} className="flex items-start gap-2">
                                            <input
                                                type="checkbox"
                                                checked={isSelected}
                                                onChange={() => handleCheckboxToggle(m.id)}
                                                onClick={(e) => e.stopPropagation()}
                                                className="mt-1.5 w-4 h-4 rounded flex-shrink-0 cursor-pointer"
                                                style={{
                                                    accentColor: 'var(--g-accent)',
                                                }}
                                            />
                                            <Link
                                                href={itemHref}
                                                className="flex-1 block rounded-md border px-2.5 py-2 text-left text-sm transition-colors"
                                                style={{
                                                    borderColor: 'rgba(14,165,233,0.3)',
                                                    background: 'rgba(14,165,233,0.1)',
                                                }}
                                            >
                                                <span className="font-medium" style={{ color: 'var(--g-on-surface)' }}>
                                                    {m.title}
                                                </span>
                                                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px]" style={{ color: '#0EA5E9' }}>
                                                    <span>
                                                        Created {formatTime(m.at)}
                                                        {m.itemType ? ` · ${m.itemType}` : ''}
                                                    </span>
                                                    {m.projectName && (
                                                        <span style={{ color: 'var(--g-on-surface-variant)' }}>
                                                            · {m.projectName}
                                                        </span>
                                                    )}
                                                </span>
                                            </Link>
                                        </li>
                                    );
                                }
                                if (m.kind === 'task_completed') {
                                    return (
                                        <li key={`task_completed-${m.id}`} className="flex items-start gap-2">
                                            <input
                                                type="checkbox"
                                                checked={isSelected}
                                                onChange={() => handleCheckboxToggle(m.id)}
                                                onClick={(e) => e.stopPropagation()}
                                                className="mt-1.5 w-4 h-4 rounded flex-shrink-0 cursor-pointer"
                                                style={{
                                                    accentColor: 'var(--g-accent)',
                                                }}
                                            />
                                            <Link
                                                href={itemHref}
                                                className="flex-1 block rounded-md border px-2.5 py-2 text-left text-sm transition-colors"
                                                style={{
                                                    borderColor: 'rgba(79,163,126,0.3)',
                                                    background: 'rgba(79,163,126,0.1)',
                                                }}
                                            >
                                                <span className="font-medium" style={{ color: 'var(--g-on-surface)' }}>
                                                    {m.title}
                                                </span>
                                                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px]" style={{ color: 'var(--g-done)' }}>
                                                    <span>
                                                        Marked done {formatTime(m.at)}
                                                        {m.itemType ? ` · ${m.itemType}` : ''}
                                                    </span>
                                                    {m.projectName && (
                                                        <span style={{ color: 'var(--g-on-surface-variant)' }}>
                                                            · {m.projectName}
                                                        </span>
                                                    )}
                                                </span>
                                            </Link>
                                        </li>
                                    );
                                }
                                return (
                                    <li key={`meeting-${m.id}`} className="flex items-start gap-2">
                                        <input
                                            type="checkbox"
                                            checked={isSelected}
                                            onChange={() => handleCheckboxToggle(m.id)}
                                            onClick={(e) => e.stopPropagation()}
                                            className="mt-1.5 w-4 h-4 rounded flex-shrink-0 cursor-pointer"
                                            style={{
                                                accentColor: 'var(--g-accent)',
                                            }}
                                        />
                                        <Link
                                            href="/meetings"
                                            className="flex-1 block rounded-md border px-2.5 py-2 text-left text-sm transition-colors"
                                            style={{
                                                borderColor: 'rgba(139,92,246,0.3)',
                                                background: 'rgba(139,92,246,0.1)',
                                            }}
                                        >
                                            <span className="font-medium" style={{ color: 'var(--g-on-surface)' }}>
                                                {m.title}
                                            </span>
                                            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px]" style={{ color: '#8B5CF6' }}>
                                                <span>
                                                    {formatTime(m.at)}
                                                    {m.durationMinutes != null
                                                        ? ` · ${m.durationMinutes} min`
                                                        : ''}
                                                </span>
                                                {m.projectName && (
                                                    <span style={{ color: 'var(--g-on-surface-variant)' }}>
                                                        · {m.projectName}
                                                    </span>
                                                )}
                                            </span>
                                        </Link>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            </div>
        </div>
    );
}
