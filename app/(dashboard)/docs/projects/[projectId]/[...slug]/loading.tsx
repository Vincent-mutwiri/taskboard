export default function Loading() {
    return (
        <div className="px-4 py-8 sm:px-6 lg:px-8">
            <div className="animate-pulse">
                {/* Header skeleton */}
                <div className="mb-8 space-y-4">
                    <div className="h-8 w-2/3 rounded bg-gray-200 dark:bg-gray-800" />
                    <div className="h-4 w-1/2 rounded bg-gray-200 dark:bg-gray-800" />
                </div>

                {/* Content skeleton */}
                <div className="space-y-3">
                    <div className="h-4 w-full rounded bg-gray-200 dark:bg-gray-800" />
                    <div className="h-4 w-5/6 rounded bg-gray-200 dark:bg-gray-800" />
                    <div className="h-4 w-4/5 rounded bg-gray-200 dark:bg-gray-800" />
                </div>
            </div>
        </div>
    );
}
