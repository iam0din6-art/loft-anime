'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { usePathname } from '@/i18n/navigation';
import { useAuth } from './auth-provider';

export function DiscordPresenceTracker() {
  const pathname = usePathname();
  const t = useTranslations('discord.presence');
  const { rpcEnabled, rpcShowBrowsing, updatePresence } = useAuth();

  useEffect(() => {
    if (!rpcEnabled) {
      updatePresence({
        mode: 'idle',
        details: 'Anime Loft',
        state: t('hidden')
      });
      return;
    }

    // Player, AnimeDetail & MangaDetail pages emit richer activity when active
    if (pathname.startsWith('/watch')) return;
    if (pathname.startsWith('/anime')) return;
    if (/^\/manga\/\d+/.test(pathname)) return;

    if (!rpcShowBrowsing) {
      updatePresence({
        mode: 'idle',
        details: 'Anime Loft',
        state: t('browsingHidden'),
        url: window.location.href
      });
      return;
    }

    let state = t('browsingHome');
    if (pathname.startsWith('/manga')) state = t('browsingManga');
    else if (pathname.startsWith('/browse')) state = t('browsingCatalog');
    else if (pathname.startsWith('/search')) state = t('browsingSearch');
    else if (pathname.startsWith('/list')) state = t('browsingList');
    else if (pathname.startsWith('/schedule')) state = t('browsingSchedule');
    else if (pathname.startsWith('/settings')) state = t('browsingSettings');
    else if (pathname.startsWith('/about')) state = t('browsingAbout');

    updatePresence({
      mode: 'browsing',
      details: 'Anime Loft',
      state,
      url: window.location.href
    });
  }, [pathname, rpcEnabled, rpcShowBrowsing, updatePresence, t]);

  return null;
}

export function AnimePresenceBridge({
  animeId,
  title,
  cover,
  genres = []
}: {
  animeId: number;
  title: string;
  cover: string;
  genres?: string[];
}) {
  const t = useTranslations('discord.presence');
  const { rpcEnabled, rpcShowBrowsing, updatePresence } = useAuth();

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('loft:anime-context', { detail: { title, genres } }));
    return () => {
      window.dispatchEvent(new CustomEvent('loft:anime-context', { detail: { title: '', genres: [] } }));
    };
  }, [title, genres]);

  useEffect(() => {
    if (!rpcEnabled || !rpcShowBrowsing) {
      if (rpcEnabled) {
        updatePresence({
          mode: 'idle',
          details: 'Anime Loft',
          state: t('browsingHidden')
        });
      }
      return;
    }

    updatePresence({
      mode: 'browsing',
      animeId,
      details: title,
      state: t('viewingAnime'),
      cover,
      url: window.location.href
    });
  }, [animeId, title, cover, rpcEnabled, rpcShowBrowsing, updatePresence, t]);

  return null;
}
