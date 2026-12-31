import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import { setSession } from '@/lib/auth/session';

export async function POST(request: NextRequest) {
    const body = await request.json().catch(() => null);
    const email = String(body?.email ?? '');
    const password = String(body?.password ?? '');

    const found = await new UserRepository().findForLogin(email);

    const matches = found?.passwordHash ? await bcrypt.compare(password, found.passwordHash) : false;

    if (!found || !matches || found.user.suspended) {
        return NextResponse.json({ error: 'Wrong email or password' }, { status: 401 });
    }

    const { user } = found;
    await setSession({
        userId: user._id,
        email: user.email,
        name: user.name,
        role: user.role,
        isAuthenticated: true,
    });
    return NextResponse.json({ success: true });
}