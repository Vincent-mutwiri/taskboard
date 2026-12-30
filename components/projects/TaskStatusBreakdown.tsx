import { TaskStatusBreakdown as TaskStatusBreakdownData } from '@/lib/types/project.types';

interface TaskStatusBreakdownProps {
    breakdown: TaskStatusBreakdownData;
    totalTasks: number;
}

const STATUS_ROWS: Array<{
    key: keyof TaskStatusBreakdownData;
    label: string;
    barClassName: string;
}> = [
    { key: 'todo', label: 'To Do', barClassName: 'bg-blue-500' },
    { key: 'in_progress', label: 'In Progress', barClassName: 'bg-amber-500' },
    { key: 'blocked', label: 'Blocked', barClassName: 'bg-red-500' },
    { key: 'done', label: 'Done', barClassName: 'bg-emerald-500' },
];

export function TaskStatusBreakdown({ breakdown, totalTasks }: TaskStatusBreakdownProps) {
    const visibleRows = STATUS_ROWS.filter(row => breakdown[row.key] > 0);

    if (visibleRows.length === 0) {
        return null;
    }

    return (
        <div className="my-4 border-t border-gray-100 pt-3 dark:border-gray-800">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                Task status
            </div>
            <div className="space-y-2">
                {visibleRows.map(row => {
                    const count = breakdown[row.key];
                    const percentage = totalTasks > 0 ? Math.round((count / totalTasks) * 100) : 0;

                    return (
                        <div key={row.key} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="min-w-0 truncate text-gray-700 dark:text-gray-300">
                                    {row.label}
                                </span>
                                <span className="shrink-0 text-gray-500 dark:text-gray-400">
                                    {count} {count === 1 ? 'task' : 'tasks'}
                                </span>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-800">
                                <div
                                    className={`h-full rounded-full transition-all ${row.barClassName}`}
                                    style={{ width: `${percentage}%` }}
                                />
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
