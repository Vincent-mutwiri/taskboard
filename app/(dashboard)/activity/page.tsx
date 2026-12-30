import { getSession } from '@/lib/auth/session';
import { redirect } from 'next/navigation';
import { ActivityService } from '@/lib/services/activity.service';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import { ActivityFeedClient } from '@/components/activity/ActivityFeedClient';

export default async function ActivityPage() {
    const session = await getSession();
    if (!session.isAuthenticated) {
        redirect('/login');
    }

    const activityService = new ActivityService();
    const userRepository = new UserRepository();

    const user = await userRepository.findById(session.userId);
    const [activities, unreadCount] = await Promise.all([
        activityService.getFeedForUser(session.userId, 60, 0),
        activityService.getUnreadCount(session.userId, user?.lastReadActivityAt),
    ]);

    return (
        <div className="w-full">
            <div className="mb-8">
                <h1 className="mb-2 text-3xl font-bold text-gray-900 dark:text-white">Activity</h1>
                <p className="text-gray-600 dark:text-gray-300">
                    Live updates when teammates work on projects, tasks, and resources.
                </p>
            </div>

            <ActivityFeedClient
                initialActivities={activities}
                initialUnreadCount={unreadCount}
                currentUserId={session.userId}
            />
        </div>
    );
}
