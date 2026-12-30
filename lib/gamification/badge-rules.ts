type Counters = {
    streakCurrent: number;
    tasksCompleted: number;
    projectsCreated: number;
    resourcesUploaded: number;
    chatMessagesSent: number;
    meetingsOrganized: number;
    pointsAllTime: number;
};

export const BADGE_RULES: Array<{ id: string; check: (c: Counters) => boolean }> = [
    { id: 'streak_3',     check: c => c.streakCurrent >= 3 },
    { id: 'streak_7',     check: c => c.streakCurrent >= 7 },
    { id: 'streak_30',    check: c => c.streakCurrent >= 30 },
    { id: 'tasks_1',      check: c => c.tasksCompleted >= 1 },
    { id: 'tasks_10',     check: c => c.tasksCompleted >= 10 },
    { id: 'tasks_50',     check: c => c.tasksCompleted >= 50 },
    { id: 'tasks_100',    check: c => c.tasksCompleted >= 100 },
    { id: 'projects_1',   check: c => c.projectsCreated >= 1 },
    { id: 'projects_5',   check: c => c.projectsCreated >= 5 },
    { id: 'resources_5',  check: c => c.resourcesUploaded >= 5 },
    { id: 'chat_50',      check: c => c.chatMessagesSent >= 50 },
    { id: 'chat_200',     check: c => c.chatMessagesSent >= 200 },
    { id: 'meetings_5',   check: c => c.meetingsOrganized >= 5 },
    { id: 'points_100',   check: c => c.pointsAllTime >= 100 },
    { id: 'points_500',   check: c => c.pointsAllTime >= 500 },
    { id: 'points_1000',  check: c => c.pointsAllTime >= 1000 },
    { id: 'points_2500',  check: c => c.pointsAllTime >= 2500 },
    { id: 'points_5000',  check: c => c.pointsAllTime >= 5000 },
];
