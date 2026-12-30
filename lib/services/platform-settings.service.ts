import {
    DEFAULT_PLATFORM_SETTINGS,
    PlatformSettings,
} from '@/lib/types/platform-settings.types';
import { PlatformSettingsRepository } from '@/lib/db/repositories/platform-settings.repository';

const repository = new PlatformSettingsRepository();

export async function getPlatformSettings(): Promise<PlatformSettings> {
    try {
        return await repository.get();
    } catch (error) {
        console.warn('Platform settings unavailable, using defaults:', error);
        return DEFAULT_PLATFORM_SETTINGS;
    }
}
