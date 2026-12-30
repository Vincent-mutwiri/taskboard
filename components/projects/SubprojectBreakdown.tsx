import { ProjectStatsBreakdown } from '@/lib/types/project.types';

interface SubprojectBreakdownProps {
    breakdown: ProjectStatsBreakdown[];
}

function getCompletionPercentage(item: ProjectStatsBreakdown): number {
    return item.totalTasksCount > 0
        ? Math.round((item.completedTasksCount / item.totalTasksCount) * 100)
        : 0;
}

export function SubprojectBreakdown({ breakdown }: SubprojectBreakdownProps) {
    if (breakdown.length === 0) {
        return null;
    }

    return (
        <div className="my-4 border-t border-gray-100 pt-3 dark:border-gray-800">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                Task breakdown
            </div>
            <div className="max-h-40 space-y-2 overflow-y-auto pr-1">
                {breakdown.map(item => {
                    const completionPercentage = getCompletionPercentage(item);

                    return (
                        <div key={item.projectId} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="min-w-0 truncate text-gray-700 dark:text-gray-300">
                                    {item.projectName}
                                </span>
                                <span className="shrink-0 text-gray-500 dark:text-gray-400">
                                    {item.completedTasksCount}/{item.totalTasksCount} tasks
                                </span>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-800">
                                <div
                                    className="h-full rounded-full bg-blue-500 transition-all"
                                    style={{ width: `${completionPercentage}%` }}
                                />
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
