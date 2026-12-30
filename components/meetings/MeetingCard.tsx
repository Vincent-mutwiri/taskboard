'use client';

import { useState, useEffect, useCallback } from 'react';
import { Meeting, ActionItem } from '@/lib/types/meeting.types';
import { fetchWithCsrf } from '@/lib/utils/client-fetch';
import { Modal } from '@/components/ui/Modal';
import { MeetingForm } from './MeetingForm';
import { Calendar, Clock, MapPin, Video, Users, FileText, Plus, Pencil, Trash2, Sparkles } from 'lucide-react';
import { format } from 'date-fns';
import { useToast } from '@/components/providers/ToastProvider';

interface MeetingCardProps {
    meeting: Meeting;
    onUpdate: () => void;
}

const iconBtn: React.CSSProperties = {
    color: 'var(--g-outline)',
    background: 'transparent',
};

const fieldStyle: React.CSSProperties = {
    background: 'var(--oil-low)',
    border: '1px solid var(--gb-1)',
    color: 'var(--g-on-surface)',
};

const accentBtn: React.CSSProperties = {
    background: 'var(--g-accent)',
    color: 'var(--g-on-primary)',
};

const ghostBtn: React.CSSProperties = {
    border: '1px solid var(--gb-1)',
    color: 'var(--g-on-surface-variant)',
    background: 'transparent',
};

