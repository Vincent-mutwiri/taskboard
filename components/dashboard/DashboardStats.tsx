import { ItemRepository } from '@/lib/db/repositories/item.repository';

interface DashboardStatsProps {
    userId: string;
}

export async function DashboardStats({ userId }: DashboardStatsProps) {
    const repo = new ItemRepository();

    // Fetch personal and team items in parallel
    const [myItems, allItems] = await Promise.all([
        repo.findByAssignee(userId),
        repo.findAll(),
    ]);

    // Personal stats
    const myOpenTasks = myItems.filter(i => i.type === 'task' && i.status !== 'done').length;
    const myOpenBugs = myItems.filter(i => i.type === 'bug' && i.status !== 'done').length;

    // Team-wide stats
    const teamInProgress = allItems.filter(i => i.status === 'in_progress').length;
    const teamBlocked = allItems.filter(i => i.status === 'blocked').length;
    const teamDoneToday = allItems.filter(i => {
        if (i.status !== 'done') return false;
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        return new Date(i.updatedAt) >= today;
    }).length;

    const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
    const stats = [
        {
            label: 'My open tasks',
            value: myOpenTasks,
            subtext: myOpenTasks > 0 ? 'to do' : 'all clear',
            icon: 'task_alt',
            color: 'text-green-500',
            bgColor: 'bg-green-500/10',
        },
        {
            label: 'My open bugs',
            value: myOpenBugs,
            subtext: myOpenBugs > 0 ? plural(myOpenBugs, 'needs fixing', 'need fixing') : 'clean',
            icon: 'bug_report',
            color: 'text-gray-400',
            bgColor: 'bg-gray-500/10',
        },
        {
            label: 'Team in progress',
            value: teamInProgress,
            subtext: plural(teamInProgress, 'item', 'items'),
            icon: 'sync',
            color: 'text-blue-500',
            bgColor: 'bg-blue-500/10',
        },
        {
            label: 'Team blocked',
            value: teamBlocked,
            subtext: teamBlocked > 0 ? 'needs attention' : 'nothing blocked',
            icon: 'block',
            color: 'text-red-500',
            bgColor: 'bg-red-500/10',
        },
        {
            label: 'Completed today',
            value: teamDoneToday,
            subtext: teamDoneToday > 0 ? plural(teamDoneToday, 'item', 'items') : 'none yet',
            icon: 'check_circle',
            color: 'text-purple-500',
            bgColor: 'bg-purple-500/10',
        },
    ];

    return (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 xl:grid-cols-5">
            {stats.map((stat, index) => (
                <StatCard key={stat.label} {...stat} wide={index === stats.length - 1} />
            ))}
        </div>
    );
}

function StatCard({
    label,
    value,
    subtext,
    icon,
    color,
    bgColor,
    wide,
}: {
    label: string;
    value: number;
    subtext: string;
    icon: string;
    color: string;
    bgColor: string;
    wide: boolean;
}) {
    return (
        <div
            className={`flex min-w-0 items-start justify-between gap-2 rounded-lg p-3 sm:p-4 ${wide ? 'col-span-2 sm:col-span-1' : ''}`}
            style={{
                background: 'var(--oil-lowest)',
                border: '1px solid var(--gb-1)',
                boxShadow: 'var(--g-shadow-1)',
            }}
        >
            <div className="min-w-0">
                <p
                    className="truncate text-[10.5px] font-semibold uppercase tracking-wider sm:text-[11px]"
                    style={{ color: 'var(--g-outline)', fontFamily: 'var(--font-jetbrains), monospace' }}
                >
                    {label}
                </p>
                <p className="mt-1.5 flex items-baseline gap-1.5">
                    <span
                        className="text-[24px] font-bold leading-none sm:text-[28px]"
                        style={{ color: 'var(--g-on-surface)', fontFamily: 'var(--font-jetbrains), monospace' }}
                    >
                        {value}
                    </span>
                    <span className="truncate text-[12px]" style={{ color: 'var(--g-on-surface-variant)' }}>
                        {subtext}
                    </span>
                </p>
            </div>
            <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md sm:h-8 sm:w-8 ${bgColor}`}>
                <span className={`material-symbols-outlined text-[17px] ${color}`}>{icon}</span>
            </div>
        </div>
    );
}
