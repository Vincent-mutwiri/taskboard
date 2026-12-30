export default function DocNodeLoading() {
    return (
        <div className="w-full">
            {/* Breadcrumb skeleton */}
            <div className="mb-4 flex gap-2 animate-pulse">
                <div className="h-3 w-12 rounded" style={{ background: 'var(--oil-low)' }} />
                <div className="h-3 w-3 rounded" style={{ background: 'var(--oil-low)' }} />
                <div className="h-3 w-24 rounded" style={{ background: 'var(--oil-low)' }} />
            </div>

            <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
                {/* Sidebar skeleton */}
                <aside 
                    className="hidden lg:block rounded-lg border p-3"
                    style={{ 
                        background: 'var(--oil-lowest)', 
                        borderColor: 'var(--gb-1)',
                        boxShadow: 'var(--g-shadow-1)'
                    }}
                >
                    <div className="animate-pulse space-y-3">
                        <div className="h-3 w-20 rounded" style={{ background: 'var(--oil-low)' }} />
                        <div className="space-y-2">
                            {[...Array(5)].map((_, i) => (
                                <div key={i} className="flex items-center gap-2">
                                    <div className="h-3.5 w-3.5 rounded" style={{ background: 'var(--oil-mid)' }} />
                                    <div className="h-3 flex-1 rounded" style={{ background: 'var(--oil-low)' }} />
                                </div>
                            ))}
                        </div>
                    </div>
                </aside>

                {/* Main content skeleton */}
                <div className="min-w-0">
                    <div className="animate-pulse space-y-4">
                        {/* Header */}
                        <div className="space-y-2">
                            <div className="flex gap-2">
                                <div className="h-5 w-16 rounded-full" style={{ background: 'var(--oil-low)' }} />
                                <div className="h-5 w-12 rounded-full" style={{ background: 'var(--oil-low)' }} />
                            </div>
                            <div className="h-8 w-64 rounded" style={{ background: 'var(--oil-low)' }} />
                            <div className="h-3 w-48 rounded" style={{ background: 'var(--oil-low)' }} />
                        </div>

                        {/* Actions bar */}
                        <div className="flex gap-2 border-b pb-4" style={{ borderColor: 'var(--gb-1)' }}>
                            {[...Array(4)].map((_, i) => (
                                <div key={i} className="h-8 w-20 rounded" style={{ background: 'var(--oil-low)' }} />
                            ))}
                        </div>

                        {/* Content card */}
                        <div 
                            className="rounded-lg border p-5"
                            style={{ 
                                background: 'var(--oil-lowest)', 
                                borderColor: 'var(--gb-1)',
                                boxShadow: 'var(--g-shadow-1)'
                            }}
                        >
                            <div className="space-y-3">
                                <div className="h-4 w-full rounded" style={{ background: 'var(--oil-low)' }} />
                                <div className="h-4 w-5/6 rounded" style={{ background: 'var(--oil-low)' }} />
                                <div className="h-4 w-4/6 rounded" style={{ background: 'var(--oil-low)' }} />
                                <div className="mt-6 space-y-2">
                                    {[...Array(6)].map((_, i) => (
                                        <div key={i} className="h-3 rounded" style={{ 
                                            background: 'var(--oil-low)',
                                            width: `${90 - (i * 5)}%`
                                        }} />
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* Children grid skeleton */}
                        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                            {[...Array(6)].map((_, i) => (
                                <div 
                                    key={i} 
                                    className="rounded-lg border p-4"
                                    style={{ 
                                        background: 'var(--oil-lowest)', 
                                        borderColor: 'var(--gb-1)',
                                        boxShadow: 'var(--g-shadow-1)'
                                    }}
                                >
                                    <div className="animate-pulse space-y-2">
                                        <div className="flex items-center justify-between">
                                            <div className="h-4 w-4 rounded" style={{ background: 'var(--oil-mid)' }} />
                                            <div className="h-4 w-12 rounded" style={{ background: 'var(--oil-low)' }} />
                                        </div>
                                        <div className="h-4 w-32 rounded" style={{ background: 'var(--oil-low)' }} />
                                        <div className="h-3 w-full rounded" style={{ background: 'var(--oil-low)' }} />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
