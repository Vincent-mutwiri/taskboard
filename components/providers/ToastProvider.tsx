'use client';

import {
    createContext,
    useCallback,
    useContext,
    useState,
    type ReactNode,
} from 'react';

type ToastVariant = 'success' | 'error' | 'info';

interface ToastItem {
    id: number;
    message: string;
    variant: ToastVariant;
}

type ShowToast = (message: string, variant?: ToastVariant) => void;

const ToastContext = createContext<ShowToast>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
    const [toasts, setToasts] = useState<ToastItem[]>([]);

    const showToast = useCallback((message: string, variant: ToastVariant = 'info') => {
        const id = Date.now() + Math.random();
        setToasts(prev => [...prev, { id, message, variant }]);
        window.setTimeout(() => {
            setToasts(prev => prev.filter(t => t.id !== id));
        }, 4500);
    }, []);

    return (
        <ToastContext.Provider value={showToast}>
            {children}
            <div
                className="pointer-events-none fixed right-4 top-4 z-[400] flex max-w-sm flex-col gap-2"
                aria-live="assertive"
            >
                {toasts.map(t => (
                    <div
                        key={t.id}
                        className={`pointer-events-auto rounded-lg border px-4 py-3 text-sm shadow-lg dark:shadow-black/40 ${t.variant === 'success'
                            ? 'border-green-200 bg-green-50 text-green-900 dark:border-green-900 dark:bg-green-950/90 dark:text-green-100'
                            : t.variant === 'error'
                                ? 'border-red-200 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950/90 dark:text-red-100'
                                : 'border-gray-200 bg-white text-gray-900 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100'
                            }`}
                    >
                        {t.message}
                    </div>
                ))}
            </div>
        </ToastContext.Provider>
    );
}

export function useToast(): ShowToast {
    return useContext(ToastContext);
}
