export default function DocsLoading() {
    return (
        <div className="animate-pulse">
            <div className="mb-8 space-y-2">
                <div className="h-8 w-32 rounded-xl" style={{ background: 'var(--oil-high)' }} />
                <div className="h-5 w-96 max-w-full rounded" style={{ background: 'var(--oil-high)' }} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[...Array(6)].map((_, i) => (
                    <div
                        key={i}
                        className="h-28 rounded-2xl"
                        style={{
                            background: 'var(--oil-lowest)',
                            border: '1px solid var(--gb-1)',
                        }}
                    />
                ))}
            </div>
        </div>
    );
}
