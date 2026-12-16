'use client';

export interface ClientHlsSourceMeta {
  url: string;
  isM3U8: boolean;
  provider: 'hianime' | 'animehub' | 'aniwave' | 'allanime';
  cleanRaw?: boolean;
  quality?: string;
  audioLang?: string;
  audioLangs?: string[];
  hasMultiAudio?: boolean;
}

export interface ClientHlsTrack {
  url: string;
  label: string;
  lang: string;
  kind: string;
}

export interface ClientSubtitleItem {
  url: string;
  label: string;
  lang: string;
}

export interface ClientSkipInterval {
  type: 'op' | 'ed';
  startTime: number;
  endTime: number;
}

export interface ClientStreamFallbackResult {
  rawSources: ClientHlsSourceMeta[];
  dubSources: ClientHlsSourceMeta[];
  tracks: ClientHlsTrack[];
  subtitles: ClientSubtitleItem[];
  skipIntervals: ClientSkipInterval[];
  malId: number | null;
}

const SUBTITLE_LANG_META: Record<string, { iso: string; label: string; priority: number }> = {
  pob: { iso: 'pt', label: 'Português (BR)', priority: 1 },
  por: { iso: 'pt', label: 'Português', priority: 2 },
  'pt-br': { iso: 'pt', label: 'Português (BR)', priority: 1 },
  pt: { iso: 'pt', label: 'Português', priority: 2 },
  eng: { iso: 'en', label: 'English', priority: 3 },
  en: { iso: 'en', label: 'English', priority: 3 },
  ben: { iso: 'bn', label: 'বাংলা (Bengali)', priority: 4 },
  bn: { iso: 'bn', label: 'বাংলা (Bengali)', priority: 4 },
  hin: { iso: 'hi', label: 'हिन्दी (Hindi)', priority: 5 },
  hi: { iso: 'hi', label: 'हिन्दी (Hindi)', priority: 5 },
  spa: { iso: 'es', label: 'Español', priority: 6 },
  es: { iso: 'es', label: 'Español', priority: 6 },
  fre: { iso: 'fr', label: 'Français', priority: 7 },
  fra: { iso: 'fr', label: 'Français', priority: 7 },
  fr: { iso: 'fr', label: 'Français', priority: 7 },
  ger: { iso: 'de', label: 'Deutsch', priority: 8 },
  deu: { iso: 'de', label: 'Deutsch', priority: 8 },
  de: { iso: 'de', label: 'Deutsch', priority: 8 },
  jpn: { iso: 'ja', label: '日本語', priority: 9 },
  ja: { iso: 'ja', label: '日本語', priority: 9 },
  kor: { iso: 'ko', label: '한국어', priority: 10 },
  ko: { iso: 'ko', label: '한국어', priority: 10 },
  rus: { iso: 'ru', label: 'Русский', priority: 11 },
  ru: { iso: 'ru', label: 'Русский', priority: 11 },
  zho: { iso: 'zh', label: '中文', priority: 12 },
  chi: { iso: 'zh', label: '中文', priority: 12 },
  zh: { iso: 'zh', label: '中文', priority: 12 },
  ara: { iso: 'ar', label: 'العربية', priority: 14 },
  ar: { iso: 'ar', label: 'العربية', priority: 14 }
};

let cachedVidnestKey: { value: string; expiresAt: number } | null = null;
let keyInflight: Promise<string | null> | null = null;

function buildProxyUrl(targetUrl: string, referer?: string | null, extHint?: string): string {
  const qs = new URLSearchParams({ url: targetUrl });
  if (referer) qs.set('referer', referer);
  if (extHint) qs.set('ext', extHint);
  return `/api/v1/stream-proxy?${qs.toString()}`;
}

function isSafeHttps(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:') return null;
    return u.toString();
  } catch {
    return null;
  }
}

