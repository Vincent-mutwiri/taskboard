export default function ResourcesLoading() {
    return (
        <div className="animate-pulse space-y-6">
            <div className="flex items-center justify-between gap-4">
                <div className="h-8 w-36 rounded-xl" style={{ background: 'var(--oil-high)' }} />
                <div className="h-10 w-36 rounded-xl" style={{ background: 'var(--oil-high)' }} />
            </div>
            <div
                className="overflow-hidden rounded-2xl"
                style={{ border: '1px solid var(--gb-1)', background: 'var(--oil-lowest)' }}
            >
                <div className="px-5 py-4" style={{ borderBottom: '1px solid var(--gb-1)' }}>
                    <div className="grid grid-cols-5 gap-4">
                        {[1, 2, 3, 4, 5].map(i => (
                            <div key={i} className="h-4 w-20 rounded" style={{ background: 'var(--oil-high)' }} />
                        ))}
                    </div>
                </div>
                <div>
                    {[1, 2, 3, 4, 5, 6].map(i => (
                        <div key={i} className="px-5 py-4" style={{ borderTop: '1px solid var(--gb-1)' }}>
                            <div className="grid grid-cols-5 gap-4">
                                <div className="h-4 w-32 rounded" style={{ background: 'var(--oil-high)' }} />
                                <div className="h-4 w-16 rounded" style={{ background: 'var(--oil-high)' }} />
                                <div className="h-4 w-24 rounded" style={{ background: 'var(--oil-high)' }} />
                                <div className="h-4 w-20 rounded" style={{ background: 'var(--oil-high)' }} />
                                <div className="h-4 w-24 rounded" style={{ background: 'var(--oil-high)' }} />
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
