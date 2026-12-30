export default function ProjectDetailLoading() {
    return (
        <div className="animate-pulse space-y-6">
            {/* Project Header Skeleton */}
            <div className="rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-gray-900/50">
                <div className="mb-3 h-8 w-64 rounded bg-gray-200 dark:bg-gray-700"></div>
                <div className="mb-2 h-4 w-full rounded bg-gray-200 dark:bg-gray-700"></div>
                <div className="h-4 w-3/4 rounded bg-gray-200 dark:bg-gray-700"></div>
            </div>

            {/* Tabs Skeleton */}
            <div className="rounded-lg border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900/50">
                <div className="flex border-b border-gray-200 px-6 dark:border-gray-800">
                    {[1, 2, 3].map((i) => (
                        <div key={i} className="mr-4 h-12 w-24 rounded-t bg-gray-200 dark:bg-gray-700"></div>
                    ))}
                </div>

                {/* Tab Content Skeleton */}
                <div className="space-y-4 p-6">
                    {[1, 2, 3, 4].map((i) => (
                        <div key={i} className="rounded-lg border border-gray-200 p-4 dark:border-gray-800">
                            <div className="mb-3 flex items-start justify-between">
                                <div className="flex flex-1 items-center space-x-2">
                                    <div className="h-4 w-4 rounded bg-gray-200 dark:bg-gray-700"></div>
                                    <div className="h-4 w-48 rounded bg-gray-200 dark:bg-gray-700"></div>
                                </div>
                                <div className="h-4 w-4 rounded bg-gray-200 dark:bg-gray-700"></div>
                            </div>
                            <div className="mb-2 h-3 w-full rounded bg-gray-200 dark:bg-gray-700"></div>
                            <div className="mb-3 h-3 w-3/4 rounded bg-gray-200 dark:bg-gray-700"></div>
                            <div className="flex items-center justify-between">
                                <div className="h-3 w-24 rounded bg-gray-200 dark:bg-gray-700"></div>
                                <div className="h-6 w-20 rounded bg-gray-200 dark:bg-gray-700"></div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
