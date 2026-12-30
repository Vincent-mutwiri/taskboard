import type { Metadata } from 'next';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { getPlatformSettings } from '@/lib/services/platform-settings.service';

export async function generateMetadata(): Promise<Metadata> {
    const settings = await getPlatformSettings();

    return {
        title: `Sign In - ${settings.name}`,
        description: `Sign in to ${settings.name} to manage your projects and tasks`,
    };
}

export default function AuthLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50 dark:from-gray-900 dark:via-gray-950 dark:to-gray-900 flex items-center justify-center p-4 relative">
            <div className="absolute top-4 right-4">
                <ThemeToggle />
            </div>
            <div className="w-full max-w-md">
                {children}
            </div>
        </div>
    );
}
