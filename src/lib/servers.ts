export interface StreamServer {
  id: string;
  label: string;
  url: string;
  note?: string;
}

export interface AdultExternalSource {
  id: string;
  label: string;
  buildUrl: (title: string) => string;
}

// Verified live embed providers mapped by AniList ID or MyAnimeList ID.
export const DEFAULT_SERVERS: StreamServer[] = [
  {
    id: 'vidnest',
    label: 'VidNest',
    url: 'https://vidnest.fun/anime/{anilistId}/{ep}/{audio}',
    note: 'Primary · AniList'
  },
  {
    id: 'vidnest-pahe',
    label: 'VidNest Pahe',
    url: 'https://vidnest.fun/animepahe/{anilistId}/{ep}/{audio}',
    note: 'AnimePahe mirror'
  },
  {
    id: 'vidlink',
    label: 'VidLink',
    url: 'https://vidlink.pro/anime/{malId}/{ep}/{audio}?fallback=true&primaryColor=0193E9',
    note: 'MAL · Auto-fallback'
  },
  {
    id: 'vidnest-lamda',
    label: 'VidNest Lambda',
    url: 'https://vidnest.fun/anime/{anilistId}/{ep}/{audio}?server=lamda',
    note: 'Alt node'
  }
];

export const ADULT_EXTERNAL_SOURCES: AdultExternalSource[] = [
  {
    id: 'watchhentai',
    label: 'WatchHentai',
    buildUrl: (title) => `https://watchhentai.net/?s=${encodeURIComponent(title)}`
  },
  {
    id: 'hentaimama',
    label: 'HentaiMama',
    buildUrl: (title) => `https://hentaimama.io/?s=${encodeURIComponent(title)}`
  },
  {
    id: 'hentaigasm',
    label: 'HentaiGasm',
    buildUrl: (title) => `https://hentaigasm.com/?s=${encodeURIComponent(title)}`
  },
  {
    id: 'hanime',
    label: 'Hanime.tv',
    buildUrl: (title) => `https://hanime.tv/search?q=${encodeURIComponent(title)}`
  },
  {
    id: 'animeidhentai',
    label: 'AnimeIDHentai',
    buildUrl: (title) => `https://animeidhentai.com/search/${encodeURIComponent(title)}`
  }
];

export function buildEmbedUrl(
  server: StreamServer,
  opts: { anilistId: number; malId?: number | null; ep: number; audio: string }
): string | null {
  if (/\{malId\}/.test(server.url) && !opts.malId) return null;
  return server.url
    .replace(/\{anilistId\}/g, String(opts.anilistId))
    .replace(/\{malId\}/g, String(opts.malId ?? ''))
    .replace(/\{ep\}/g, String(opts.ep))
    .replace(/\{audio\}/g, opts.audio);
}