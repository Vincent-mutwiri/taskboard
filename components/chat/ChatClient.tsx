'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChatMessageWithSender, ConversationListItem } from '@/lib/types/chat.types';
import { fetchWithCsrf } from '@/lib/utils/client-fetch';
import { useToast } from '@/components/providers/ToastProvider';

type PresenceUser = {
    _id: string;
    name: string;
    email: string;
    avatarUrl?: string;
    online: boolean;
    lastSeenAt?: string;
};

function timeAgo(iso?: string): string {
    if (!iso) return 'Offline';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Offline';
    const s = Math.floor((Date.now() - d.getTime()) / 1000);
    if (s < 60) return 'just now';
    const m = Math.floor(s / 60);
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    return d.toLocaleDateString();
}

function formatMsgTime(d: Date): string {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDayLabel(d: Date): string {
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    const sameDay = (a: Date, b: Date) =>
        a.getFullYear() === b.getFullYear() &&
        a.getMonth() === b.getMonth() &&
        a.getDate() === b.getDate();
    if (sameDay(d, today)) return 'Today';
    if (sameDay(d, yesterday)) return 'Yesterday';
    return d.toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
    });
}

function initials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function parseMessage(m: unknown): ChatMessageWithSender {
    const o = m as Record<string, unknown>;
    const createdAt =
        o.createdAt instanceof Date
            ? o.createdAt
            : typeof o.createdAt === 'string'
              ? new Date(o.createdAt)
              : new Date();
    return {
        _id: String(o._id),
        conversationId: String(o.conversationId),
        senderId: String(o.senderId),
        body: String(o.body ?? ''),
        createdAt,
        senderName: String(o.senderName ?? 'Unknown'),
        senderAvatarUrl: o.senderAvatarUrl ? String(o.senderAvatarUrl) : undefined,
    };
}

function Avatar({
    name,
    avatarUrl,
    online,
    size = 40,
}: {
    name: string;
    avatarUrl?: string;
    online?: boolean;
    size?: number;
}) {
    return (
        <div className="relative shrink-0" style={{ width: size, height: size }}>
            {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                    src={avatarUrl}
                    alt=""
                    className="h-full w-full rounded-full object-cover"
                    style={{ border: '1px solid var(--gb-1)' }}
                />
            ) : (
                <div
                    className="flex h-full w-full items-center justify-center rounded-full text-[12px] font-semibold"
                    style={{
                        background: 'var(--oil-high)',
                        color: 'var(--g-on-surface)',
                        border: '1px solid var(--gb-1)',
                        fontFamily: 'var(--font-jetbrains), monospace',
                    }}
                >
                    {initials(name)}
                </div>
            )}
            {online !== undefined && (
                <span
                    className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full ring-2"
                    style={{
                        background: online ? 'var(--g-done)' : 'var(--g-outline)',
                        // ring color matches panel
                        boxShadow: '0 0 0 2px var(--oil-lowest)',
                    }}
                />
            )}
        </div>
    );
}

interface ChatClientProps {
    currentUserId: string;
}

