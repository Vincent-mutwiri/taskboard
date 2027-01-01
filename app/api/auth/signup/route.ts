import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { SignUpSchema } from '@/lib/schemas/auth.schema';
import { UserRepository } from '@/lib/db/repositories/user.repository';
import { setSession } from '@/lib/auth/session';

export async function POST(request: NextRequest) {
    const body = await request.json().catch(() => null);
    const parsed = SignUpSchema.safeParse(body);
    if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
    }
    const { name, email, password } = parsed.data;
    const userRepo = new UserRepository();

    const existing = await userRepo.findByEmail(email);
    if (existing) {
        return NextResponse.json({ error: 'Email is already registered' }, { status: 409 });
    }


    const passwordHash = await bcrypt.hash(password, 12);

    const user = await userRepo.create({
        name,
        email,
        passwordHash,
        role: 'member',
    });

    // 5. Log them in
    await setSession({
        userId: user._id,
        email: user.email,
        name: user.name,
        role: user.role,
        isAuthenticated: true,
    });
    return NextResponse.json({ success: true }, { status: 201 });
}