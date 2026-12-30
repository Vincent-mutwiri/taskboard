import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { PeopleService } from '@/lib/services/people.service';

export async function GET() {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        if (session.role === 'pending') {
            return NextResponse.json({ people: [] });
        }

        const people = await new PeopleService().getAllPeopleStats();
        return NextResponse.json({ people });
    } catch (error) {
        console.error('Error fetching people:', error);
        return NextResponse.json(
            { error: 'Failed to fetch people' },
            { status: 500 }
        );
    }
}