export function ChatClient({ currentUserId }: ChatClientProps) {
    const toast = useToast();
    const [conversations, setConversations] = useState<ConversationListItem[]>([]);
    const [presence, setPresence] = useState<PresenceUser[]>([]);
    const [activeId, setActiveId] = useState<string | null>(null);
    const [messages, setMessages] = useState<ChatMessageWithSender[]>([]);
    const [input, setInput] = useState('');
    const [loadingList, setLoadingList] = useState(true);
    const [loadingMessages, setLoadingMessages] = useState(false);
    const [sending, setSending] = useState(false);
    const [query, setQuery] = useState('');
    const [mobileShowChat, setMobileShowChat] = useState(false);
    const bottomRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const didAutoSelect = useRef(false);

    const teamConversationId = useMemo(
        () => conversations.find(c => c.conversation.type === 'team')?.conversation._id ?? null,
        [conversations]
    );

    const onlineCount = useMemo(
        () => presence.filter(u => u._id !== currentUserId && u.online).length,
        [presence, currentUserId]
    );

    const loadConversations = useCallback(async () => {
        const res = await fetch('/api/chat/conversations', { credentials: 'same-origin' });
        if (!res.ok) {
            throw new Error('Failed to load conversations');
        }
        const data = (await res.json()) as { conversations: ConversationListItem[] };
        setConversations(data.conversations ?? []);
    }, []);

    const loadPresence = useCallback(async () => {
        const res = await fetch('/api/chat/presence', { credentials: 'same-origin' });
        if (!res.ok) return;
        const data = (await res.json()) as { users: PresenceUser[] };
        setPresence(data.users ?? []);
    }, []);

    const loadMessages = useCallback(
        async (conversationId: string) => {
            setLoadingMessages(true);
            try {
                const res = await fetch(
                    `/api/chat/conversations/${encodeURIComponent(conversationId)}/messages`,
                    { credentials: 'same-origin' }
                );
                if (!res.ok) throw new Error('Failed to load messages');
                const data = (await res.json()) as { messages: unknown[] };
                setMessages((data.messages ?? []).map(parseMessage));
            } catch (e) {
                toast(e instanceof Error ? e.message : 'Failed to load messages', 'error');
            } finally {
                setLoadingMessages(false);
            }
        },
        [toast]
    );

    useEffect(() => {
        let cancelled = false;
        void (async () => {
            try {
                setLoadingList(true);
                await Promise.all([loadConversations(), loadPresence()]);
            } catch {
                if (!cancelled) toast('Failed to load chat', 'error');
            } finally {
                if (!cancelled) setLoadingList(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [loadConversations, loadPresence, toast]);

    // Auto-select team room once loaded (desktop-friendly default)
    useEffect(() => {
        if (didAutoSelect.current || loadingList) return;
        if (teamConversationId && !activeId) {
            didAutoSelect.current = true;
            setActiveId(teamConversationId);
        }
    }, [loadingList, teamConversationId, activeId]);

    useEffect(() => {
        void (async () => {
            try {
                const { fetchWithCsrf: csrfFetch } = await import('@/lib/utils/client-fetch');
                await csrfFetch('/api/chat/mark-opened', { method: 'POST' });
                window.dispatchEvent(new CustomEvent('notifications:refresh'));
            } catch {
                /* ignore */
            }
        })();
    }, []);

    useEffect(() => {
        const t = window.setInterval(() => {
            void loadPresence();
        }, 45_000);
        return () => window.clearInterval(t);
    }, [loadPresence]);

    useEffect(() => {
        const id = window.setInterval(() => {
            void fetchWithCsrf('/api/chat/ping', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: '{}',
            });
        }, 90_000);
        return () => window.clearInterval(id);
    }, []);

    useEffect(() => {
        const onMsg = (e: Event) => {
            const detail = (e as CustomEvent<unknown>).detail;
            const msg = parseMessage(detail);
            setMessages(prev => {
                if (msg.conversationId !== activeId) return prev;
                if (prev.some(p => p._id === msg._id)) return prev;
                return [...prev, msg];
            });
            void loadConversations();
        };
        const onPres = (e: Event) => {
            const d = (e as CustomEvent<{ userId: string; online: boolean; lastSeenAt?: string }>)
                .detail;
            if (!d?.userId) return;
            setPresence(prev =>
                prev.map(u =>
                    u._id === d.userId
                        ? { ...u, online: d.online, lastSeenAt: d.lastSeenAt ?? u.lastSeenAt }
                        : u
                )
            );
        };
        window.addEventListener('chat:message', onMsg);
        window.addEventListener('chat:presence', onPres);
        return () => {
            window.removeEventListener('chat:message', onMsg);
            window.removeEventListener('chat:presence', onPres);
        };
    }, [activeId, loadConversations]);

    useEffect(() => {
        if (activeId) {
            void loadMessages(activeId);
        } else {
            setMessages([]);
        }
    }, [activeId, loadMessages]);

    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    useEffect(() => {
        const el = textareaRef.current;
        if (!el) return;
        el.style.height = 'auto';
        el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
    }, [input]);

    const selectConversation = (id: string) => {
        setActiveId(id);
        setMobileShowChat(true);
    };

    const openDm = async (peerUserId: string) => {
        try {
            const res = await fetchWithCsrf('/api/chat/dm', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ peerUserId }),
            });
            if (!res.ok) throw new Error('Could not open DM');
            const data = (await res.json()) as { conversationId: string };
            await loadConversations();
            selectConversation(data.conversationId);
        } catch (e) {
            toast(e instanceof Error ? e.message : 'Could not open DM', 'error');
        }
    };

    const send = async () => {
        const text = input.trim();
        if (!text || !activeId || sending) return;
        setSending(true);
        setInput('');
        try {
            const res = await fetchWithCsrf(
                `/api/chat/conversations/${encodeURIComponent(activeId)}/messages`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ body: text }),
                }
            );
            if (!res.ok) throw new Error('Send failed');
            const data = (await res.json()) as { message: unknown };
            const msg = parseMessage(data.message);
            setMessages(prev => (prev.some(p => p._id === msg._id) ? prev : [...prev, msg]));
            void loadConversations();
        } catch (e) {
            toast(e instanceof Error ? e.message : 'Send failed', 'error');
            setInput(text);
        } finally {
            setSending(false);
        }
    };

    const activeConv = conversations.find(c => c.conversation._id === activeId);
    const isTeam = activeConv?.conversation.type === 'team';
    const peerPresence = activeConv?.peer
        ? presence.find(p => p._id === activeConv.peer!._id)
        : undefined;

    const headerTitle = isTeam
        ? 'Team'
        : activeConv?.peer?.name
          ? activeConv.peer.name
          : 'Chat';

    const headerSubtitle = isTeam
        ? `${presence.filter(u => u._id !== currentUserId).length} teammates · ${onlineCount} online`
        : peerPresence
          ? peerPresence.online
              ? 'Online'
              : peerPresence.lastSeenAt
                ? `Last seen ${timeAgo(peerPresence.lastSeenAt)}`
                : 'Offline'
          : 'Direct message';

    const q = query.trim().toLowerCase();
    const dmConversations = conversations.filter(c => c.conversation.type === 'dm');
    const filteredDms = q
        ? dmConversations.filter(c => (c.peer?.name ?? '').toLowerCase().includes(q))
        : dmConversations;
    const people = presence
        .filter(u => u._id !== currentUserId)
        .filter(u => !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q))
        .sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));

    // People not already in an open DM thread (for "start DM" section clarity)
    const existingPeerIds = new Set(dmConversations.map(c => c.peer?._id).filter(Boolean));
    const startablePeople = people.filter(u => !existingPeerIds.has(u._id));

    const messageGroups = useMemo(() => {
        const groups: { day: string; items: ChatMessageWithSender[] }[] = [];
        for (const m of messages) {
            const day = formatDayLabel(m.createdAt);
            const last = groups[groups.length - 1];
            if (last && last.day === day) last.items.push(m);
            else groups.push({ day, items: [m] });
        }
        return groups;
    }, [messages]);

    const sidebar = (
        <aside
            className="flex h-full min-h-0 w-full flex-col overflow-hidden rounded-none border-0 lg:w-[320px] lg:shrink-0 lg:rounded-lg lg:border"
            style={{
                background: 'var(--oil-lowest)',
                borderColor: 'var(--gb-1)',
                boxShadow: 'var(--g-shadow-1)',
            }}
        >
            <div className="space-y-3 p-4" style={{ borderBottom: '1px solid var(--gb-1)' }}>
                <div className="flex items-center justify-between gap-2">
                    <div>
                        <h2 className="text-[15px] font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                            Conversations
                        </h2>
                        <p
                            className="text-[12px]"
                            style={{ color: 'var(--g-outline)' }}
                        >
                            {onlineCount} online
                        </p>
                    </div>
                </div>
                <div className="relative">
                    <span
                        className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[18px]"
                        style={{ color: 'var(--g-outline)' }}
                    >
                        search
                    </span>
                    <input
                        value={query}
                        onChange={e => setQuery(e.target.value)}
                        placeholder="Search people…"
                        className="w-full rounded-lg py-2.5 pl-10 pr-3 text-base outline-none sm:text-[13px]"
                        style={{
                            background: 'var(--oil-low)',
                            border: '1px solid var(--gb-1)',
                            color: 'var(--g-on-surface)',
                        }}
                    />
                </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto">
                {loadingList ? (
                    <div className="flex justify-center py-10 text-sm" style={{ color: 'var(--g-outline)' }}>
                        Loading…
                    </div>
                ) : (
                    <>
                        {teamConversationId && (
                            <div className="p-2">
                                <button
                                    type="button"
                                    onClick={() => selectConversation(teamConversationId)}
                                    className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors"
                                    style={{
                                        background:
                                            activeId === teamConversationId
                                                ? 'var(--g-accent-dim)'
                                                : 'transparent',
                                        border:
                                            activeId === teamConversationId
                                                ? '1px solid rgba(62,140,130,0.35)'
                                                : '1px solid transparent',
                                    }}
                                >
                                    <div
                                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                                        style={{
                                            background: 'var(--oil-high)',
                                            color: 'var(--g-accent)',
                                        }}
                                    >
                                        <span className="material-symbols-outlined text-[20px]">groups</span>
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div
                                            className="truncate text-[14px] font-semibold"
                                            style={{ color: 'var(--g-on-surface)' }}
                                        >
                                            Team
                                        </div>
                                        <div
                                            className="truncate text-[12px]"
                                            style={{ color: 'var(--g-outline)' }}
                                        >
                                            Everyone on the team
                                        </div>
                                    </div>
                                </button>
                            </div>
                        )}

                        <div className="px-4 pb-1 pt-2">
                            <p
                                className="text-[11px] font-semibold uppercase tracking-wider"
                                style={{
                                    color: 'var(--g-outline)',
                                    fontFamily: 'var(--font-jetbrains), monospace',
                                }}
                            >
                                Direct messages
                            </p>
                        </div>

                        <div className="space-y-0.5 px-2 pb-2">
                            {filteredDms.length === 0 && (
                                <p className="px-3 py-2 text-[12px]" style={{ color: 'var(--g-outline)' }}>
                                    No direct messages yet
                                </p>
                            )}
                            {filteredDms.map(c => {
                                const online = Boolean(
                                    c.peer && presence.find(p => p._id === c.peer!._id)?.online
                                );
                                const active = activeId === c.conversation._id;
                                return (
                                    <button
                                        key={c.conversation._id}
                                        type="button"
                                        onClick={() => selectConversation(c.conversation._id)}
                                        className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-[var(--oil-low)]"
                                        style={{
                                            background: active ? 'var(--g-accent-dim)' : undefined,
                                            border: active
                                                ? '1px solid rgba(62,140,130,0.35)'
                                                : '1px solid transparent',
                                        }}
                                    >
                                        <Avatar
                                            name={c.peer?.name ?? 'Chat'}
                                            avatarUrl={c.peer?.avatarUrl}
                                            online={online}
                                        />
                                        <div className="min-w-0 flex-1">
                                            <div
                                                className="truncate text-[14px] font-medium"
                                                style={{ color: 'var(--g-on-surface)' }}
                                            >
                                                {c.peer?.name ?? 'Chat'}
                                            </div>
                                            {c.lastMessage && (
                                                <div
                                                    className="truncate text-[12px]"
                                                    style={{ color: 'var(--g-outline)' }}
                                                >
                                                    {c.lastMessage.body.slice(0, 48)}
                                                    {c.lastMessage.body.length > 48 ? '…' : ''}
                                                </div>
                                            )}
                                        </div>
                                    </button>
                                );
                            })}
                        </div>

                        {startablePeople.length > 0 && (
                            <>
                                <div className="px-4 pb-1 pt-2" style={{ borderTop: '1px solid var(--gb-1)' }}>
                                    <p
                                        className="text-[11px] font-semibold uppercase tracking-wider"
                                        style={{
                                            color: 'var(--g-outline)',
                                            fontFamily: 'var(--font-jetbrains), monospace',
                                        }}
                                    >
                                        Start a DM
                                    </p>
                                </div>
                                <div className="space-y-0.5 px-2 pb-3">
                                    {startablePeople.map(u => (
                                        <button
                                            key={u._id}
                                            type="button"
                                            onClick={() => void openDm(u._id)}
                                            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-[var(--oil-low)]"
                                        >
                                            <Avatar
                                                name={u.name}
                                                avatarUrl={u.avatarUrl}
                                                online={u.online}
                                            />
                                            <div className="min-w-0 flex-1">
                                                <div
                                                    className="truncate text-[14px] font-medium"
                                                    style={{ color: 'var(--g-on-surface)' }}
                                                >
                                                    {u.name}
                                                </div>
                                                <div
                                                    className="text-[12px]"
                                                    style={{ color: 'var(--g-outline)' }}
                                                >
                                                    {u.online
                                                        ? 'Online'
                                                        : u.lastSeenAt
                                                          ? `Last seen ${timeAgo(u.lastSeenAt)}`
                                                          : 'Offline'}
                                                </div>
                                            </div>
                                            <span
                                                className="material-symbols-outlined text-[18px]"
                                                style={{ color: 'var(--g-outline)' }}
                                            >
                                                chat_bubble_outline
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            </>
                        )}
                    </>
                )}
            </div>
        </aside>
    );

    const chatPane = (
        <section
            className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-none border-0 lg:rounded-lg lg:border"
            style={{
                background: 'var(--oil-lowest)',
                borderColor: 'var(--gb-1)',
                boxShadow: 'var(--g-shadow-1)',
            }}
        >
            {/* Thread header */}
            <div
                className="flex items-center gap-3 px-3 py-3 sm:px-4"
                style={{ borderBottom: '1px solid var(--gb-1)' }}
            >
                <button
                    type="button"
                    onClick={() => setMobileShowChat(false)}
                    className="flex h-9 w-9 items-center justify-center rounded-xl lg:hidden"
                    style={{
                        background: 'var(--oil-high)',
                        color: 'var(--g-on-surface)',
                    }}
                    aria-label="Back to conversations"
                >
                    <span className="material-symbols-outlined text-[20px]">arrow_back</span>
                </button>

                {!activeId ? (
                    <div>
                        <h2 className="text-[15px] font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                            Messages
                        </h2>
                        <p className="text-[12px]" style={{ color: 'var(--g-outline)' }}>
                            Select a conversation to start
                        </p>
                    </div>
                ) : (
                    <>
                        {isTeam ? (
                            <div
                                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                                style={{ background: 'var(--oil-high)', color: 'var(--g-accent)' }}
                            >
                                <span className="material-symbols-outlined text-[20px]">groups</span>
                            </div>
                        ) : (
                            <Avatar
                                name={activeConv?.peer?.name ?? 'Chat'}
                                avatarUrl={activeConv?.peer?.avatarUrl}
                                online={peerPresence?.online}
                            />
                        )}
                        <div className="min-w-0 flex-1">
                            <h2
                                className="truncate text-[15px] font-semibold"
                                style={{ color: 'var(--g-on-surface)' }}
                            >
                                {headerTitle}
                            </h2>
                            <p className="truncate text-[12px]" style={{ color: 'var(--g-outline)' }}>
                                {headerSubtitle}
                            </p>
                        </div>
                    </>
                )}
            </div>

            {!activeId ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
                    <div
                        className="flex h-14 w-14 items-center justify-center rounded-lg"
                        style={{ background: 'var(--oil-high)', color: 'var(--g-accent)' }}
                    >
                        <span className="material-symbols-outlined text-[28px]">forum</span>
                    </div>
                    <p className="text-sm font-medium" style={{ color: 'var(--g-on-surface)' }}>
                        Pick a conversation
                    </p>
                    <p className="max-w-xs text-[13px]" style={{ color: 'var(--g-on-surface-variant)' }}>
                        Join the team room or message a teammate directly.
                    </p>
                </div>
            ) : (
                <>
                    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-4 sm:px-5">
                        {loadingMessages ? (
                            <div
                                className="py-10 text-center text-sm"
                                style={{ color: 'var(--g-outline)' }}
                            >
                                Loading messages…
                            </div>
                        ) : messages.length === 0 ? (
                            <div
                                className="flex flex-col items-center justify-center gap-2 py-16 text-center"
                            >
                                <span
                                    className="material-symbols-outlined text-[28px]"
                                    style={{ color: 'var(--g-outline)' }}
                                >
                                    chat
                                </span>
                                <p className="text-sm" style={{ color: 'var(--g-on-surface-variant)' }}>
                                    No messages yet — say hello.
                                </p>
                            </div>
                        ) : (
                            messageGroups.map(group => (
                                <div key={group.day} className="space-y-3">
                                    <div className="flex items-center justify-center py-1">
                                        <span
                                            className="rounded-full px-3 py-1 text-[11px] font-medium"
                                            style={{
                                                background: 'var(--oil-high)',
                                                color: 'var(--g-outline)',
                                                fontFamily: 'var(--font-jetbrains), monospace',
                                            }}
                                        >
                                            {group.day}
                                        </span>
                                    </div>
                                    {group.items.map(m => {
                                        const mine = m.senderId === currentUserId;
                                        return (
                                            <div
                                                key={m._id}
                                                className={`flex items-end gap-2 ${mine ? 'justify-end' : 'justify-start'}`}
                                            >
                                                {!mine && (
                                                    <Avatar
                                                        name={m.senderName}
                                                        avatarUrl={m.senderAvatarUrl}
                                                        size={32}
                                                    />
                                                )}
                                                <div
                                                    className={`max-w-[min(85%,28rem)] rounded-xl px-3.5 py-2.5 text-[14px] leading-relaxed ${
                                                        mine ? 'rounded-br-md' : 'rounded-bl-md'
                                                    }`}
                                                    style={
                                                        mine
                                                            ? {
                                                                  background: 'var(--g-accent)',
                                                                  color: 'var(--g-on-primary)',
                                                              }
                                                            : {
                                                                  background: 'var(--oil-low)',
                                                                  color: 'var(--g-on-surface)',
                                                                  border: '1px solid var(--gb-1)',
                                                              }
                                                    }
                                                >
                                                    {!mine && isTeam && (
                                                        <div
                                                            className="mb-1 text-[11px] font-semibold"
                                                            style={{ color: 'var(--g-accent)' }}
                                                        >
                                                            {m.senderName}
                                                        </div>
                                                    )}
                                                    <div className="whitespace-pre-wrap break-words">
                                                        {m.body}
                                                    </div>
                                                    <div
                                                        className="mt-1 text-[10px]"
                                                        style={{
                                                            color: mine
                                                                ? 'rgba(10,11,13,0.55)'
                                                                : 'var(--g-outline)',
                                                            fontFamily:
                                                                'var(--font-jetbrains), monospace',
                                                        }}
                                                    >
                                                        {formatMsgTime(m.createdAt)}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            ))
                        )}
                        <div ref={bottomRef} />
                    </div>

                    <div
                        className="shrink-0 p-3 sm:p-4"
                        style={{
                            borderTop: '1px solid var(--gb-1)',
                            background: 'rgba(11,15,18,0.72)',
                            backdropFilter: 'blur(20px)',
                        }}
                    >
                        <div className="relative flex items-end gap-2">
                            <textarea
                                ref={textareaRef}
                                value={input}
                                onChange={e => setInput(e.target.value)}
                                onKeyDown={e => {
                                    if (e.key === 'Enter' && !e.shiftKey) {
                                        e.preventDefault();
                                        void send();
                                    }
                                }}
                                placeholder={`Message ${headerTitle}…`}
                                rows={1}
                                disabled={sending}
                                className="max-h-[140px] min-h-[48px] w-full resize-none rounded-lg px-4 py-3 pr-14 text-base outline-none disabled:opacity-60 sm:text-[14px]"
                                style={{
                                    background: 'var(--oil-low)',
                                    border: '1px solid var(--gb-1)',
                                    color: 'var(--g-on-surface)',
                                }}
                            />
                            <button
                                type="button"
                                onClick={() => void send()}
                                disabled={sending || !input.trim()}
                                className="absolute bottom-2 right-2 flex h-10 w-10 items-center justify-center rounded-lg transition-transform hover:scale-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                                style={{
                                    background: 'var(--g-accent)',
                                    color: 'var(--g-on-primary)',
                                    boxShadow: 'var(--g-glow-sm)',
                                }}
                                aria-label="Send message"
                            >
                                <span className="material-symbols-outlined text-[20px]">
                                    {sending ? 'hourglass_empty' : 'send'}
                                </span>
                            </button>
                        </div>
                    </div>
                </>
            )}
        </section>
    );

    return (
        <div className="relative flex h-full min-h-0 w-full min-w-0 max-w-full flex-col overflow-hidden">
            <div className="relative flex h-full min-h-0 min-w-0 max-w-full gap-0 overflow-hidden p-0 lg:gap-3 lg:p-3">
                <div
                    className={`min-h-0 min-w-0 w-full lg:w-auto ${
                        mobileShowChat && activeId ? 'hidden lg:flex' : 'flex'
                    }`}
                >
                    {sidebar}
                </div>
                <div
                    className={`min-h-0 min-w-0 flex-1 ${
                        mobileShowChat && activeId ? 'flex' : 'hidden lg:flex'
                    }`}
                >
                    {chatPane}
                </div>
            </div>
        </div>
    );
}
