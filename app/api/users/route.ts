import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import { toUserDisplayInfo } from '@/lib/utils/user-display';

const userRepository = new UserRepository();

/**
 * GET /api/users
 * List all users: id, name, picture and suspended state only
 */
export async function GET(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            );
        }

        const includeSuspended = request.nextUrl.searchParams.get('includeSuspended') === 'true';
        const users = includeSuspended
            ? await userRepository.findAllIncludingSuspended()
            : await userRepository.findAll();

        return NextResponse.json({ users: users.map(toUserDisplayInfo) });
    } catch (error) {
        console.error('Error fetching users:', error);
        return NextResponse.json(
            { error: error instanceof Error ? error.message : 'Failed to fetch users' },
            { status: 500 }
        );
    }
}
