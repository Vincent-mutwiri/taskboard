'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { InvitePersonModal } from './InvitePersonModal';

export function InvitePersonButton() {
    const [open, setOpen] = useState(false);
    const router = useRouter();

    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold"
                style={{ background: 'var(--g-accent)', color: 'var(--g-on-primary)' }}
            >
                <span className="material-symbols-outlined text-[18px]">person_add</span>
                Invite
            </button>
            <InvitePersonModal
                isOpen={open}
                onClose={() => setOpen(false)}
                onCreated={() => router.refresh()}
            />
        </>
    );
}
