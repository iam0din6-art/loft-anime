export interface StreamServer {
  id: string;
  label: string;
  url: string;
}

// Providers that work inside an iframe and survive ad blockers.
// MegaPlay (animeplay.cfd) is a domain wrapper that forwards the player
// events (postMessage) and is meant to be embedded on your own site.
export const DEFAULT_SERVERS: StreamServer[] = [
  { id: 'megaplay', label: 'MegaPlay', url: 'https://animeplay.cfd/stream/ani/{anilistId}/{ep}/{audio}' },
  { id: 'megaplay-direct', label: 'MegaPlay (direct)', url: 'https://megaplay.buzz/stream/ani/{anilistId}/{ep}/{audio}' },
  { id: 'vidnest', label: 'VidNest', url: 'https://vidnest.fun/animepahe/{anilistId}/{ep}/{audio}' }
];

export function buildEmbedUrl(server: StreamServer, opts: { anilistId: number; malId?: number | null; ep: number; audio: string }): string | null {
  if (/\{malId\}/.test(server.url) && !opts.malId) return null;
  return server.url
    .replace(/\{anilistId\}/g, String(opts.anilistId))
    .replace(/\{malId\}/g, String(opts.malId ?? ''))
    .replace(/\{ep\}/g, String(opts.ep))
    .replace(/\{audio\}/g, opts.audio);
}