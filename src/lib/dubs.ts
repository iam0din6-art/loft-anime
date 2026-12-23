// Curated AniList IDs confirmed to carry Brazilian Portuguese (PT-BR) official dubs & streams
export const DUB_LANGUAGE_OPTIONS = [
  { code: 'pt', label: 'PT-BR' },
  { code: 'en', label: 'EN' },
  { code: 'es', label: 'ES' },
  { code: 'fr', label: 'FR' },
  { code: 'de', label: 'DE' },
  { code: 'it', label: 'IT' },
  { code: 'ko', label: 'KO' }
] as const;

export function normalizeDubLanguage(value: string): string {
  const code = value.trim().toLowerCase().replace('_', '-');
  const normalized = code === 'pt-br' ? 'pt' : code.split('-')[0];
  return DUB_LANGUAGE_OPTIONS.some((option) => option.code === normalized) ? normalized : '';
}

export function normalizeAudioLanguage(value: string): string {
  const raw = value.trim().toLowerCase().replace('_', '-');
  if (!raw) return '';
  const code = raw.split('-')[0];
  const aliases: Record<string, string> = {
    ara: 'ar',
    arabic: 'ar',
    ben: 'bn',
    bengali: 'bn',
    bangla: 'bn',
    brasil: 'pt',
    brazil: 'pt',
    brazilian: 'pt',
    chi: 'zh',
    chinese: 'zh',
    deu: 'de',
    deutsch: 'de',
    eng: 'en',
    english: 'en',
    espanol: 'es',
    español: 'es',
    fas: 'fa',
    fin: 'fi',
    fra: 'fr',
    francais: 'fr',
    français: 'fr',
    fre: 'fr',
    french: 'fr',
    ger: 'de',
    german: 'de',
    hin: 'hi',
    hindi: 'hi',
    hun: 'hu',
    ita: 'it',
    italian: 'it',
    italiano: 'it',
    japanese: 'ja',
    jpn: 'ja',
    kor: 'ko',
    korean: 'ko',
    latino: 'es',
    mandarin: 'zh',
    pob: 'pt',
    pol: 'pl',
    por: 'pt',
    portugues: 'pt',
    português: 'pt',
    portuguese: 'pt',
    ron: 'ro',
    rus: 'ru',
    russian: 'ru',
    spa: 'es',
    spanish: 'es',
    ukr: 'uk',
    vie: 'vi',
    zho: 'zh',
    zht: 'zh'
  };
  const alias = aliases[code];
  if (typeof alias === 'string') return alias;
  if (/portugu|brasil|brazil|\bpt[-_]?br\b|\bpob\b/.test(raw)) return 'pt';
  if (/english/.test(raw)) return 'en';
  if (/espa[nñ]ol|spanish|latino/.test(raw)) return 'es';
  if (/italiano|italian/.test(raw)) return 'it';
  if (/fran[cç]ais|french/.test(raw)) return 'fr';
  if (/deutsch|german/.test(raw)) return 'de';
  if (/japanese|nihongo|日本語/.test(raw)) return 'ja';
  if (/korean|한국어/.test(raw)) return 'ko';
  if (/chinese|mandarin|中文/.test(raw)) return 'zh';
  if (/hindi|हिन्दी/.test(raw)) return 'hi';
  if (/bengali|bangla|বাংলা/.test(raw)) return 'bn';
  if (/arabic|العربية/.test(raw)) return 'ar';
  if (/russian|русский/.test(raw)) return 'ru';
  return /^[a-z]{2,3}$/.test(code) ? code : '';
}

export function sourceHasAudioLanguage(
  source: { audioLang?: string; audioLangs?: string[] },
  language: string
): boolean {
  const target = normalizeAudioLanguage(language);
  if (!target) return false;
  return getAudioLanguageCodes(source).includes(target);
}

export function getAudioLanguageCodes(source: {
  audioLang?: string;
  audioLangs?: string[];
}): string[] {
  return Array.from(
    new Set(
      [source.audioLang, ...(source.audioLangs || [])]
        .map((code) => (typeof code === 'string' ? normalizeAudioLanguage(code) : ''))
        .filter(Boolean)
    )
  );
}

export function resolveDubLanguage(preference: string | null | undefined, locale: string): string {
  return normalizeDubLanguage(preference || '') || normalizeDubLanguage(locale) || 'en';
}