function normText(s: string): string {
  return s
    .toLowerCase()
    .replace(/['’]s\b/g, 's')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function mapSubtitleIso(label: string, rawLang?: string): string {
  const src = `${rawLang || ''} ${label}`.toLowerCase();
  if (/portugu|brazil|brasil|\bpt\b|\bpt-br\b|\bpob\b/.test(src)) return 'pt';
  if (/english|\beng\b|\ben\b/.test(src)) return 'en';
  if (/span|espa|\bspa\b|\bes\b/.test(src)) return 'es';
  if (/fren|fran|\bfre\b|\bfr\b/.test(src)) return 'fr';
  if (/germ|deut|\bger\b|\bdeu\b|\bde\b/.test(src)) return 'de';
  if (/ital|\bita\b|\bit\b/.test(src)) return 'it';
  if (/beng|bang|\bben\b|\bbn\b/.test(src)) return 'bn';
  if (/hind|\bhin\b|\bhi\b/.test(src)) return 'hi';
  if (/arab|\bara\b|\bar\b/.test(src)) return 'ar';
  if (/japan|nihon|\bjpn\b|\bja\b/.test(src)) return 'ja';
  if (/kore|\bkor\b|\bko\b/.test(src)) return 'ko';
  if (/russ|\brus\b|\bru\b/.test(src)) return 'ru';
  if (/chin|mand|\bchi\b|\bzho\b|\bzh\b/.test(src)) return 'zh';
  return (rawLang || label || 'und').slice(0, 2).toLowerCase();
}

async function clientFetchTimeout(url: string, init: RequestInit = {}, timeoutMs = 5500): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchVidnestKeyClient(): Promise<string | null> {
  if (cachedVidnestKey && Date.now() < cachedVidnestKey.expiresAt) {
    return cachedVidnestKey.value;
  }
  if (keyInflight) return keyInflight;

  keyInflight = (async () => {
    try {
      const res = await clientFetchTimeout('/api/v1/vidnest-key', {}, 6000);
      if (!res.ok) return null;
      const json = (await res.json()) as { key?: string | null };
      if (json.key) {
        cachedVidnestKey = { value: json.key, expiresAt: Date.now() + 60 * 60 * 1000 };
        return json.key;
      }
      return null;
    } catch {
      return null;
    } finally {
      keyInflight = null;
    }
  })();

  return keyInflight;
}

async function decryptVidnestClientPayload(
  payload: { v?: number; d?: string; n?: string },
  transportKey: string
): Promise<Record<string, unknown> | null> {
  if (!payload || payload.v !== 2 || !payload.d || !payload.n) {
    return payload as Record<string, unknown>;
  }
  try {
    const enc = new TextEncoder();
    const hashBuf = await crypto.subtle.digest('SHA-256', enc.encode(`${payload.n}|${transportKey}`));
    const aesKey = await crypto.subtle.importKey('raw', hashBuf, { name: 'AES-GCM' }, false, ['decrypt']);
    const b64 = payload.d.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (b64.length % 4)) % 4;
    const binStr = atob(b64 + '='.repeat(padLen));
    const raw = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) raw[i] = binStr.charCodeAt(i);
    if (raw.length < 28) return null;
    const iv = raw.subarray(0, 12);
    const body = raw.subarray(12);
    const decBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, body);
    return JSON.parse(new TextDecoder().decode(decBuf)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function fetchVidnestClientEndpoint(
  baseUrl: string,
  transportKey: string
): Promise<Record<string, unknown> | null> {
  try {
    const rand = new Uint8Array(16);
    crypto.getRandomValues(rand);
    let bin = '';
    for (let i = 0; i < rand.length; i++) bin += String.fromCharCode(rand[i]);
    const nonce = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const res = await clientFetchTimeout(`${baseUrl}?_n=${encodeURIComponent(nonce)}`, {}, 5500);
    if (!res.ok) return null;
    const json = (await res.json()) as { v?: number; d?: string; n?: string };
    return await decryptVidnestClientPayload(json, transportKey);
  } catch {
    return null;
  }
}

async function resolveVidnestClient(
  anilistId: number,
  ep: number,
  audio: 'sub' | 'dub'
): Promise<{
  sources: ClientHlsSourceMeta[];
  tracks: ClientHlsTrack[];
  skipIntervals: ClientSkipInterval[];
}> {
  const key = await fetchVidnestKeyClient();
  if (!key) return { sources: [], tracks: [], skipIntervals: [] };

  const defs = [
    {
      provider: 'hianime' as const,
      url: `https://promox.vidnest.fun/hianime/anime/${anilistId}/${ep}/${audio}/hd-2`,
      ref: 'https://megaplay.buzz/'
    },
    {
      provider: 'animehub' as const,
      url: `https://promox.vidnest.fun/animehub/${anilistId}/${ep}/${audio}`,
      ref: 'https://play2.echovideo.ru/'
    },
    {
      provider: 'aniwave' as const,
      url: `https://promox.vidnest.fun/aniwave_hls/${anilistId}/${ep}/${audio}`,
      ref: 'https://play.vhscdn.to/'
    },
    ...(audio === 'dub'
      ? [
          {
            provider: 'hianime' as const,
            url: `https://promox.vidnest.fun/hianime/anime/${anilistId}/${ep}/dub/hd-1`,
            ref: 'https://megaplay.buzz/'
          }
        ]
      : [])
  ];

  let subUrlSet: Set<string> | null = null;
  if (audio === 'dub') {
    const [hiSub, hubSub] = await Promise.all([
      fetchVidnestClientEndpoint(`https://promox.vidnest.fun/hianime/anime/${anilistId}/${ep}/sub/hd-2`, key),
      fetchVidnestClientEndpoint(`https://promox.vidnest.fun/animehub/${anilistId}/${ep}/sub`, key)
    ]);
    subUrlSet = new Set(
      [
        ...(Array.isArray(hiSub?.sources) ? (hiSub.sources as Array<{ url?: string; file?: string }>) : []),
        ...(Array.isArray(hubSub?.sources) ? (hubSub.sources as Array<{ url?: string; file?: string }>) : [])
      ]
        .map((s) => (s.url || s.file || '').trim())
        .filter(Boolean)
    );
  }

  const results = await Promise.all(defs.map(async (def) => ({ def, dec: await fetchVidnestClientEndpoint(def.url, key) })));
  const sources: ClientHlsSourceMeta[] = [];
  const tracks: ClientHlsTrack[] = [];
  const skipIntervals: ClientSkipInterval[] = [];
  const seenSrc = new Set<string>();
  const seenTr = new Set<string>();

  for (const { def, dec } of results) {
    if (!dec) continue;

    const intro = dec.intro as { start?: number; end?: number } | undefined;
    if (
      typeof intro?.start === 'number' &&
      typeof intro?.end === 'number' &&
      intro.end > intro.start &&
      !skipIntervals.some((s) => s.type === 'op')
    ) {
      skipIntervals.push({ type: 'op', startTime: intro.start, endTime: intro.end });
    }
    const outro = dec.outro as { start?: number; end?: number } | undefined;
    if (
      typeof outro?.start === 'number' &&
      typeof outro?.end === 'number' &&
      outro.end > outro.start &&
      !skipIntervals.some((s) => s.type === 'ed')
    ) {
      skipIntervals.push({ type: 'ed', startTime: outro.start, endTime: outro.end });
    }

    const rawTracks = [
      ...(Array.isArray(dec.tracks) ? dec.tracks : []),
      ...(Array.isArray(dec.subtitles) ? dec.subtitles : [])
    ] as Array<{ file?: string; url?: string; label?: string; lang?: string; kind?: string }>;

    for (const tr of rawTracks) {
      if (tr.kind === 'thumbnails') continue;
      const safe = isSafeHttps(tr.file || tr.url || '');
      if (!safe) continue;
      const label = (tr.label || tr.lang || 'Subtitles').trim();
      const lang = mapSubtitleIso(label, tr.lang);
      const dedupKey = `${lang}:${safe}`;
      if (seenTr.has(dedupKey)) continue;
      seenTr.add(dedupKey);
      tracks.push({
        url: buildProxyUrl(safe, def.ref),
        label,
        lang,
        kind: tr.kind || 'subtitles'
      });
    }

    const rawSources = [
      ...(Array.isArray(dec.sources) ? dec.sources : []),
      ...(Array.isArray(dec.multiSrc) ? dec.multiSrc : [])
    ] as Array<{ url?: string; file?: string; referer?: string; label?: string; lang?: string }>;

    for (const s of rawSources) {
      const safe = isSafeHttps(s.url || s.file || '');
      if (!safe || seenSrc.has(safe)) continue;
      if (audio === 'dub' && subUrlSet?.has(safe) && def.provider !== 'aniwave') continue;
      seenSrc.add(safe);
      const ref = isSafeHttps(s.referer || '') || def.ref;
      const isM3U8 = !/\.mp4(\?|$)/i.test(safe);
      sources.push({
        url: buildProxyUrl(safe, ref, isM3U8 ? undefined : 'mp4'),
        isM3U8,
        provider: def.provider,
        cleanRaw: true,
        audioLang: audio === 'dub' ? 'en' : 'ja',
        audioLangs: audio === 'dub' ? ['en'] : ['ja']
      });
    }
  }

  return { sources, tracks, skipIntervals };
}

function decodeAllAnimeSourceUrl(raw: string): string {
  if (!raw || !raw.startsWith('--')) return raw;
  const hex = raw.slice(2);
  let out = '';
  for (let i = 0; i + 1 < hex.length; i += 2) {
    const code = parseInt(hex.slice(i, i + 2), 16);
    if (!Number.isNaN(code)) out += String.fromCharCode(code ^ 56);
  }
  return out;
}

async function resolveAllAnimeClient(
  anilistId: number,
  title: string,
  ep: number,
  audio: 'sub' | 'dub',
  allowAdult: boolean
): Promise<ClientHlsSourceMeta[]> {
  if (!title.trim()) return [];
  try {
    const sRes = await clientFetchTimeout(
      'https://api.allanime.day/api',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          query: `query($search: SearchInput, $limit: Int, $translationType: VaildTranslationTypeEnumType) {
            shows(search: $search, limit: $limit, page: 1, translationType: $translationType, countryOrigin: ALL) {
              edges { _id name englishName aniListId availableEpisodesDetail }
            }
          }`,
          variables: {
            search: { allowAdult, allowUnknown: false, query: title.trim() },
            limit: 10,
            translationType: audio
          }
        })
      },
      5000
    );
    if (!sRes.ok) return [];
    const sJson = (await sRes.json()) as {
      data?: {
        shows?: {
          edges?: Array<{
            _id?: string;
            name?: string;
            englishName?: string | null;
            aniListId?: string | null;
            availableEpisodesDetail?: { sub?: string[]; dub?: string[] };
          }>;
        };
      };
    };
    const edges = sJson.data?.shows?.edges || [];
    const target = normText(title);
    const match =
      edges.find(
        (e) =>
          Number(e.aniListId) === anilistId &&
          (e.availableEpisodesDetail?.[audio] || []).includes(String(ep))
      ) ||
      edges.find((e) => {
        const avail = e.availableEpisodesDetail?.[audio] || [];
        if (!avail.includes(String(ep))) return false;
        const cands = [e.englishName, e.name].filter(Boolean).map((x) => normText(x || ''));
        return cands.some((c) => c === target || c.startsWith(`${target} `) || target.startsWith(`${c} `));
      });
    if (!match?._id) return [];

    const epRes = await clientFetchTimeout(
      'https://api.allanime.day/api',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          query: `query($showId: String!, $translationType: VaildTranslationTypeEnumType!, $episodeString: String!) {
            episode(showId: $showId, translationType: $translationType, episodeString: $episodeString) { sourceUrls }
          }`,
          variables: { showId: match._id, translationType: audio, episodeString: String(ep) }
        })
      },
      5000
    );
    if (!epRes.ok) return [];
    const epJson = (await epRes.json()) as {
      data?: { episode?: { sourceUrls?: Array<{ sourceUrl?: string; priority?: number }> } };
    };
    const rawList = (epJson.data?.episode?.sourceUrls || [])
      .map((s) => ({ decoded: decodeAllAnimeSourceUrl(s.sourceUrl || ''), prio: Number(s.priority || 0) }))
      .filter((s) => s.decoded.includes('/apivtwo/clock') || isSafeHttps(s.decoded))
      .sort((a, b) => b.prio - a.prio);

    const out: ClientHlsSourceMeta[] = [];
    const seen = new Set<string>();
    for (const item of rawList.slice(0, 3)) {
      if (item.decoded.startsWith('/apivtwo/clock')) {
        const path = item.decoded
          .replace('/apivtwo/clock?', '/apivtwo/clock.json?')
          .replace('/apivtwo/clock.json.json', '/apivtwo/clock.json');
        const cUrl = `https://allanime.day${path.startsWith('/') ? '' : '/'}${path}`;
        const cRes = await clientFetchTimeout(cUrl, { headers: { Accept: 'application/json' } }, 4500).catch(() => null);
        if (!cRes?.ok) continue;
        const cJson = (await cRes.json()) as { links?: Array<{ link?: string; hls?: boolean }> };
        for (const lk of cJson.links || []) {
          const safe = isSafeHttps(lk.link || '');
          if (!safe || seen.has(safe)) continue;
          seen.add(safe);
          const isM3U8 = Boolean(lk.hls || safe.includes('.m3u8'));
          out.push({
            url: buildProxyUrl(safe, null, isM3U8 ? undefined : 'mp4'),
            isM3U8,
            provider: 'allanime',
            cleanRaw: true,
            audioLang: audio === 'dub' ? 'en' : 'ja',
            audioLangs: [audio === 'dub' ? 'en' : 'ja']
          });
        }
      } else {
        const safe = isSafeHttps(item.decoded);
        if (safe && /\.(m3u8|mp4)(\?|$)/i.test(safe) && !seen.has(safe)) {
          seen.add(safe);
          const isM3U8 = safe.includes('.m3u8');
          out.push({
            url: buildProxyUrl(safe, null, isM3U8 ? undefined : 'mp4'),
            isM3U8,
            provider: 'allanime',
            cleanRaw: true,
            audioLang: audio === 'dub' ? 'en' : 'ja',
            audioLangs: [audio === 'dub' ? 'en' : 'ja']
          });
        }
      }
      if (out.length >= 2) break;
    }
    return out;
  } catch {
    return [];
  }
}

