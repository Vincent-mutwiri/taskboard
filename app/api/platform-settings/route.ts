import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/session';
import { PlatformSettingsRepository } from '@/lib/db/repositories/platform-settings.repository';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';
import {
    AuthenticationError,
    AuthorizationError,
    ValidationError,
    formatErrorResponse,
} from '@/lib/utils/errors';

const repository = new PlatformSettingsRepository();

const PlatformSettingsUpdateSchema = z.object({
    name: z.string().trim().min(1).max(80).optional(),
    faviconUrl: z.string().trim().min(1).max(2048).optional(),
});

export async function GET() {
    try {
        const settings = await repository.get();
        return NextResponse.json({ settings });
    } catch (error) {
        console.error('Error fetching platform settings:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}

export async function PATCH(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }
        if (session.role !== 'admin') {
            throw new AuthorizationError('Only admins can change the platform branding');
        }

        await validateCsrfFromRequest(request);

        const body = await request.json();
        const validationResult = PlatformSettingsUpdateSchema.safeParse(body);
        if (!validationResult.success) {
            throw new ValidationError('Invalid platform settings', validationResult.error.issues);
        }

        const settings = await repository.update(validationResult.data);
        return NextResponse.json({ settings });
    } catch (error) {
        console.error('Error updating platform settings:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
