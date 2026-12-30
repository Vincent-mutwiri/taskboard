import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { requireApprovedMember } from '@/lib/auth/permissions';
import type { SessionData } from '@/lib/types/session.types';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';
import { formatErrorResponse } from '@/lib/utils/errors';

/** Every docs-AI route: approved member, plus CSRF for anything that changes state. */
export async function guardDocAi(request: NextRequest, opts: { csrf?: boolean } = { csrf: true }): Promise<SessionData> {
    const session = await getSession();
    requireApprovedMember(session);
    if (opts.csrf !== false) await validateCsrfFromRequest(request);
    return session;
}

export function docAiError(error: unknown): NextResponse {
    const { status, body } = formatErrorResponse(error);
    return NextResponse.json(body, { status });
}