async function resolveCommunitySubtitlesClient(opts: {
  anilistId: number;
  ep: number;
  format?: string | null;
  title: string;
  preferredLang: string;
}): Promise<{ subtitles: ClientSubtitleItem[]; malId: number | null }> {
  try {
    const zipRes = await clientFetchTimeout(`https://api.ani.zip/mappings?anilist_id=${opts.anilistId}`, {}, 5000).catch(
      () => null
    );
    const zipJson = zipRes?.ok
      ? ((await zipRes.json()) as {
          mappings?: { mal_id?: number; imdb_id?: string; type?: string };
          episodes?: Record<string, { seasonNumber?: number; episodeNumber?: number }>;
        })
      : null;

    const malId = typeof zipJson?.mappings?.mal_id === 'number' ? zipJson.mappings.mal_id : null;
    const isMovie = (opts.format || '').toUpperCase() === 'MOVIE' || zipJson?.mappings?.type?.toUpperCase() === 'MOVIE';
    let imdbId = zipJson?.mappings?.imdb_id?.trim() || null;

    if (!imdbId || !/^tt\d+$/i.test(imdbId)) {
      const cat = isMovie ? 'movie' : 'series';
      const cmRes = await clientFetchTimeout(
        `https://v3-cinemeta.strem.io/catalog/${cat}/top/search=${encodeURIComponent(opts.title.trim())}.json`,
        {},
        4500
      ).catch(() => null);
      if (cmRes?.ok) {
        const cmJson = (await cmRes.json()) as { metas?: Array<{ id?: string; imdb_id?: string; name?: string }> };
        const target = normText(opts.title);
        const match = (cmJson.metas || []).find((m) => {
          const id = m.imdb_id || m.id || '';
          const mn = normText(m.name || '');
          return /^tt\d+$/i.test(id) && (mn === target || mn.startsWith(target) || target.startsWith(mn));
        });
        imdbId = (match?.imdb_id || match?.id || '').trim() || null;
      }
    }

    if (!imdbId || !/^tt\d+$/i.test(imdbId)) {
      return { subtitles: [], malId };
    }

    const epInfo = zipJson?.episodes?.[String(opts.ep)];
    const season = typeof epInfo?.seasonNumber === 'number' && epInfo.seasonNumber > 0 ? epInfo.seasonNumber : 1;
    const mappedEp =
      typeof epInfo?.episodeNumber === 'number' && epInfo.episodeNumber > 0 ? epInfo.episodeNumber : opts.ep;

    const urls = isMovie
      ? [`https://opensubtitles-v3.strem.io/subtitles/movie/${encodeURIComponent(imdbId)}.json`]
      : Array.from(
          new Set([
            `https://opensubtitles-v3.strem.io/subtitles/series/${encodeURIComponent(imdbId)}:${season}:${mappedEp}.json`,
            `https://opensubtitles-v3.strem.io/subtitles/series/${encodeURIComponent(imdbId)}:1:${opts.ep}.json`
          ])
        );

    let rawSubs: Array<{ url?: string; lang?: string; subtitleFileName?: string }> = [];
    for (const u of urls) {
      const r = await clientFetchTimeout(u, {}, 4500).catch(() => null);
      if (!r?.ok) continue;
      const j = (await r.json()) as { subtitles?: Array<{ url?: string; lang?: string; subtitleFileName?: string }> };
      if (Array.isArray(j.subtitles) && j.subtitles.length > 0) {
        rawSubs = j.subtitles;
        break;
      }
    }

    const prefIso = opts.preferredLang.toLowerCase().slice(0, 2);
    const ranked = rawSubs
      .filter((s) => typeof s.url === 'string' && s.url.startsWith('https://'))
      .map((s) => {
        const code = (s.lang || '').toLowerCase().trim();
        const meta = SUBTITLE_LANG_META[code];
        const iso = meta?.iso || code.slice(0, 2) || 'und';
        const prio = prefIso && iso === prefIso ? 0 : (meta?.priority ?? 50) + 10;
        return { rawUrl: s.url as string, iso, label: meta?.label || code.toUpperCase() || 'Subtitles', prio };
      })
      .sort((a, b) => a.prio - b.prio);

    const subtitles: ClientSubtitleItem[] = [];
    const seen = new Map<string, number>();
    for (const item of ranked) {
      if (subtitles.length >= 36) break;
      const count = seen.get(item.iso) || 0;
      if (count >= 2) continue;
      seen.set(item.iso, count + 1);
      subtitles.push({
        url: `/api/player/subtitles/vtt?url=${encodeURIComponent(item.rawUrl)}`,
        label: count === 0 ? item.label : `${item.label} (${count + 1})`,
        lang: item.iso
      });
    }

    return { subtitles, malId };
  } catch {
    return { subtitles: [], malId: null };
  }
}

