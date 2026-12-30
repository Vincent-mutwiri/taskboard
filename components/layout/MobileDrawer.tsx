'use client';

import { useState, useEffect } from 'react';
import { SidebarNav } from './Sidebar';
import { X } from 'lucide-react';

interface MobileDrawerProps {
    role?: string;
    isOpen: boolean;
    onClose: () => void;
}

export function MobileDrawer({ role, isOpen, onClose }: MobileDrawerProps) {
    useEffect(() => {
        // Prevent body scroll when drawer is open
        if (isOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = '';
        }

        return () => {
            document.body.style.overflow = '';
        };
    }, [isOpen]);

    return (
        <>
            {/* Backdrop */}
            {isOpen && (
                <div
                    className="fixed inset-0 z-40 md:hidden"
                    style={{
                        background: 'rgba(0,0,0,0.55)',
                        backdropFilter: 'blur(2px)',
                    }}
                    onClick={onClose}
                    aria-hidden="true"
                />
            )}

            {/* Drawer */}
            <aside
                className={`fixed top-0 left-0 z-50 h-full w-[250px] flex flex-col md:hidden transition-transform duration-200 ease-out ${
                    isOpen ? 'translate-x-0' : '-translate-x-full'
                }`}
                style={{
                    background: 'var(--oil-base)',
                    borderRight: '1px solid var(--oil-highest)',
                    boxShadow: '0 0 40px rgba(0,0,0,0.5)',
                }}
            >
                {/* Header with brand and close button */}
                <div
                    className="flex items-center justify-between px-4 py-4"
                    style={{ borderBottom: '1px solid var(--oil-highest)' }}
                >
                    <div className="flex items-center gap-2.5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                            src="/logo.svg?v=3"
                            alt=""
                            width={28}
                            height={28}
                            className="h-7 w-7 shrink-0 rounded-[7px]"
                        />
                        <span className="text-[13.5px] font-semibold tracking-[0.1px]" style={{ color: 'var(--g-on-surface)' }}>
                            Taskboard
                        </span>
                    </div>
                    <button
                        onClick={onClose}
                        className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors"
                        style={{
                            background: 'rgba(255,255,255,0.045)',
                            border: '1px solid rgba(255,255,255,0.08)',
                            color: 'var(--g-on-surface-variant)',
                        }}
                        aria-label="Close menu"
                    >
                        <X size={14} strokeWidth={2} />
                    </button>
                </div>

                <SidebarNav className="flex-1 px-3 py-4 overflow-y-auto" role={role} onNavigate={onClose} />
            </aside>
        </>
    );
}
