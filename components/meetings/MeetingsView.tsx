'use client';

import { useState, useEffect } from 'react';
import { Meeting } from '@/lib/types/meeting.types';
import { MeetingCard } from './MeetingCard';
import { MeetingForm } from './MeetingForm';
import { Modal } from '@/components/ui/Modal';

const FILTERS = [
    { id: 'upcoming' as const, label: 'Upcoming' },
    { id: 'past' as const, label: 'Past' },
    { id: 'all' as const, label: 'All' },
];

export function MeetingsView() {
    const [meetings, setMeetings] = useState<Meeting[]>([]);
    const [loading, setLoading] = useState(true);
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [filter, setFilter] = useState<'all' | 'upcoming' | 'past'>('upcoming');
    const [calendarConnected, setCalendarConnected] = useState(false);

    const fetchMeetings = async () => {
        try {
            const response = await fetch('/api/meetings');
            if (response.ok) {
                const { meetings: list } = await response.json();
                setMeetings(list);
            }
        } catch (error) {
            console.error('Failed to fetch meetings:', error);
        } finally {
            setLoading(false);
        }
    };

    const fetchCalendarStatus = async () => {
        try {
            const response = await fetch('/api/calendar/status');
            if (!response.ok) {
                setCalendarConnected(false);
                return;
            }
            const data = (await response.json()) as { connected?: boolean };
            setCalendarConnected(Boolean(data.connected));
        } catch {
            setCalendarConnected(false);
        }
    };

    useEffect(() => {
        fetchMeetings();
        fetchCalendarStatus();
    }, []);

    const handleCreateSuccess = () => {
        setShowCreateModal(false);
        fetchMeetings();
    };

    const now = new Date();
    const filteredMeetings = meetings.filter(meeting => {
        const meetingDate = new Date(meeting.scheduledAt);
        if (filter === 'upcoming') return meetingDate >= now && meeting.status !== 'cancelled';
        if (filter === 'past') return meetingDate < now || meeting.status === 'completed';
        return true;
    });

    if (loading) {
        return (
            <div className="flex items-center justify-center py-16">
                <div
                    className="h-10 w-10 animate-spin rounded-full border-2 border-t-transparent"
                    style={{ borderColor: 'var(--g-accent)', borderTopColor: 'transparent' }}
                />
            </div>
        );
    }

    return (
        <>
            <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div
                    className="flex w-full gap-1 overflow-x-auto rounded-xl p-1 scrollbar-none sm:w-auto"
                    style={{ background: 'var(--oil-lowest)', border: '1px solid var(--gb-1)' }}
                >
                    {FILTERS.map(f => {
                        const active = filter === f.id;
                        return (
                            <button
                                key={f.id}
                                type="button"
                                onClick={() => setFilter(f.id)}
                                className="shrink-0 rounded-lg px-3.5 py-2 text-[13px] font-medium transition-colors"
                                style={
                                    active
                                        ? {
                                              background: 'var(--g-on-surface)',
                                              color: 'var(--oil-base)',
                                          }
                                        : { color: 'var(--g-on-surface-variant)' }
                                }
                            >
                                {f.label}
                            </button>
                        );
                    })}
                </div>

                <button
                    type="button"
                    onClick={() => setShowCreateModal(true)}
                    disabled={!calendarConnected}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-[13px] font-semibold disabled:cursor-not-allowed disabled:opacity-50"
                    style={{ background: 'var(--g-accent)', color: 'var(--g-on-primary)' }}
                >
                    <span className="material-symbols-outlined text-[18px]">add</span>
                    Schedule Meeting
                </button>
            </div>

            {!calendarConnected && (
                <div
                    className="mb-4 flex flex-col gap-2 rounded-2xl px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                    style={{
                        background: 'rgba(226,87,76,0.08)',
                        border: '1px solid rgba(226,87,76,0.25)',
                    }}
                >
                    <p className="text-sm" style={{ color: 'var(--g-error)' }}>
                        Connect Google Calendar to schedule meetings on participants&apos; calendars.
                    </p>
                    <a
                        href="/api/calendar/connect"
                        className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold"
                        style={{ color: 'var(--g-accent)' }}
                    >
                        <span className="material-symbols-outlined text-[18px]">link</span>
                        Connect Calendar
                    </a>
                </div>
            )}

            {filteredMeetings.length === 0 ? (
                <div
                    className="flex flex-col items-center justify-center rounded-2xl px-6 py-16 text-center"
                    style={{
                        background: 'var(--oil-lowest)',
                        border: '1px dashed var(--gb-2)',
                    }}
                >
                    <div
                        className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl"
                        style={{ background: 'var(--oil-high)', color: 'var(--g-accent)' }}
                    >
                        <span className="material-symbols-outlined text-[28px]">event</span>
                    </div>
                    <h3 className="mb-1 text-lg font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                        No {filter !== 'all' ? filter : ''} meetings
                    </h3>
                    <p className="mb-5 max-w-sm text-sm" style={{ color: 'var(--g-on-surface-variant)' }}>
                        {filter === 'upcoming'
                            ? 'Schedule your first meeting to get started.'
                            : 'No meetings found for this filter.'}
                    </p>
                    {filter === 'upcoming' && calendarConnected && (
                        <button
                            type="button"
                            onClick={() => setShowCreateModal(true)}
                            className="inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold"
                            style={{ background: 'var(--g-accent)', color: 'var(--g-on-primary)' }}
                        >
                            <span className="material-symbols-outlined text-[18px]">add</span>
                            Schedule Meeting
                        </button>
                    )}
                </div>
            ) : (
                <div className="space-y-3">
                    {filteredMeetings.map(meeting => (
                        <MeetingCard key={meeting._id} meeting={meeting} onUpdate={fetchMeetings} />
                    ))}
                </div>
            )}

            {showCreateModal && (
                <Modal
                    isOpen={showCreateModal}
                    onClose={() => setShowCreateModal(false)}
                    title="Schedule New Meeting"
                >
                    <MeetingForm
                        onSuccess={handleCreateSuccess}
                        onCancel={() => setShowCreateModal(false)}
                    />
                </Modal>
            )}
        </>
    );
}
