export default function ProjectDocsLoading() {
    return (
        <div className="animate-pulse">
            <div className="mb-4 h-4 w-48 rounded" style={{ background: 'var(--oil-high)' }} />
            <div className="mb-6 h-8 w-72 rounded-xl" style={{ background: 'var(--oil-high)' }} />
            <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
                <div
                    className="hidden h-80 rounded-2xl lg:block"
                    style={{ background: 'var(--oil-lowest)', border: '1px solid var(--gb-1)' }}
                />
                <div className="space-y-4">
                    <div className="h-6 w-48 rounded" style={{ background: 'var(--oil-high)' }} />
                    <div className="grid gap-3 sm:grid-cols-2">
                        {[...Array(4)].map((_, i) => (
                            <div
                                key={i}
                                className="h-24 rounded-2xl"
                                style={{ background: 'var(--oil-lowest)', border: '1px solid var(--gb-1)' }}
                            />
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}