async function resolveAniSkipClient(malId: number | null, ep: number): Promise<ClientSkipInterval[]> {
  if (!malId || malId <= 0) return [];
  try {
    const res = await clientFetchTimeout(
      `https://api.aniskip.com/v2/skip-times/${malId}/${ep}?types=op&types=ed&episodeLength=0`,
      {},
      3500
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      found?: boolean;
      results?: Array<{ skipType?: string; interval?: { startTime?: number; endTime?: number } }>;
    };
    if (!json.found || !Array.isArray(json.results)) return [];
    const out: ClientSkipInterval[] = [];
    for (const r of json.results) {
      if (
        (r.skipType === 'op' || r.skipType === 'ed') &&
        typeof r.interval?.startTime === 'number' &&
        typeof r.interval?.endTime === 'number'
      ) {
        out.push({ type: r.skipType, startTime: r.interval.startTime, endTime: r.interval.endTime });
      }
    }
    return out;
  } catch {
    return [];
  }
}

export async function resolveClientFallbackStream(opts: {
  anilistId: number;
  malId?: number | null;
  title: string;
  ep: number;
  format?: string | null;
  preferredLang: string;
  isAdult?: boolean;
  needHls: boolean;
  needDub: boolean;
  needSubs: boolean;
  needSkips: boolean;
}): Promise<ClientStreamFallbackResult> {
  const [vnSub, aaSub, vnDub, aaDub, commSubs] = await Promise.all([
    opts.needHls ? resolveVidnestClient(opts.anilistId, opts.ep, 'sub') : Promise.resolve({ sources: [], tracks: [], skipIntervals: [] }),
    opts.needHls ? resolveAllAnimeClient(opts.anilistId, opts.title, opts.ep, 'sub', Boolean(opts.isAdult)) : Promise.resolve([]),
    opts.needHls && opts.needDub
      ? resolveVidnestClient(opts.anilistId, opts.ep, 'dub')
      : Promise.resolve({ sources: [], tracks: [], skipIntervals: [] }),
    opts.needHls && opts.needDub
      ? resolveAllAnimeClient(opts.anilistId, opts.title, opts.ep, 'dub', Boolean(opts.isAdult))
      : Promise.resolve([]),
    opts.needSubs || (!opts.malId && opts.needSkips)
      ? resolveCommunitySubtitlesClient({
          anilistId: opts.anilistId,
          ep: opts.ep,
          format: opts.format,
          title: opts.title,
          preferredLang: opts.preferredLang
        })
      : Promise.resolve({ subtitles: [], malId: opts.malId ?? null })
  ]);

  const effectiveMalId = opts.malId || commSubs.malId || null;
  const aniSkip = opts.needSkips ? await resolveAniSkipClient(effectiveMalId, opts.ep) : [];

  const mergedSkips = [...aniSkip];
  for (const s of [...vnSub.skipIntervals, ...vnDub.skipIntervals]) {
    if (!mergedSkips.some((existing) => existing.type === s.type)) {
      mergedSkips.push(s);
    }
  }

  return {
    rawSources: [...vnSub.sources, ...aaSub],
    dubSources: [...vnDub.sources, ...aaDub],
    tracks: vnSub.tracks.length > 0 ? vnSub.tracks : vnDub.tracks,
    subtitles: commSubs.subtitles,
    skipIntervals: mergedSkips,
    malId: effectiveMalId
  };
}
