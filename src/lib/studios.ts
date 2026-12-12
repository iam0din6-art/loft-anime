export interface StudioItem {
  id: number;
  name: string;
}

export interface AdultTagItem {
  value: string;
  label: string;
  featured?: boolean;
}

export const POPULAR_STUDIOS: StudioItem[] = [
  { id: 569, name: 'MAPPA' },
  { id: 43, name: 'ufotable' },
  { id: 2, name: 'Kyoto Animation' },
  { id: 11, name: 'MADHOUSE' },
  { id: 4, name: 'Bones' },
  { id: 858, name: 'Wit Studio' },
  { id: 561, name: 'A-1 Pictures' },
  { id: 21, name: 'Studio Ghibli' },
  { id: 6222, name: 'CloverWorks' },
  { id: 803, name: 'TRIGGER' },
  { id: 10, name: 'Production I.G' },
  { id: 44, name: 'Shaft' },
  { id: 287, name: 'david production' },
  { id: 14, name: 'Sunrise' },
  { id: 6145, name: 'Science SARU' },
  { id: 18, name: 'Toei Animation' }
];

export const ADULT_STUDIOS: StudioItem[] = [
  { id: 365, name: 'PoRO' },
  { id: 45, name: 'Pink Pineapple' },
  { id: 405, name: 'T-REX' },
  { id: 6128, name: 'Bunny Walker' },
  { id: 274, name: 'Suzuki Mirano' },
  { id: 6093, name: 'Queen Bee' },
  { id: 424, name: 'Mary Jane' },
  { id: 6099, name: 'CHIPPAI' }
];

// Exact AniList MediaTagCollection names verified against live AniList GraphQL
export const ADULT_TAGS: AdultTagItem[] = [
  { value: 'Netorare', label: 'Netorare (NTR)', featured: true },
  { value: 'MILF', label: 'MILF', featured: true },
  { value: 'Large Breasts', label: 'Large Breasts', featured: true },
  { value: 'Nakadashi', label: 'Nakadashi', featured: true },
  { value: 'Ahegao', label: 'Ahegao', featured: true },
  { value: 'Incest', label: 'Incest', featured: true },
  { value: 'Female Harem', label: 'Harem', featured: true },
  { value: 'Maids', label: 'Maids', featured: true },
  { value: 'Gyaru', label: 'Gyaru', featured: true },
  { value: 'Elf', label: 'Elf', featured: true },
  { value: 'Succubus', label: 'Succubus', featured: true },
  { value: 'Yuri', label: 'Yuri', featured: true },
  { value: 'Futanari', label: 'Futanari', featured: true },
  { value: 'Tentacles', label: 'Tentacles', featured: true },
  { value: 'Bondage', label: 'Bondage', featured: true },
  { value: 'Femdom', label: 'Femdom' },
  { value: 'Boobjob', label: 'Paizuri' },
  { value: 'Group Sex', label: 'Group Sex' },
  { value: 'Threesome', label: 'Threesome' },
  { value: 'Defloration', label: 'Defloration' },
  { value: 'Virginity', label: 'Virginity' },
  { value: 'Oyakodon', label: 'Oyakodon' },
  { value: 'Shimaidon', label: 'Shimaidon' },
  { value: 'Netori', label: 'Netori' },
  { value: 'Netorase', label: 'Netorase' },
  { value: 'Demons', label: 'Demons' },
  { value: 'Anal Sex', label: 'Anal Sex' },
  { value: 'Deepthroat', label: 'Deepthroat' },
  { value: 'Lactation', label: 'Lactation' },
  { value: 'Public Sex', label: 'Public Sex' },
  { value: 'Exhibitionism', label: 'Exhibitionism' },
  { value: 'Rape', label: 'Hardcore / Non-Con' }
];

const ADULT_TAG_LOOKUP = new Map(ADULT_TAGS.map((t) => [t.value.toLowerCase(), t.value]));

export function sanitizeAdultTag(raw?: string | null): string | null {
  if (!raw) return null;
  const hit = ADULT_TAG_LOOKUP.get(raw.trim().toLowerCase());
  return hit ?? null;
}
