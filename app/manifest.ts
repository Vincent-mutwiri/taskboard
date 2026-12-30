import type { MetadataRoute } from 'next';
import { getPlatformSettings } from '@/lib/services/platform-settings.service';

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const settings = await getPlatformSettings();
  const name = settings.name?.trim() || 'Workspace';
  const shortName =
    name.length <= 12 ? name : name.split(/\s+/)[0]!.slice(0, 12);

  return {
    id: '/',
    name,
    short_name: shortName,
    description:
      'Projects, roadmaps, meetings, docs, and team collaboration — install for quick access.',
    start_url: '/dashboard?source=pwa',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#0A0B0D',
    theme_color: '#0A0B0D',
    lang: 'en',
    categories: ['productivity', 'business'],
    // ?v= busts OS/browser icon caches when the mark changes on deploy
    icons: [
      {
        src: '/icons/icon-192.png?v=3',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png?v=3',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-maskable-192.png?v=3',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icons/icon-maskable-512.png?v=3',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Dashboard',
        short_name: 'Home',
        description: 'Open your workspace dashboard',
        url: '/dashboard?source=pwa-shortcut',
        icons: [{ src: '/icons/icon-192.png?v=3', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Projects',
        short_name: 'Projects',
        description: 'Browse projects',
        url: '/projects?source=pwa-shortcut',
        icons: [{ src: '/icons/icon-192.png?v=3', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Meetings',
        short_name: 'Meetings',
        description: 'Upcoming meetings',
        url: '/meetings?source=pwa-shortcut',
        icons: [{ src: '/icons/icon-192.png?v=3', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'AI Assistant',
        short_name: 'Assistant',
        description: 'Workspace AI copilot',
        url: '/assistant?source=pwa-shortcut',
        icons: [{ src: '/icons/icon-192.png?v=3', sizes: '192x192', type: 'image/png' }],
      },
    ],
  };
}
