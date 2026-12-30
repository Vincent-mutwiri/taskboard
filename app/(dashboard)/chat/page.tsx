import { getSession } from '@/lib/auth/session';
import { redirect } from 'next/navigation';
import { ChatClient } from '@/components/chat/ChatClient';

export const metadata = {
    title: 'Chat',
    description: 'Team room and direct messages with realtime presence',
};

export default async function ChatPage() {
    const session = await getSession();
    if (!session.isAuthenticated) {
        redirect('/login');
    }

    return (
        <div className="chat-shell">
            <ChatClient currentUserId={session.userId} />
        </div>
    );
}