export function MeetingCard({ meeting, onUpdate }: MeetingCardProps) {
    const toast = useToast();
    const [showEditModal, setShowEditModal] = useState(false);
    const [showNotesModal, setShowNotesModal] = useState(false);
    const [notes, setNotes] = useState(meeting.notes || '');
    const [actionItems, setActionItems] = useState<ActionItem[]>(meeting.actionItems || []);
    const [newActionItem, setNewActionItem] = useState('');
    const [isGeneratingActionItems, setIsGeneratingActionItems] = useState(false);

    const now = new Date();
    const meetingDate = new Date(meeting.scheduledAt);
    const isPast = meetingDate < now;
    const canWriteNotes = isPast && meeting.status !== 'cancelled';

    useEffect(() => {
        setNotes(meeting.notes || '');
        setActionItems(meeting.actionItems || []);
    }, [meeting._id, meeting.notes, meeting.actionItems]);

    const openNotesModal = useCallback(() => {
        setNotes(meeting.notes || '');
        setShowNotesModal(true);
    }, [meeting.notes]);

    const statusTone: Record<string, React.CSSProperties> = {
        scheduled: { background: 'var(--g-accent-dim)', color: 'var(--g-accent)' },
        completed: { background: 'rgba(79,163,126,0.15)', color: 'var(--g-done)' },
        cancelled: { background: 'rgba(226,87,76,0.12)', color: 'var(--g-error)' },
    };

    const handleAddActionItem = async () => {
        if (!newActionItem.trim()) return;

        const newItem: ActionItem = {
            _id: Date.now().toString(),
            description: newActionItem,
            completed: false,
        };

        const updatedItems = [...actionItems, newItem];
        setActionItems(updatedItems);
        setNewActionItem('');

        await updateMeeting({ notes, actionItems: updatedItems }, { successMessage: 'Action item added' });
    };

    const handleToggleActionItem = async (itemId: string) => {
        const updatedItems = actionItems.map(item =>
            item._id === itemId ? { ...item, completed: !item.completed } : item
        );
        setActionItems(updatedItems);
        await updateMeeting({ notes, actionItems: updatedItems });
    };

    const handleSaveNotes = async (alsoComplete: boolean) => {
        const payload: Record<string, unknown> = { notes };
        if (alsoComplete && meeting.status === 'scheduled' && isPast) {
            payload.status = 'completed';
        }
        await updateMeeting(payload, {
            successMessage: alsoComplete ? 'Notes saved and meeting completed' : 'Notes saved',
        });
        setShowNotesModal(false);
    };

    const handleGenerateActionItems = async () => {
        setIsGeneratingActionItems(true);
        try {
            const res = await fetchWithCsrf(`/api/meetings/${meeting._id}/action-items/generate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ notes }),
            });

            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                const message = err.error?.message || 'Failed to generate action items';
                toast(message, 'error');
                return;
            }

            const data = (await res.json()) as { meeting: Meeting; generatedCount: number };
            setNotes(data.meeting.notes || '');
            setActionItems(data.meeting.actionItems || []);
            toast(
                data.generatedCount > 0
                    ? `Generated ${data.generatedCount} action item${data.generatedCount === 1 ? '' : 's'}`
                    : 'No new action items found',
                data.generatedCount > 0 ? 'success' : 'info'
            );
            onUpdate();
        } catch (error) {
            console.error('Failed to generate action items:', error);
            toast('Failed to generate action items', 'error');
        } finally {
            setIsGeneratingActionItems(false);
        }
    };

    const updateMeeting = async (
        data: Record<string, unknown>,
        options?: { successMessage?: string }
    ): Promise<Meeting | null> => {
        try {
            const res = await fetchWithCsrf(`/api/meetings/${meeting._id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            });
            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                console.error('Failed to update meeting', err);
                toast('Failed to update meeting', 'error');
                return null;
            }
            const body = (await res.json()) as { meeting: Meeting };
            if (options?.successMessage) toast(options.successMessage, 'success');
            setNotes(body.meeting.notes || '');
            setActionItems(body.meeting.actionItems || []);
            onUpdate();
            return body.meeting;
        } catch (error) {
            console.error('Failed to update meeting:', error);
            toast('Failed to update meeting', 'error');
            return null;
        }
    };

    const handleDelete = async () => {
        if (!confirm('Are you sure you want to delete this meeting?')) return;

        try {
            const response = await fetchWithCsrf(`/api/meetings/${meeting._id}`, { method: 'DELETE' });
            if (!response.ok) {
                toast('Failed to delete meeting', 'error');
                return;
            }
            toast('Meeting deleted', 'success');
            onUpdate();
        } catch (error) {
            console.error('Failed to delete meeting:', error);
            toast('Failed to delete meeting', 'error');
        }
    };

    const stop = (e: React.SyntheticEvent) => {
        e.stopPropagation();
    };

    return (
        <>
            <div
                className="rounded-2xl p-5 sm:p-6"
                style={{
                    background: 'var(--oil-lowest)',
                    border: '1px solid var(--gb-1)',
                    boxShadow: 'var(--g-shadow-1)',
                }}
            >
                <div className="flex items-start justify-between gap-3">
                    <div
                        className={
                            canWriteNotes
                                ? 'min-w-0 flex-1 cursor-pointer rounded-lg outline-none transition-shadow focus-visible:ring-2'
                                : 'min-w-0 flex-1'
                        }
                        role={canWriteNotes ? 'button' : undefined}
                        tabIndex={canWriteNotes ? 0 : undefined}
                        onClick={canWriteNotes ? openNotesModal : undefined}
                        onKeyDown={
                            canWriteNotes
                                ? e => {
                                      if (e.key === 'Enter' || e.key === ' ') {
                                          e.preventDefault();
                                          openNotesModal();
                                      }
                                  }
                                : undefined
                        }
                        aria-label={canWriteNotes ? 'Open meeting notes' : undefined}
                    >
                        <div className="mb-2 flex flex-wrap items-center gap-3">
                            <h3 className="text-lg font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                                {meeting.title}
                            </h3>
                            <span
                                className="rounded-full px-2.5 py-0.5 text-xs font-medium capitalize"
                                style={statusTone[meeting.status] ?? statusTone.scheduled}
                            >
                                {meeting.status}
                            </span>
                            {meeting.syncStatus === 'synced' && (
                                <span
                                    className="rounded-full px-2 py-0.5 text-xs font-medium"
                                    style={{ background: 'rgba(79,163,126,0.15)', color: 'var(--g-done)' }}
                                >
                                    Synced
                                </span>
                            )}
                            {meeting.syncStatus === 'failed' && (
                                <span
                                    className="rounded-full px-2 py-0.5 text-xs font-medium"
                                    style={{ background: 'rgba(226,87,76,0.12)', color: 'var(--g-error)' }}
                                >
                                    Sync failed
                                </span>
                            )}
                        </div>
                        <p className="mb-3 text-sm" style={{ color: 'var(--g-on-surface-variant)' }}>
                            {meeting.description}
                        </p>

                        {canWriteNotes && (
                            <p className="mb-3 text-xs font-medium" style={{ color: 'var(--g-accent)' }}>
                                Tap to add or edit meeting notes
                            </p>
                        )}

                        <div
                            className="flex flex-wrap gap-4 text-sm"
                            style={{ color: 'var(--g-on-surface-variant)' }}
                        >
                            <div className="flex items-center gap-1">
                                <Calendar size={16} aria-hidden />
                                {format(meetingDate, 'MMM d, yyyy')}
                            </div>
                            <div className="flex items-center gap-1">
                                <Clock size={16} aria-hidden />
                                {format(meetingDate, 'h:mm a')} ({meeting.duration} min)
                            </div>
                            {meeting.location && (
                                <div className="flex items-center gap-1">
                                    <MapPin size={16} aria-hidden />
                                    {meeting.location}
                                </div>
                            )}
                            {meeting.meetingLink && !isPast && (
                                <a
                                    href={meeting.meetingLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center gap-1 font-medium"
                                    style={{ color: 'var(--g-accent)' }}
                                    onClick={stop}
                                >
                                    <Video size={16} aria-hidden />
                                    Join Meeting
                                </a>
                            )}
                            {meeting.attendeeIds.length + (meeting.externalAttendeeEmails?.length ?? 0) > 0 && (
                                <div className="flex items-center gap-1">
                                    <Users size={16} aria-hidden />
                                    {meeting.attendeeIds.length + (meeting.externalAttendeeEmails?.length ?? 0)}{' '}
                                    attendees
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="flex shrink-0 gap-1" onClick={stop}>
                        {canWriteNotes && (
                            <button
                                type="button"
                                onClick={() => openNotesModal()}
                                className="rounded-xl p-2 transition-colors hover:bg-[var(--oil-high)]"
                                style={iconBtn}
                                title={meeting.notes ? 'Edit meeting notes' : 'Add meeting notes'}
                            >
                                <FileText size={18} aria-hidden />
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setShowEditModal(true)}
                            className="rounded-xl p-2 transition-colors hover:bg-[var(--oil-high)]"
                            style={iconBtn}
                            title="Edit meeting"
                        >
                            <Pencil size={18} aria-hidden />
                        </button>
                        <button
                            type="button"
                            onClick={handleDelete}
                            className="rounded-xl p-2 transition-colors hover:bg-[var(--oil-high)]"
                            style={{ color: 'var(--g-error)', background: 'transparent' }}
                            title="Delete meeting"
                        >
                            <Trash2 size={18} aria-hidden />
                        </button>
                    </div>
                </div>

                {(meeting.notes || actionItems.length > 0) && (
                    <div className="mt-4 pt-4" style={{ borderTop: '1px solid var(--gb-1)' }} onClick={stop}>
                        {meeting.notes && (
                            <div className="mb-4">
                                <h4 className="mb-2 text-sm font-medium" style={{ color: 'var(--g-on-surface)' }}>
                                    Notes
                                </h4>
                                <p
                                    className="whitespace-pre-wrap text-sm"
                                    style={{ color: 'var(--g-on-surface-variant)' }}
                                >
                                    {meeting.notes}
                                </p>
                                {canWriteNotes && (
                                    <button
                                        type="button"
                                        onClick={() => openNotesModal()}
                                        className="mt-2 text-xs font-medium"
                                        style={{ color: 'var(--g-accent)' }}
                                    >
                                        Edit notes
                                    </button>
                                )}
                            </div>
                        )}

                        {actionItems.length > 0 && (
                            <div>
                                <h4 className="mb-2 text-sm font-medium" style={{ color: 'var(--g-on-surface)' }}>
                                    Action items ({actionItems.filter(i => i.completed).length}/{actionItems.length})
                                </h4>
                                <div className="space-y-2">
                                    {actionItems.map(item => (
                                        <label key={item._id} className="flex cursor-pointer items-start gap-2">
                                            <input
                                                type="checkbox"
                                                checked={item.completed}
                                                onChange={() => handleToggleActionItem(item._id)}
                                                className="mt-1 rounded"
                                                style={{ accentColor: 'var(--g-accent)' }}
                                            />
                                            <span
                                                className={`flex-1 text-sm ${item.completed ? 'line-through' : ''}`}
                                                style={{
                                                    color: item.completed
                                                        ? 'var(--g-outline)'
                                                        : 'var(--g-on-surface)',
                                                }}
                                            >
                                                {item.description}
                                            </span>
                                        </label>
                                    ))}
                                </div>
                            </div>
                        )}

                        <div className="mt-3 flex gap-2">
                            <input
                                type="text"
                                value={newActionItem}
                                onChange={e => setNewActionItem(e.target.value)}
                                onKeyDown={e => e.key === 'Enter' && handleAddActionItem()}
                                placeholder="Add action item..."
                                className="min-w-0 flex-1 rounded-xl px-3 py-2 text-sm outline-none"
                                style={fieldStyle}
                            />
                            <button
                                type="button"
                                onClick={handleAddActionItem}
                                className="rounded-xl p-2"
                                style={accentBtn}
                            >
                                <Plus size={18} aria-hidden />
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {showEditModal && (
                <Modal isOpen={showEditModal} onClose={() => setShowEditModal(false)} title="Edit Meeting">
                    <MeetingForm
                        initialData={meeting}
                        onSuccess={() => {
                            setShowEditModal(false);
                            onUpdate();
                        }}
                        onCancel={() => setShowEditModal(false)}
                    />
                </Modal>
            )}

            {showNotesModal && (
                <Modal
                    isOpen={showNotesModal}
                    onClose={() => setShowNotesModal(false)}
                    title={meeting.notes ? 'Edit meeting notes' : 'Meeting notes'}
                    size="xl"
                >
                    <div className="space-y-4">
                        <p className="text-sm" style={{ color: 'var(--g-outline)' }}>
                            {format(meetingDate, 'PPP p')} · {meeting.title}
                        </p>
                        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(18rem,0.9fr)]">
                            <div>
                                <label
                                    className="mb-2 block text-sm font-medium"
                                    style={{ color: 'var(--g-on-surface)' }}
                                >
                                    Notes
                                </label>
                                <textarea
                                    value={notes}
                                    onChange={e => setNotes(e.target.value)}
                                    rows={14}
                                    className="min-h-[22rem] w-full rounded-xl px-3 py-2 outline-none"
                                    style={fieldStyle}
                                    placeholder="Decisions, discussion summary, follow-ups..."
                                />
                            </div>

                            <div
                                className="rounded-2xl p-4"
                                style={{ background: 'var(--oil-low)', border: '1px solid var(--gb-1)' }}
                            >
                                <div className="mb-3 flex items-center justify-between gap-3">
                                    <div>
                                        <h3
                                            className="text-sm font-semibold"
                                            style={{ color: 'var(--g-on-surface)' }}
                                        >
                                            Action items
                                        </h3>
                                        <p className="text-xs" style={{ color: 'var(--g-outline)' }}>
                                            {actionItems.length} saved on this meeting
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => void handleGenerateActionItems()}
                                        disabled={isGeneratingActionItems}
                                        className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium disabled:opacity-60"
                                        style={accentBtn}
                                    >
                                        <Sparkles size={14} aria-hidden />
                                        {isGeneratingActionItems ? 'Generating...' : 'Generate'}
                                    </button>
                                </div>

                                {actionItems.length > 0 ? (
                                    <div className="max-h-[21rem] space-y-2 overflow-y-auto pr-1">
                                        {actionItems.map(item => (
                                            <label
                                                key={item._id}
                                                className="flex cursor-pointer items-start gap-2 rounded-xl p-2"
                                                style={{ background: 'var(--oil-lowest)' }}
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={item.completed}
                                                    onChange={() => handleToggleActionItem(item._id)}
                                                    className="mt-1 rounded"
                                                    style={{ accentColor: 'var(--g-accent)' }}
                                                />
                                                <span
                                                    className={`flex-1 text-sm ${item.completed ? 'line-through' : ''}`}
                                                    style={{
                                                        color: item.completed
                                                            ? 'var(--g-outline)'
                                                            : 'var(--g-on-surface)',
                                                    }}
                                                >
                                                    {item.description}
                                                </span>
                                            </label>
                                        ))}
                                    </div>
                                ) : (
                                    <p
                                        className="rounded-xl border border-dashed px-3 py-6 text-center text-sm"
                                        style={{ borderColor: 'var(--gb-1)', color: 'var(--g-outline)' }}
                                    >
                                        No action items saved yet.
                                    </p>
                                )}

                                <div className="mt-3 flex gap-2">
                                    <input
                                        type="text"
                                        value={newActionItem}
                                        onChange={e => setNewActionItem(e.target.value)}
                                        onKeyDown={e => e.key === 'Enter' && handleAddActionItem()}
                                        placeholder="Add action item..."
                                        className="min-w-0 flex-1 rounded-xl px-3 py-2 text-sm outline-none"
                                        style={{
                                            background: 'var(--oil-lowest)',
                                            border: '1px solid var(--gb-1)',
                                            color: 'var(--g-on-surface)',
                                        }}
                                    />
                                    <button
                                        type="button"
                                        onClick={handleAddActionItem}
                                        className="rounded-xl p-2"
                                        style={accentBtn}
                                        title="Add action item"
                                    >
                                        <Plus size={18} aria-hidden />
                                    </button>
                                </div>
                            </div>
                        </div>
                        {meeting.status === 'scheduled' && isPast && (
                            <p className="text-xs" style={{ color: 'var(--g-outline)' }}>
                                This meeting time has passed but it&apos;s still marked scheduled. You can mark it
                                complete when you save notes, or save notes only.
                            </p>
                        )}
                        <div
                            className="flex flex-wrap justify-end gap-3 pt-4"
                            style={{ borderTop: '1px solid var(--gb-1)' }}
                        >
                            <button
                                type="button"
                                onClick={() => setShowNotesModal(false)}
                                className="rounded-xl px-4 py-2 text-sm font-medium"
                                style={ghostBtn}
                            >
                                Cancel
                            </button>
                            {meeting.status === 'scheduled' && isPast ? (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => void handleSaveNotes(false)}
                                        className="rounded-xl px-4 py-2 text-sm font-medium"
                                        style={ghostBtn}
                                    >
                                        Save notes only
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => void handleSaveNotes(true)}
                                        className="rounded-xl px-4 py-2 text-sm font-medium"
                                        style={accentBtn}
                                    >
                                        Save &amp; mark complete
                                    </button>
                                </>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => void handleSaveNotes(false)}
                                    className="rounded-xl px-4 py-2 text-sm font-medium"
                                    style={accentBtn}
                                >
                                    Save notes
                                </button>
                            )}
                        </div>
                    </div>
                </Modal>
            )}
        </>
    );
}
