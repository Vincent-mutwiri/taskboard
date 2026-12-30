export interface BadgeDefinition {
    id: string;
    name: string;
    description: string;
    /** Material Symbols Outlined icon name */
    icon: string;
    category: 'streak' | 'tasks' | 'projects' | 'resources' | 'chat' | 'meetings' | 'points';
}

export const BADGE_DEFINITIONS: BadgeDefinition[] = [
    {
        id: 'streak_3',
        name: 'On a Roll',
        description: 'Maintained a 3-day activity streak',
        icon: 'local_fire_department',
        category: 'streak',
    },
    {
        id: 'streak_7',
        name: 'Consistent',
        description: 'Maintained a 7-day activity streak',
        icon: 'local_fire_department',
        category: 'streak',
    },
    {
        id: 'streak_30',
        name: 'Unstoppable',
        description: 'Maintained a 30-day activity streak',
        icon: 'bolt',
        category: 'streak',
    },
    {
        id: 'tasks_1',
        name: 'First Step',
        description: 'Completed your first task',
        icon: 'check_circle',
        category: 'tasks',
    },
    {
        id: 'tasks_10',
        name: 'Getting Things Done',
        description: 'Completed 10 tasks',
        icon: 'task_alt',
        category: 'tasks',
    },
    {
        id: 'tasks_50',
        name: 'Task Master',
        description: 'Completed 50 tasks',
        icon: 'military_tech',
        category: 'tasks',
    },
    {
        id: 'tasks_100',
        name: 'Legend',
        description: 'Completed 100 tasks',
        icon: 'workspace_premium',
        category: 'tasks',
    },
    {
        id: 'projects_1',
        name: 'Kickstarter',
        description: 'Created your first project',
        icon: 'rocket_launch',
        category: 'projects',
    },
    {
        id: 'projects_5',
        name: 'Builder',
        description: 'Created 5 projects',
        icon: 'apartment',
        category: 'projects',
    },
    {
        id: 'resources_5',
        name: 'Resource Sharer',
        description: 'Uploaded 5 resources',
        icon: 'inventory_2',
        category: 'resources',
    },
    {
        id: 'chat_50',
        name: 'Connector',
        description: 'Sent 50 chat messages',
        icon: 'forum',
        category: 'chat',
    },
    {
        id: 'chat_200',
        name: 'Communicator',
        description: 'Sent 200 chat messages',
        icon: 'record_voice_over',
        category: 'chat',
    },
    {
        id: 'meetings_5',
        name: 'Meeting Organizer',
        description: 'Organized 5 meetings',
        icon: 'event',
        category: 'meetings',
    },
    {
        id: 'points_100',
        name: 'Rising Star',
        description: 'Earned 100 total points',
        icon: 'star',
        category: 'points',
    },
    {
        id: 'points_500',
        name: 'High Achiever',
        description: 'Earned 500 total points',
        icon: 'stars',
        category: 'points',
    },
    {
        id: 'points_1000',
        name: 'Top Performer',
        description: 'Earned 1,000 total points',
        icon: 'diamond',
        category: 'points',
    },
    {
        id: 'points_2500',
        name: 'Elite',
        description: 'Earned 2,500 total points',
        icon: 'emoji_events',
        category: 'points',
    },
    {
        id: 'points_5000',
        name: 'Legendary',
        description: 'Earned 5,000 total points',
        icon: 'trophy',
        category: 'points',
    },
];

export const BADGE_MAP = new Map(BADGE_DEFINITIONS.map(b => [b.id, b]));

export function getBadgeDefinition(id: string): BadgeDefinition | undefined {
    return BADGE_MAP.get(id);
}
