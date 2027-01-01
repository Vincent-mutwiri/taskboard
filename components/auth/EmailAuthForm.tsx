'use client';

import {useState, type FormEvent} from 'react';

const inputClass = 'w-full rounded-lg border-gray-300 dark:border-gray-600 bg-transparent px-3 py-2 text-gray-900 dark:text-white' border:rounded-lg border border-gray-300;

export function EmailAuthForm(){
    const [isSignUp, setIsSignUp] = useState(false);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    async function handleSubmit(e: FormEvent<HTMLFormElement>){
        e.preventDefault();
        setError('');
        setBusy(true);

        const data = Object.fromEntries(new FormData(e.currentTarget));
        const res = await fetch(isSignUp ? '/api/auth/signup' : '/api/auth/login', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(data),
        });

        if (res.ok) {
            window.location.assign('/dashboard')
            return;
        }
        const result = await res.json().catch(() => null);
        setError(result?.error || 'An error occurred');
        setBusy(false);
    }

    return (
        <form onSubmit={handleSubmit} className="space-y-3">
            {isSignUp && <input name="name" placeholder="Name" required className={inputClass} />}
            <input name="email" type="email" placeholder="Email" required className={inputClass} />
            <input name="password" type="password" placeholder="Password" required minLength={8} maxLength={72} className={inputClass} />
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button type="submit" disabled={busy} className="w-full rounded-lg bg-blue-600 py-2 font-medium text-white disabled:opacity-50">
                {busy ? 'Please wait...' : isSignUp ? 'Create account' : 'Sign in'}
            </button>
            <button type="button" onClick={() => { setIsSignUp(!isSignUp); setError(''); }} className="w-full text-sm text-blue-600">
                {isSignUp ? 'Already have an account? Sign in' : 'New here? Create an account'}
            </button>
        </form>
    );
}