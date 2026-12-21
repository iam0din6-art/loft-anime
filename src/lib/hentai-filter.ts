export type AdultMode = 'hentai' | 'ecchi';

export interface AdultFilterableMedia {
  id: number;
  isAdult?: boolean | null;
  format?: string | null;
  genres?: string[] | null;
}

/**
 * Known AniList / AllAnime mislabeled entries that carry the "Hentai" tag on
 * one or more upstream sources despite being Ecchi TV broadcasts, BL shorts,
 * or non-hentai arthouse films.
 */
const NON_HENTAI_BLOCKLIST_IDS = new Set<number>([
  2755, // Cleopatra (1970 theatrical anime film)
  3038, // Senya Ichiya Monogatari (1969 theatrical anime film)
  3220, // Kanashimi no Belladonna (1973 arthouse film)
  98203, // Souryo to Majiwaru Shikiyoku no Yoru ni... (ComicFesta Ecchi)
  98790, // Skirt no Naka wa Kedamono Deshita. (ComicFesta Ecchi)
  99894, // Omiai Aite wa Oshiego, Tsuyoki na, Mondaiji. (ComicFesta TV_SHORT)
  100635, // 25-sai no Joshikousei (ComicFesta TV_SHORT)
  101160, // Amai Choubatsu (ComicFesta Ecchi)
  115821, // Ore no Yubi de Midarero. (ComicFesta Ecchi)
  116648, // Kyojinzoku no Hanayome (ComicFesta Ecchi)
  153567, // Harem Camp! (ComicFesta Ecchi)
  170913, // Modaete yo, Adam-kun (ComicFesta Ecchi)
  186789, // Hitozuma no Kuchibiru wa Kan Chu-Hi (Ecchi)
  204319, // Ookii Onnanoko wa Suki desu ka? (Ecchi)
  206166, // Ingoku Danchi (Ecchi)
  206774 // Mouse Cursor de Genjitsu wo Sousa... (Ecchi)
]);

export function resolveAdultMode(
  adultOnly: boolean,
  rawMode?: string | null,
  rawGenre?: string | null
): AdultMode {
  if (!adultOnly) return 'hentai';
  if (rawMode === 'ecchi') return 'ecchi';
  if (rawGenre && rawGenre.toLowerCase() === 'ecchi') return 'ecchi';
  return 'hentai';
}

export function isPureHentaiAnime(media: AdultFilterableMedia): boolean {
  if (!media || !media.isAdult) return false;
  if (NON_HENTAI_BLOCKLIST_IDS.has(media.id)) return false;
  const genres = media.genres ?? [];
  if (!genres.includes('Hentai')) return false;
  if (genres.includes('Ecchi')) return false;
  if (media.format === 'TV' || media.format === 'TV_SHORT') return false;
  return true;
}

export function isPureHentaiManga(media: AdultFilterableMedia): boolean {
  if (!media || !media.isAdult) return false;
  const genres = media.genres ?? [];
  if (!genres.includes('Hentai')) return false;
  if (genres.includes('Ecchi')) return false;
  return true;
}

export function isAdultEcchiMedia(media: AdultFilterableMedia): boolean {
  if (!media || !media.isAdult) return false;
  const genres = media.genres ?? [];
  if (genres.includes('Hentai')) return false;
  return genres.includes('Ecchi');
}

export function matchesAdultModeAnime(media: AdultFilterableMedia, mode: AdultMode): boolean {
  return mode === 'ecchi' ? isAdultEcchiMedia(media) : isPureHentaiAnime(media);
}

export function matchesAdultModeManga(media: AdultFilterableMedia, mode: AdultMode): boolean {
  return mode === 'ecchi' ? isAdultEcchiMedia(media) : isPureHentaiManga(media);
}

/**
 * Builds strict, mutually exclusive AniList GraphQL genre args for +18 browse:
 * - hentai mode: ALWAYS requires Hentai + excludes Ecchi (even when combined with Romance/Fantasy/etc.)
 * - ecchi mode: ALWAYS requires Ecchi + excludes Hentai
 */
export function buildAdultGenreArgs(opts: {
  adultMode: AdultMode;
  extraGenre?: string | null;
}): string[] {
  const cleanExtra = (opts.extraGenre || '').trim();
  const baseGenre = opts.adultMode === 'ecchi' ? 'Ecchi' : 'Hentai';
  const excludedGenre = opts.adultMode === 'ecchi' ? 'Hentai' : 'Ecchi';
  const genreIn = new Set<string>([baseGenre]);
  if (cleanExtra && cleanExtra !== baseGenre && cleanExtra !== excludedGenre) {
    genreIn.add(cleanExtra);
  }
  const args = [
    `genre_in: ${JSON.stringify(Array.from(genreIn))}`,
    `genre_not_in: ${JSON.stringify([excludedGenre])}`,
    'isAdult: true'
  ];
  return args;
}
