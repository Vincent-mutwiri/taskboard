import { Filter, UpdateFilter } from 'mongodb';
import { BaseRepository } from '@/lib/mongodb';
import {
    DEFAULT_PLATFORM_SETTINGS,
    PlatformSettings,
    UpdatePlatformSettingsInput,
} from '@/lib/types/platform-settings.types';
import { sanitizeString, sanitizeUrl } from '@/lib/utils/validators';

type PlatformSettingsDocument = PlatformSettings;

export class PlatformSettingsRepository extends BaseRepository<PlatformSettingsDocument> {
    constructor() {
        super('platform_settings');
    }

    private documentToSettings(doc: PlatformSettingsDocument | null): PlatformSettings {
        return {
            ...DEFAULT_PLATFORM_SETTINGS,
            ...(doc ?? {}),
            _id: 'platform',
            name: doc?.name?.trim() || DEFAULT_PLATFORM_SETTINGS.name,
            faviconUrl: doc?.faviconUrl?.trim() || DEFAULT_PLATFORM_SETTINGS.faviconUrl,
            updatedAt: doc?.updatedAt ?? DEFAULT_PLATFORM_SETTINGS.updatedAt,
        };
    }

    async get(): Promise<PlatformSettings> {
        const collection = await this.ensureCollection();
        const doc = await collection.findOne({ _id: 'platform' } as Filter<PlatformSettingsDocument>);
        return this.documentToSettings(doc);
    }

    async update(input: UpdatePlatformSettingsInput): Promise<PlatformSettings> {
        const collection = await this.ensureCollection();
        const updateDoc: UpdatePlatformSettingsInput & { updatedAt: Date } = {
            updatedAt: new Date(),
        };

        if (typeof input.name === 'string') {
            updateDoc.name = sanitizeString(input.name);
        }

        if (typeof input.faviconUrl === 'string') {
            updateDoc.faviconUrl = this.sanitizeFaviconUrl(input.faviconUrl);
        }

        const result = await collection.findOneAndUpdate(
            { _id: 'platform' } as Filter<PlatformSettingsDocument>,
            {
                $set: updateDoc,
                $setOnInsert: { _id: 'platform' },
            } as UpdateFilter<PlatformSettingsDocument>,
            { upsert: true, returnDocument: 'after' }
        );

        return this.documentToSettings(result as PlatformSettingsDocument | null);
    }

    async createIndexes(): Promise<void> {
        const collection = await this.ensureCollection();
        await collection.createIndex({ updatedAt: -1 });
    }

    async ensureDefault(): Promise<void> {
        const collection = await this.ensureCollection();
        await collection.updateOne(
            { _id: 'platform' } as Filter<PlatformSettingsDocument>,
            {
                $setOnInsert: {
                    _id: 'platform',
                    name: DEFAULT_PLATFORM_SETTINGS.name,
                    faviconUrl: DEFAULT_PLATFORM_SETTINGS.faviconUrl,
                    updatedAt: new Date(),
                },
            } as UpdateFilter<PlatformSettingsDocument>,
            { upsert: true }
        );
    }

    private sanitizeFaviconUrl(url: string): string {
        const trimmed = url.trim();
        if (trimmed.startsWith('/')) {
            return trimmed;
        }
        return sanitizeUrl(trimmed);
    }
}
