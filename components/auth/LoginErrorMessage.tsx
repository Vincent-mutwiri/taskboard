type LoginErrorMessageProps = {
    error?: string;
};

const MESSAGES: Record<string, string> = {
    oauth_failed: 'Google sign-in was cancelled or failed. Please try again.',
    no_code: 'Sign-in could not be completed. Please try again.',
    callback_failed: 'Something went wrong during sign-in. Please try again.',
    access_denied:
        'This account is not authorized to use this app. Contact an administrator if you need access.',
    account_suspended: 'This account has been suspended. Contact an administrator if you need access restored.',
};

export function LoginErrorMessage({ error }: LoginErrorMessageProps) {
    if (!error) return null;
    const text = MESSAGES[error] ?? MESSAGES.callback_failed;
    return (
        <div
            role="alert"
            className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200"
        >
            {text}
        </div>
    );
}
