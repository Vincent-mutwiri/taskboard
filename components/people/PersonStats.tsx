import type { PersonStats as PersonStatsData } from '@/lib/types/people.types';

export function PersonStats({ person }: { person: PersonStatsData }) {
    const stats = [
        { label: 'All-time points', value: person.points.allTime },
        { label: 'Weekly points', value: person.points.weekly },
        { label: 'Monthly points', value: person.points.monthly },
        { label: 'Rank', value: person.leaderboardRank.allTime ? `#${person.leaderboardRank.allTime}` : 'N/A' },
        { label: 'Tasks created', value: person.tasksCreated },
        { label: 'Tasks assigned', value: person.tasksAssigned },
        { label: 'Tasks completed', value: person.tasksCompleted },
        { label: 'Completion', value: `${person.completionPercentage}%` },
        { label: 'Bugs reported', value: person.bugsReported },
        { label: 'Bugs fixed', value: person.bugsFixed },
        { label: 'Projects created', value: person.projectsCreated },
        { label: 'Projects involved', value: person.projectsInvolved },
        { label: 'Current streak', value: `${person.streak.current}d` },
        { label: 'Longest streak', value: `${person.streak.longest}d` },
    ];

    return (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {stats.map(stat => (
                <div
                    key={stat.label}
                    className="rounded-2xl p-4"
                    style={{
                        background: 'var(--oil-lowest)',
                        border: '1px solid var(--gb-1)',
                        boxShadow: 'var(--g-shadow-1)',
                    }}
                >
                    <p className="text-xs font-medium" style={{ color: 'var(--g-outline)' }}>
                        {stat.label}
                    </p>
                    <p
                        className="mt-2 text-2xl font-semibold tracking-tight"
                        style={{ color: 'var(--g-on-surface)' }}
                    >
                        {stat.value}
                    </p>
                </div>
            ))}
        </div>
    );
}
