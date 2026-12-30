/**
 * Cache invalidation utilities for React Query
 * Call these functions after mutations to refresh cached data
 */

export function invalidateProjectsCache() {
    if (typeof window !== 'undefined') {
        // Dispatch a custom event that components can listen to
        window.dispatchEvent(new CustomEvent('invalidate:projects'));
    }
}

export function invalidateItemsCache() {
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('invalidate:items'));
    }
}

export function invalidateUsersCache() {
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('invalidate:users'));
    }
}

export function invalidateActivitiesCache() {
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('invalidate:activities'));
    }
}

export function invalidateDocsCache() {
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('invalidate:docs'));
    }
}

export function invalidateRoadmapsCache() {
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('invalidate:roadmaps'));
    }
}

export function invalidateResourcesCache() {
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('invalidate:resources'));
    }
}

export function invalidatePeopleCache() {
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('invalidate:people'));
    }
}

export function invalidateAllCaches() {
    invalidateProjectsCache();
    invalidateItemsCache();
    invalidateUsersCache();
    invalidateActivitiesCache();
    invalidateDocsCache();
    invalidateRoadmapsCache();
    invalidateResourcesCache();
    invalidatePeopleCache();
}
