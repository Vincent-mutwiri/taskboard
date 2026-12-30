import type { NextRequest } from 'next/server';

/**
 * OAuth redirect_uri must be identical in the authorize request and token exchange.
 * When GOOGLE_REDIRECT_URI uses `localhost` but the user opens `127.0.0.1` (or vice versa),
 * Google rejects the flow. Prefer the request URL's origin when it differs from the env URI.
 */
export function getGoogleRedirectUri(request: NextRequest): string {
  const fromRequest = new URL('/api/auth/callback', request.url).href;
  const explicit = process.env.GOOGLE_REDIRECT_URI?.trim();

  if (!explicit) {
    return fromRequest;
  }

  try {
    const explicitOrigin = new URL(explicit).origin;
    const requestOrigin = new URL(request.url).origin;
    if (explicitOrigin !== requestOrigin) {
      return fromRequest;
    }
  } catch {
    return fromRequest;
  }

  return explicit;
}

export function getGoogleCalendarRedirectUri(request: NextRequest): string {
  const fromRequest = new URL('/api/calendar/callback', request.url).href;
  const explicit = process.env.GOOGLE_CALENDAR_REDIRECT_URI?.trim();

  if (!explicit) {
    return fromRequest;
  }

  try {
    const explicitOrigin = new URL(explicit).origin;
    const requestOrigin = new URL(request.url).origin;
    if (explicitOrigin !== requestOrigin) {
      return fromRequest;
    }
  } catch {
    return fromRequest;
  }

  return explicit;
}
