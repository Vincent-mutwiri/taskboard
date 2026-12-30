'use client';

const GAMIFICATION_CHANGED_EVENT = 'gamification:changed';

export function notifyGamificationChanged(): void {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent(GAMIFICATION_CHANGED_EVENT));
}

export function getGamificationChangedEventName(): string {
    return GAMIFICATION_CHANGED_EVENT;
}
