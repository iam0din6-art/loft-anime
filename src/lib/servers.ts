export interface StreamServer {
  id: string;
  label: string;
  url: string;
}

export const DEFAULT_SERVERS: StreamServer[] = [
  { id: 'vidsrcme', label: 'Vidsrc.me', url: 'https://vidsrc.me/embed/anime/ani{anilistId}/{ep}/{audio}' },
  { id: 'vidlink', label: 'VidLink Pro', url: 'https://vidlink.pro/anime/{malId}/{ep}/{audio}' },
  { id: 'vidsrcnet', label: 'Vidsrc.net', url: 'https://vidsrc.net/embed/anime/ani{anilistId}/{ep}/{audio}' },
  { id: 'multiembed', label: 'MultiEmbed', url: 'https://multiembed.mov/directstream.php?video_id={anilistId}&s=1&e={ep}' }
];

export function buildEmbedUrl(server: StreamServer, opts: { anilistId: number; malId?: number | null; ep: number; audio: string }): string | null {
  if (/\{malId\}/.test(server.url) && !opts.malId) return null;
  return server.url
    .replace(/\{anilistId\}/g, String(opts.anilistId))
    .replace(/\{malId\}/g, String(opts.malId ?? ''))
    .replace(/\{ep\}/g, String(opts.ep))
    .replace(/\{audio\}/g, opts.audio);
}