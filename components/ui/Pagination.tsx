'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from './Button';

export interface PaginationProps {
    currentPage: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
}

export function Pagination({ currentPage, totalPages, hasNext, hasPrev }: PaginationProps) {
    const router = useRouter();
    const searchParams = useSearchParams();

    const navigateToPage = (page: number) => {
        const params = new URLSearchParams(searchParams.toString());
        params.set('page', String(page));
        router.push(`?${params.toString()}`);
    };

    if (totalPages <= 1) {
        return null;
    }

    return (
        <div className="flex items-center justify-center gap-2 mt-6">
            <Button
                variant="secondary"
                onClick={() => navigateToPage(currentPage - 1)}
                disabled={!hasPrev}
            >
                Previous
            </Button>

            <div className="flex items-center gap-2">
                {currentPage > 2 && (
                    <>
                        <Button variant="secondary" onClick={() => navigateToPage(1)}>
                            1
                        </Button>
                        {currentPage > 3 && <span className="px-2">...</span>}
                    </>
                )}

                {hasPrev && (
                    <Button variant="secondary" onClick={() => navigateToPage(currentPage - 1)}>
                        {currentPage - 1}
                    </Button>
                )}

                <Button variant="primary" disabled>
                    {currentPage}
                </Button>

                {hasNext && (
                    <Button variant="secondary" onClick={() => navigateToPage(currentPage + 1)}>
                        {currentPage + 1}
                    </Button>
                )}

                {currentPage < totalPages - 1 && (
                    <>
                        {currentPage < totalPages - 2 && <span className="px-2">...</span>}
                        <Button variant="secondary" onClick={() => navigateToPage(totalPages)}>
                            {totalPages}
                        </Button>
                    </>
                )}
            </div>

            <Button
                variant="secondary"
                onClick={() => navigateToPage(currentPage + 1)}
                disabled={!hasNext}
            >
                Next
            </Button>
        </div>
    );
}
