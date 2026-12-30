'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PersonCard } from '@/components/people/PersonCard';
import { useEffect } from 'react';

function PeopleGridSkeleton() {
    return (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
                <div
                    key={i}
                    className="rounded-lg p-6 animate-pulse"
                    style={{
                        background: 'var(--oil-lowest)',
                        border: '1px solid var(--gb-1)',
                    }}
                >
                    <div className="flex gap-4 mb-4">
                        <div className="w-16 h-16 rounded-full" style={{ background: 'var(--oil-low)' }} />
                        <div className="flex-1">
                            <div className="h-5 rounded mb-2" style={{ background: 'var(--oil-low)', width: '60%' }} />
                            <div className="h-4 rounded" style={{ background: 'var(--oil-low)', width: '40%' }} />
                        </div>
                    </div>
                    <div className="h-3 rounded mb-2" style={{ background: 'var(--oil-low)' }} />
                    <div className="h-3 rounded" style={{ background: 'var(--oil-low)', width: '80%' }} />
                </div>
            ))}
        </div>
    );
}

async function fetchPeople() {
    const response = await fetch('/api/people', {
        credentials: 'same-origin',
    });
    if (!response.ok) throw new Error('Failed to fetch people');
    const data = await response.json();
    return data.people || data.data || [];
}

export function PeopleListCached() {
    const queryClient = useQueryClient();
    
    const { data: people, isLoading, error } = useQuery({
        queryKey: ['people'],
        queryFn: fetchPeople,
        staleTime: 5 * 60 * 1000,
        gcTime: 10 * 60 * 1000,
    });

    useEffect(() => {
        const handleInvalidate = () => {
            queryClient.invalidateQueries({ queryKey: ['people'] });
        };
        window.addEventListener('invalidate:people', handleInvalidate);
        return () => window.removeEventListener('invalidate:people', handleInvalidate);
    }, [queryClient]);

    if (isLoading) return <PeopleGridSkeleton />;

    if (error) {
        return (
            <div className="rounded-lg py-12 text-center" style={{ background: 'var(--oil-lowest)', border: '1px solid var(--gb-1)' }}>
                <span className="material-symbols-outlined mx-auto text-[48px] text-red-500">error</span>
                <h3 className="mt-2 text-sm font-medium" style={{ color: 'var(--g-on-surface)' }}>Error loading people</h3>
            </div>
        );
    }

    if (!people || people.length === 0) {
        return (
            <div className="rounded-lg py-12 text-center" style={{ background: 'var(--oil-lowest)', border: '1px solid var(--gb-1)' }}>
                <h2 className="text-sm font-semibold" style={{ color: 'var(--g-on-surface)' }}>No people found</h2>
                <p className="mt-1 text-sm" style={{ color: 'var(--g-outline)' }}>Invite a teammate to get started.</p>
            </div>
        );
    }

    return (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {people.map((person: any) => <PersonCard key={person.user._id} person={person} />)}
        </div>
    );
}
