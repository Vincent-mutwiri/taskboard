import { NextResponse } from 'next/server';

/**
 * POST /api/docs/project-space
 *
 * @deprecated Docs are no longer linked to projects. This endpoint is kept
 * only to return a clear 410 Gone for any lingering callers.
 */
export function POST() {
    return NextResponse.json(
        {
            error: {
                message: 'Project doc spaces are no longer supported. Docs are now independent of projects.',
            },
        },
        { status: 410 },
    );
}
