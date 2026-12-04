export type PresenceMode = 'watching' | 'reading' | 'browsing' | 'idle';

export interface DiscordPresenceActivity {
  mode: PresenceMode;
  details: string;
  state: string;
  animeId?: number;
  mangaId?: number;
  episode?: number;
  chapter?: string;
  audio?: 'sub' | 'dub';
  cover?: string;
  startedAt: number;
  url?: string;
}

function setMeta(name: string, content: string) {
  if (typeof document === 'undefined') return;
  let el = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!content) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement('meta');
    el.name = name;
    document.head.appendChild(el);
  }
  el.content = content;
}

export function syncPresenceToBrowser(enabled: boolean, activity: DiscordPresenceActivity) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const root = document.documentElement;
  root.dataset.rpcEnabled = enabled ? '1' : '0';

  if (!enabled || activity.mode === 'idle') {
    delete root.dataset.rpcMode;
    delete root.dataset.rpcDetails;
    delete root.dataset.rpcState;
    setMeta('premid:details', '');
    setMeta('premid:state', '');
    setMeta('premid:image', '');
    setMeta('premid:mode', '');
    setMeta('premid:url', '');
  } else {
    root.dataset.rpcMode = activity.mode;
    root.dataset.rpcDetails = activity.details;
    root.dataset.rpcState = activity.state;
    setMeta('premid:details', activity.details);
    setMeta('premid:state', activity.state);
    setMeta('premid:image', activity.cover || '');
    setMeta('premid:mode', activity.mode);
    setMeta('premid:url', activity.url || window.location.href);
  }

  try {
    const payload = {
      type: 'ANIME_LOFT_PRESENCE',
      enabled,
      activity: enabled ? activity : null
    };
    window.postMessage(payload, window.location.origin);
    window.dispatchEvent(new CustomEvent('loft:presence', { detail: payload }));
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel('anime-loft-rpc');
      ch.postMessage(payload);
      ch.close();
    }
  } catch {
    /* ignore */
  }

  if (enabled && activity.mode === 'watching' && 'mediaSession' in navigator) {
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: activity.details,
        artist: activity.state,
        album: 'Anime Loft',
        artwork: activity.cover ? [{ src: activity.cover, sizes: '512x512', type: 'image/jpeg' }] : []
      });
    } catch {
      /* ignore */
    }
  }
}
