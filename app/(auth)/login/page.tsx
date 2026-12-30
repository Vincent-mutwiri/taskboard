import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth/session';
import { GoogleLoginButton } from '@/components/auth/GoogleLoginButton';
import { LoginErrorMessage } from '@/components/auth/LoginErrorMessage';
import { getPlatformSettings } from '@/lib/services/platform-settings.service';
import Link from 'next/link';

export default async function LoginPage({
    searchParams,
}: {
    searchParams: Promise<{ error?: string }>;
}) {
    const { error } = await searchParams;
    const session = await getSession();
    const platformSettings = await getPlatformSettings();

    // Redirect authenticated users to dashboard
    if (session.isAuthenticated) {
        redirect('/dashboard');
    }

    return (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-8 border border-gray-100 dark:border-gray-700">
            {/* Logo and Title */}
            <div className="text-center mb-8">
                <div className="flex items-center justify-center gap-2 mb-4">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                        src={platformSettings.faviconUrl}
                        alt=""
                        className="h-10 w-10 rounded-lg object-contain"
                    />
                    <span className="text-2xl font-bold text-gray-900 dark:text-white">{platformSettings.name}</span>
                </div>
                <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">Welcome back</h1>
                <p className="text-gray-600 dark:text-gray-400">Sign in to your account to continue</p>
            </div>

            <LoginErrorMessage error={error} />

            {/* Login Button */}
            <div className="space-y-4">
                <GoogleLoginButton />

                <div className="text-center text-sm text-gray-500 dark:text-gray-400">
                    By signing in, you agree to our Terms of Service and Privacy Policy
                </div>
            </div>

            {/* Back to Home */}
            <div className="mt-8 text-center">
                <Link
                    href="/"
                    className="text-sm text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
                >
                    ← Back to home
                </Link>
            </div>
        </div>
    );
}
