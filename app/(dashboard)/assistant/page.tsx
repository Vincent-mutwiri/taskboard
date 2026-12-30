import { getSession } from '@/lib/auth/session';
import { redirect } from 'next/navigation';
import { AssistantClient } from '@/components/assistant/AssistantClient';
import { isGeminiConfigured } from '@/lib/services/gemini-assistant.service';

export const metadata = {
    title: 'AI Assistant',
    description: 'Workspace-aware intelligence copilot for projects, tasks, and meetings',
};

export default async function AssistantPage() {
    const session = await getSession();
    if (!session.isAuthenticated) redirect('/login');

    const name = session.name || session.email || '';
    const firstName = name.split(/[\s@]/)[0] || 'there';

    return <AssistantClient firstName={firstName} configured={isGeminiConfigured()} />;
}
