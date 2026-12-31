'use client';

import { useState, useEffect, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { fetchWithCsrf } from '@/lib/utils/client-fetch';
import { Meeting } from '@/lib/types/meeting.types';
import { Project } from '@/lib/types/project.types';
import { UserDisplayInfo } from '@/lib/types/user.types';
import { useToast } from '@/components/providers/ToastProvider';
import { notifyGamificationChanged } from '@/lib/utils/gamification-client';

interface MeetingFormProps {
    initialData?: Meeting;
    onSuccess?: (meeting: Meeting) => void;
    onCancel?: () => void;
}

interface ApiErrorResponse {
    error?: {
        message?: string;
        code?: string;
    };
}

const GOOGLE_CALENDAR_REAUTH_CODE = 'GOOGLE_CALENDAR_REAUTH_REQUIRED';
const GOOGLE_CALENDAR_CONNECT_MESSAGE = 'Connect Google Calendar';

export function MeetingForm({ initialData, onSuccess, onCancel }: MeetingFormProps) {
    const router = useRouter();
    const toast = useToast();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [calendarReconnectRequired, setCalendarReconnectRequired] = useState(false);
    const [projects, setProjects] = useState<Project[]>([]);
    const [users, setUsers] = useState<UserDisplayInfo[]>([]);
    const [extraEmailInput, setExtraEmailInput] = useState('');

    const [formData, setFormData] = useState({
        title: initialData?.title || '',
        description: initialData?.description || '',
        scheduledAt: initialData?.scheduledAt 
            ? new Date(new Date(initialData.scheduledAt).getTime() - new Date(initialData.scheduledAt).getTimezoneOffset() * 60000).toISOString().slice(0, 16)
            : '',
        duration: initialData?.duration || 60,
        location: initialData?.location || '',
        projectId: initialData?.projectId || '',
        attendeeIds: initialData?.attendeeIds || [],
        externalAttendeeEmails: initialData?.externalAttendeeEmails || [],
        sendEmailInvites: false,
    });
    const browserTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Nairobi';

    useEffect(() => {
        const fetchData = async () => {
            try {
                const [projectsRes, usersRes] = await Promise.all([
                    fetch('/api/projects'),
                    fetch('/api/users')
                ]);

                if (projectsRes.ok) {
                    const { projects } = await projectsRes.json();
                    setProjects(projects);
                }
                if (usersRes.ok) {
                    const { users } = await usersRes.json();
                    setUsers(users);
                }
            } catch (error) {
                console.error('Failed to fetch data:', error);
            }
        };
        fetchData();
    }, []);

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setIsSubmitting(true);
        setErrors({});
        setCalendarReconnectRequired(false);

        try {
            const url = initialData ? `/api/meetings/${initialData._id}` : '/api/meetings';
            const method = initialData ? 'PATCH' : 'POST';

            const response = await fetchWithCsrf(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ...formData,
                    scheduledAt: new Date(formData.scheduledAt).toISOString(),
                    timeZone: browserTimeZone,
                    projectId: formData.projectId || undefined,
                    location: formData.location || undefined,
                }),
            });

            if (!response.ok) {
                const errorData = (await response.json().catch(() => ({}))) as ApiErrorResponse;
                const message = errorData.error?.message || 'Failed to save meeting';
                const needsReconnect =
                    errorData.error?.code === GOOGLE_CALENDAR_REAUTH_CODE ||
                    message.includes(GOOGLE_CALENDAR_CONNECT_MESSAGE);
                setCalendarReconnectRequired(needsReconnect);
                setErrors({ submit: message });
                toast(message, 'error');
                return;
            }

            const { meeting } = await response.json();
            toast(initialData ? 'Meeting updated successfully' : 'Meeting scheduled successfully', 'success');
            notifyGamificationChanged();

            if (onSuccess) {
                onSuccess(meeting);
            } else {
                router.push('/meetings');
                router.refresh();
            }
        } catch (error) {
            toast(error instanceof Error ? error.message : 'Failed to save meeting', 'error');
            setErrors({
                submit: error instanceof Error ? error.message : 'Failed to save meeting',
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    const toggleAttendee = (userId: string) => {
        setFormData(prev => ({
            ...prev,
            attendeeIds: prev.attendeeIds.includes(userId)
                ? prev.attendeeIds.filter(id => id !== userId)
                : [...prev.attendeeIds, userId]
        }));
    };

    const addExternalEmails = () => {
        const parsed = extraEmailInput
            .split(',')
            .map(email => email.trim().toLowerCase())
            .filter(Boolean);
        if (parsed.length === 0) {
            return;
        }
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        const invalid = parsed.find(email => !emailRegex.test(email));
        if (invalid) {
            setErrors(prev => ({ ...prev, externalAttendeeEmails: `Invalid email: ${invalid}` }));
            return;
        }
        setErrors(prev => ({ ...prev, externalAttendeeEmails: '' }));
        setFormData(prev => ({
            ...prev,
            externalAttendeeEmails: Array.from(
                new Set([...prev.externalAttendeeEmails, ...parsed])
            ),
        }));
        setExtraEmailInput('');
    };

    const removeExternalEmail = (email: string) => {
        setFormData(prev => ({
            ...prev,
            externalAttendeeEmails: prev.externalAttendeeEmails.filter(item => item !== email),
        }));
    };

    const labelStyle = { color: 'var(--g-on-surface)' } as const;
    const fieldStyle = {
        background: 'var(--oil-low)',
        border: '1px solid var(--gb-1)',
        color: 'var(--g-on-surface)',
    } as const;
    const accentBtn = { background: 'var(--g-accent)', color: 'var(--g-on-primary)' } as const;
    const ghostBtn = {
        border: '1px solid var(--gb-1)',
        color: 'var(--g-on-surface-variant)',
        background: 'transparent',
    } as const;

    return (
        <form onSubmit={handleSubmit} className="space-y-5">
            <div>
                <label className="mb-1 block text-sm font-medium" style={labelStyle}>
                    Title <span style={{ color: 'var(--g-error)' }}>*</span>
                </label>
                <input
                    type="text"
                    value={formData.title}
                    onChange={(e) => setFormData(prev => ({ ...prev, title: e.target.value }))}
                    className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                    style={fieldStyle}
                    required
                />
            </div>

            <div>
                <label className="mb-1 block text-sm font-medium" style={labelStyle}>
                    Agenda <span style={{ color: 'var(--g-error)' }}>*</span>
                </label>
                <textarea
                    value={formData.description}
                    onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                    rows={3}
                    className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                    style={fieldStyle}
                    required
                />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                    <label className="mb-1 block text-sm font-medium" style={labelStyle}>
                        Date & Time <span style={{ color: 'var(--g-error)' }}>*</span>
                    </label>
                    <input
                        type="datetime-local"
                        value={formData.scheduledAt}
                        onChange={(e) => setFormData(prev => ({ ...prev, scheduledAt: e.target.value }))}
                        className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                        style={fieldStyle}
                        required
                    />
                </div>

                <div>
                    <label className="mb-1 block text-sm font-medium" style={labelStyle}>
                        Duration (minutes) <span style={{ color: 'var(--g-error)' }}>*</span>
                    </label>
                    <input
                        type="number"
                        value={formData.duration}
                        onChange={(e) => setFormData(prev => ({ ...prev, duration: parseInt(e.target.value) }))}
                        min="15"
                        max="480"
                        className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                        style={fieldStyle}
                        required
                    />
                </div>
            </div>

            <div>
                <label className="mb-1 block text-sm font-medium" style={labelStyle}>
                    Location
                </label>
                <input
                    type="text"
                    value={formData.location}
                    onChange={(e) => setFormData(prev => ({ ...prev, location: e.target.value }))}
                    className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                    style={fieldStyle}
                    placeholder="Conference Room A"
                />
            </div>

            <div>
                <label className="mb-1 block text-sm font-medium" style={labelStyle}>
                    Google Meet
                </label>
                <p
                    className="rounded-xl px-3 py-2 text-sm"
                    style={{ background: 'var(--oil-low)', border: '1px solid var(--gb-1)', color: 'var(--g-on-surface-variant)' }}
                >
                    A Google Meet link will be generated automatically when you save this meeting.
                </p>
            </div>

            <div>
                <label className="mb-1 block text-sm font-medium" style={labelStyle}>
                    Project
                </label>
                <select
                    value={formData.projectId}
                    onChange={(e) => setFormData(prev => ({ ...prev, projectId: e.target.value }))}
                    className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                    style={fieldStyle}
                >
                    <option value="">No project</option>
                    {projects.map(project => (
                        <option key={project._id} value={project._id}>{project.name}</option>
                    ))}
                </select>
            </div>

            <div>
                <label className="mb-2 block text-sm font-medium" style={labelStyle}>
                    Attendees
                </label>
                <div
                    className="max-h-40 space-y-1 overflow-y-auto rounded-xl p-2"
                    style={{ border: '1px solid var(--gb-1)' }}
                >
                    {users.map(user => (
                        <label
                            key={user._id}
                            className="flex cursor-pointer items-center gap-2 rounded-lg p-2 hover:bg-[var(--oil-high)]"
                        >
                            <input
                                type="checkbox"
                                checked={formData.attendeeIds.includes(user._id)}
                                onChange={() => toggleAttendee(user._id)}
                                className="rounded"
                                style={{ accentColor: 'var(--g-accent)' }}
                            />
                            <span className="text-sm" style={{ color: 'var(--g-on-surface)' }}>{user.name}</span>
                        </label>
                    ))}
                </div>
            </div>

            <div>
                <label className="mb-2 block text-sm font-medium" style={labelStyle}>
                    Extra attendee emails
                </label>
                <div className="flex gap-2">
                    <input
                        type="text"
                        value={extraEmailInput}
                        onChange={e => setExtraEmailInput(e.target.value)}
                        onBlur={addExternalEmails}
                        placeholder="client@company.com, partner@vendor.com"
                        className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                        style={fieldStyle}
                    />
                    <button
                        type="button"
                        onClick={addExternalEmails}
                        className="rounded-xl px-3 py-2 text-sm font-medium"
                        style={ghostBtn}
                    >
                        Add
                    </button>
                </div>
                {errors.externalAttendeeEmails && (
                    <p className="mt-2 text-sm" style={{ color: 'var(--g-error)' }}>{errors.externalAttendeeEmails}</p>
                )}
                {formData.externalAttendeeEmails.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                        {formData.externalAttendeeEmails.map(email => (
                            <button
                                key={email}
                                type="button"
                                onClick={() => removeExternalEmail(email)}
                                className="rounded-full px-3 py-1 text-xs"
                                style={{ background: 'var(--g-accent-dim)', color: 'var(--g-accent)' }}
                                title="Remove attendee"
                            >
                                {email} ×
                            </button>
                        ))}
                    </div>
                )}
            </div>

            <div
                className="rounded-xl p-3"
                style={{ background: 'var(--oil-low)', border: '1px solid var(--gb-1)' }}
            >
                <label className="flex items-center gap-2 text-sm" style={{ color: 'var(--g-on-surface)' }}>
                    <input
                        type="checkbox"
                        checked={formData.sendEmailInvites}
                        onChange={e =>
                            setFormData(prev => ({ ...prev, sendEmailInvites: e.target.checked }))
                        }
                        className="rounded"
                        style={{ accentColor: 'var(--g-accent)' }}
                    />
                    {initialData
                        ? 'Email participants about these meeting changes'
                        : 'Send email invites to all participants when this meeting is scheduled'}
                </label>
            </div>

            {errors.submit && (
                <div
                    className="space-y-3 rounded-xl p-4"
                    style={{ background: 'rgba(226,87,76,0.12)', border: '1px solid rgba(226,87,76,0.25)' }}
                >
                    <p className="text-sm" style={{ color: 'var(--g-error)' }}>{errors.submit}</p>
                    {calendarReconnectRequired && (
                        <a
                            href="/api/calendar/connect"
                            className="inline-flex items-center justify-center rounded-xl px-3 py-2 text-sm font-medium"
                            style={accentBtn}
                        >
                            Reconnect Google Calendar
                        </a>
                    )}
                </div>
            )}

            <div className="flex justify-end gap-3 pt-4" style={{ borderTop: '1px solid var(--gb-1)' }}>
                {onCancel && (
                    <button
                        type="button"
                        onClick={onCancel}
                        disabled={isSubmitting}
                        className="rounded-xl px-4 py-2 text-sm font-medium disabled:opacity-50"
                        style={ghostBtn}
                    >
                        Cancel
                    </button>
                )}
                <button
                    type="submit"
                    disabled={isSubmitting}
                    className="rounded-xl px-4 py-2 text-sm font-medium disabled:opacity-50"
                    style={accentBtn}
                >
                    {isSubmitting ? 'Saving...' : initialData ? 'Update Meeting' : 'Schedule Meeting'}
                </button>
            </div>
        </form>
    );
}