export const PT_BR_DUB_IDS: number[] = [
  172463, // JUJUTSU KAISEN Season 3: The Culling Game Part 1 (2026)
  182255, // Frieren: Beyond Journey's End Season 2 (2026)
  166613, // Hell's Paradise Season 2 (2026)
  178789, // Mushoku Tensei: Jobless Reincarnation Season 3 (2026)
  189046, // Re:ZERO -Starting Life in Another World- Season 4 (2026)
  182205, // That Time I Got Reincarnated as a Slime Season 4 (2026)
  167152, // Sentenced to Be a Hero (2026)
  195539, // Cyberpunk: Edgerunners 2 (2026)
  154587, // Frieren: Beyond Journey's End
  151807, // Solo Leveling
  176496, // Solo Leveling: Arise from the Shadow
  171018, // DAN DA DAN
  113415, // Jujutsu Kaisen
  145064, // Jujutsu Kaisen Season 2
  101922, // Demon Slayer: Kimetsu no Yaiba
  127230, // Chainsaw Man
  16498, // Attack on Titan
  21, // One Piece
  20, // Naruto
  1735, // Naruto Shippuden
  11061, // Hunter x Hunter (2011)
  5114, // Fullmetal Alchemist: Brotherhood
  1535, // Death Note
  140960, // SPY x FAMILY
  158927, // SPY x FAMILY Season 2
  153288, // Kaiju No. 8
  151801, // Mashle: Magic and Muscles
  101348, // Vinland Saga
  128546, // Vinland Saga Season 2 / Multi-dub highlight
  269, // Bleach
  116674, // Bleach: Thousand-Year Blood War
  813, // Dragon Ball Z
  21175, // Dragon Ball Super
  21087, // One-Punch Man
  21507, // Mob Psycho 100
  21459, // My Hero Academia
  20605, // Tokyo Ghoul
  11757, // Sword Art Online
  21355, // Re:ZERO -Starting Life in Another World-
  20832, // Overlord
  101280, // That Time I Got Reincarnated as a Slime
  108465, // Mushoku Tensei: Jobless Reincarnation
  120377, // Cyberpunk: Edgerunners
  153518, // Shangri-La Frontier
  137822, // BLUE LOCK
  20464, // Haikyu!!
  97940, // Black Clover
  105333, // Dr. STONE
  101921, // Kaguya-sama: Love is War
  124080, // Horimiya
  161645 // The Apothecary Diaries
];

export type DubLanguageCode = 'pt' | 'en' | 'es' | 'fr' | 'de' | 'it' | 'ko';

export type AniListVoiceLanguage =
  | 'PORTUGUESE'
  | 'ENGLISH'
  | 'SPANISH'
  | 'FRENCH'
  | 'GERMAN'
  | 'ITALIAN'
  | 'KOREAN';

export interface DubLanguageOption {
  code: DubLanguageCode;
  badge: string;
  label: string;
  aniListLang: AniListVoiceLanguage;
}

export const DUB_LANGUAGES: DubLanguageOption[] = [
  { code: 'pt', badge: 'PT-BR', label: 'Português (BR)', aniListLang: 'PORTUGUESE' },
  { code: 'en', badge: 'EN', label: 'English', aniListLang: 'ENGLISH' },
  { code: 'es', badge: 'ES', label: 'Español', aniListLang: 'SPANISH' },
  { code: 'fr', badge: 'FR', label: 'Français', aniListLang: 'FRENCH' },
  { code: 'de', badge: 'DE', label: 'Deutsch', aniListLang: 'GERMAN' },
  { code: 'it', badge: 'IT', label: 'Italiano', aniListLang: 'ITALIAN' },
  { code: 'ko', badge: 'KO', label: '한국어', aniListLang: 'KOREAN' }
];

export const DUB_LANGUAGE_MAP = new Map<DubLanguageCode, DubLanguageOption>(
  DUB_LANGUAGES.map((lang) => [lang.code, lang])
);

export function getDubLanguage(code?: string | null): DubLanguageOption | null {
  if (!code) return null;
  const clean = code.trim().toLowerCase();
  if (clean === 'pt-br' || clean === 'pt_br' || clean === 'pt-dub') {
    return DUB_LANGUAGE_MAP.get('pt') ?? null;
  }
  return DUB_LANGUAGE_MAP.get(clean as DubLanguageCode) ?? null;
}

export function normalizeDubFilter(
  audio?: string | null,
  dubLang?: string | null
): { audio: 'sub' | 'dub' | null; dubLang: DubLanguageCode | null } {
  const cleanAudio = (audio || '').trim().toLowerCase();
  if (cleanAudio === 'pt-dub') {
    return { audio: 'dub', dubLang: 'pt' };
  }
  const lang = getDubLanguage(dubLang);
  if (lang && cleanAudio !== 'sub') {
    return { audio: 'dub', dubLang: lang.code };
  }
  if (cleanAudio === 'dub' || cleanAudio === 'sub') {
    return { audio: cleanAudio, dubLang: null };
  }
  return { audio: null, dubLang: null };
}

export const PT_BR_DUB_ID_SET = new Set<number>(PT_BR_DUB_IDS);

export function hasConfirmedPtBrDub(animeId: number): boolean {
  return PT_BR_DUB_ID_SET.has(animeId);
}
