/**
 * Browser-only helpers for authenticated requests with CSRF tokens.
 * Import only from client components (files with 'use client').
 */

const CSRF_HEADER = 'x-csrf-token';
const TOKEN_TTL_MS = 5 * 60 * 1000;

let tokenCache: { token: string; at: number } | null = null;

export async function getCsrfToken(): Promise<string> {
    const now = Date.now();
    if (tokenCache && now - tokenCache.at < TOKEN_TTL_MS) {
        return tokenCache.token;
    }
    const res = await fetch('/api/csrf', { credentials: 'same-origin' });
    if (!res.ok) {
        throw new Error('Failed to fetch CSRF token');
    }
    const data = (await res.json()) as { csrfToken: string };
    tokenCache = { token: data.csrfToken, at: now };
    return data.csrfToken;
}

export function invalidateCsrfTokenCache(): void {
    tokenCache = null;
}

/**
 * Like fetch(), but adds x-csrf-token for unsafe methods.
 * Preserves FormData bodies (does not set Content-Type so the boundary is set by the browser).
 */
export async function fetchWithCsrf(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
    const method = (init.method || 'GET').toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
        return fetch(input, { ...init, credentials: init.credentials ?? 'same-origin' });
    }

    const token = await getCsrfToken();
    const headers = new Headers(init.headers);
    headers.set(CSRF_HEADER, token);
    if (init.body instanceof FormData) {
        headers.delete('content-type');
    }

    return fetch(input, {
        ...init,
        headers,
        credentials: init.credentials ?? 'same-origin',
    });
}

/**
 * Send multipart FormData with upload progress.
 */
export function postFormDataWithProgress(
    url: string,
    formData: FormData,
    onProgress?: (percent: number) => void,
    method: 'POST' | 'PATCH' = 'POST'
): Promise<Response> {
    return new Promise((resolve, reject) => {
        void getCsrfToken()
            .then(token => {
                const xhr = new XMLHttpRequest();
                xhr.open(method, url);
                xhr.setRequestHeader(CSRF_HEADER, token);
                xhr.withCredentials = true;
                xhr.upload.onprogress = e => {
                    if (e.lengthComputable && onProgress && e.total > 0) {
                        onProgress(Math.round((e.loaded / e.total) * 100));
                    }
                };
                xhr.onload = () => {
                    const ct = xhr.getResponseHeader('Content-Type') || 'application/json';
                    resolve(
                        new Response(xhr.responseText, {
                            status: xhr.status,
                            statusText: xhr.statusText,
                            headers: { 'Content-Type': ct },
                        })
                    );
                };
                xhr.onerror = () => reject(new Error('Network error'));
                xhr.send(formData);
            })
            .catch(reject);
    });
}
