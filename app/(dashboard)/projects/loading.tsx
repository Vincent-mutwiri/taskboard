export default function ProjectsLoading() {
    return (
        <div className="w-full">
            {/* Header Skeleton */}
            <div className="flex items-center justify-between mb-8 animate-pulse">
                <div>
                    <div className="h-9 w-40 rounded mb-2" style={{ background: 'var(--oil-low)' }}></div>
                    <div className="h-4 w-64 rounded" style={{ background: 'var(--oil-low)' }}></div>
                </div>
                <div className="flex gap-3">
                    <div className="h-10 w-32 rounded" style={{ background: 'var(--oil-low)' }}></div>
                    <div className="h-10 w-32 rounded" style={{ background: 'var(--oil-low)' }}></div>
                </div>
            </div>

            {/* Projects Grid Skeleton */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                    <div
                        key={i}
                        className="rounded-lg p-4 animate-pulse"
                        style={{
                            background: 'var(--oil-lowest)',
                            border: '1px solid var(--gb-1)',
                        }}
                    >
                        <div className="flex gap-3 mb-3">
                            <div className="w-20 h-20 rounded-lg" style={{ background: 'var(--oil-low)' }} />
                            <div className="flex-1">
                                <div className="h-4 rounded mb-2" style={{ background: 'var(--oil-low)', width: '60%' }} />
                                <div className="h-3 rounded" style={{ background: 'var(--oil-low)', width: '40%' }} />
                            </div>
                        </div>
                        <div className="h-3 rounded mb-2" style={{ background: 'var(--oil-low)' }} />
                        <div className="h-3 rounded mb-3" style={{ background: 'var(--oil-low)', width: '80%' }} />
                        <div className="h-2 rounded" style={{ background: 'var(--oil-low)' }} />
                    </div>
                ))}
            </div>
        </div>
    );
}
