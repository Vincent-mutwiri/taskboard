export interface PlatformSettings {
    _id: 'platform';
    name: string;
    faviconUrl: string;
    updatedAt: Date;
}

export interface UpdatePlatformSettingsInput {
    name?: string;
    faviconUrl?: string;
}

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
    _id: 'platform',
    name: 'Taskboard',
    faviconUrl: '/logo.svg',
    updatedAt: new Date(0),
};
