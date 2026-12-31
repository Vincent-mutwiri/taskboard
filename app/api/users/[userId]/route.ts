import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import { toUserDisplayInfo } from '@/lib/utils/user-display';
import { z } from 'zod';
import { formatErrorResponse, AuthenticationError, AuthorizationError, NotFoundError, ValidationError } from '@/lib/utils/errors';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';

const userRepository = new UserRepository();

const UpdateUserSchema = z.object({
    notificationEnabled: z.boolean().optional(),
    suspended: z.boolean().optional(),
    commentDigestMode: z.enum(['instant', 'daily']).optional(),
    name: z.string().min(1).optional(),
    avatarUrl: z.string().url().optional().nullable(),
    lastReadActivityAt: z.coerce.date().optional(),
});

/**
 * PATCH /api/users/[userId]
 * Update user settings
 */
export async function PATCH(
    request: NextRequest,
    { params }: { params: Promise<{ userId: string }> }
) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        // Validate CSRF token
        await validateCsrfFromRequest(request);

        const { userId } = await params;

        // Validate user can only update their own settings
        if (session.userId !== userId) {
            throw new AuthorizationError('You can only update your own settings');
        }

        const body = await request.json();
        const validationResult = UpdateUserSchema.safeParse(body);

        if (!validationResult.success) {
            throw new ValidationError('Invalid input', validationResult.error.issues);
        }

        const updatedUser = await userRepository.update(userId, validationResult.data);

        if (!updatedUser) {
            throw new NotFoundError('User');
        }

        return NextResponse.json({
            user: {
                ...toUserDisplayInfo(updatedUser),
                notificationEnabled: updatedUser.notificationEnabled,
                commentDigestMode: updatedUser.commentDigestMode,
            },
        });
    } catch (error) {
        console.error('Error updating user:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}
