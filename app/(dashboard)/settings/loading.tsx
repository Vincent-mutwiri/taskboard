export default function SettingsLoading() {
    return (
        <div className="animate-pulse space-y-5">
            <div className="space-y-2">
                <div className="h-8 w-40 rounded-xl" style={{ background: 'var(--oil-high)' }} />
                <div className="h-4 w-64 rounded" style={{ background: 'var(--oil-high)' }} />
            </div>
            {[1, 2, 3].map(i => (
                <div
                    key={i}
                    className="rounded-2xl p-5 sm:p-6"
                    style={{
                        background: 'var(--oil-lowest)',
                        border: '1px solid var(--gb-1)',
                    }}
                >
                    <div className="mb-4 h-5 w-36 rounded" style={{ background: 'var(--oil-high)' }} />
                    <div className="space-y-3">
                        <div className="h-10 w-full rounded-xl" style={{ background: 'var(--oil-high)' }} />
                        <div className="h-10 w-full rounded-xl" style={{ background: 'var(--oil-high)' }} />
                    </div>
                </div>
            ))}
        </div>
    );
}
