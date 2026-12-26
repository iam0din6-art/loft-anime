export type AgeRatingCode = 'L' | '10' | '12' | '14' | '16' | '18';

export type ContentWarningKey =
  | 'explicitSex'
  | 'sexualViolence'
  | 'nudity'
  | 'ecchi'
  | 'gore'
  | 'violence'
  | 'horror'
  | 'psychological'
  | 'selfHarm'
  | 'drugs'
  | 'crime'
  | 'darkThemes'
  | 'language';

export interface MediaTagLike {
  name?: string | null;
  rank?: number | null;
  isMediaSpoiler?: boolean | null;
  isAdult?: boolean | null;
}

export interface ContentRatingInput {
  isAdult?: boolean | null;
  genres?: readonly string[] | null;
  tags?: readonly MediaTagLike[] | null;
}

export interface ContentRatingResult {
  rating: AgeRatingCode;
  rank: number;
  warnings: ContentWarningKey[];
  hasDetailedTags: boolean;
}

export interface RatingVisual {
  label: string;
  badgeClass: string;
  accentBorderClass: string;
  surfaceClass: string;
}

export const RATING_VISUALS: Record<AgeRatingCode, RatingVisual> = {
  L: {
    label: 'L',
    badgeClass: 'bg-[#00a859] text-white border border-emerald-200/55',
    accentBorderClass: 'border-[#00a859]/45',
    surfaceClass: 'bg-[#00a859]/10'
  },
  '10': {
    label: '10',
    badgeClass: 'bg-[#009ee3] text-white border border-sky-200/55',
    accentBorderClass: 'border-[#009ee3]/45',
    surfaceClass: 'bg-[#009ee3]/10'
  },
  '12': {
    label: '12',
    badgeClass: 'bg-[#ffcc00] text-zinc-950 border border-yellow-100/80',
    accentBorderClass: 'border-[#ffcc00]/50',
    surfaceClass: 'bg-[#ffcc00]/10'
  },
  '14': {
    label: '14',
    badgeClass: 'bg-[#f26522] text-white border border-orange-200/55',
    accentBorderClass: 'border-[#f26522]/45',
    surfaceClass: 'bg-[#f26522]/10'
  },
  '16': {
    label: '16',
    badgeClass: 'bg-[#e31c23] text-white border border-red-200/55',
    accentBorderClass: 'border-[#e31c23]/45',
    surfaceClass: 'bg-[#e31c23]/10'
  },
  '18': {
    label: '18',
    badgeClass: 'bg-zinc-950 text-white border-2 border-[#e31c23]',
    accentBorderClass: 'border-[#e31c23]/60',
    surfaceClass: 'bg-[#e31c23]/12'
  }
};

const RATING_ORDER: Record<AgeRatingCode, number> = {
  L: 0,
  '10': 1,
  '12': 2,
  '14': 3,
  '16': 4,
  '18': 5
};

const WARNING_ORDER: ContentWarningKey[] = [
  'explicitSex',
  'sexualViolence',
  'selfHarm',
  'gore',
  'nudity',
  'ecchi',
  'horror',
  'psychological',
  'drugs',
  'crime',
  'darkThemes',
  'violence',
  'language'
];

// Safety-critical tags remain visible as advisories even if flagged as media spoilers
const SAFETY_CRITICAL_TAGS = new Set([
  'gore',
  'torture',
  'body horror',
  'dismemberment',
  'amputation',
  'guro',
  'cannibalism',
  'suicide',
  'self-harm',
  'self harm',
  'rape',
  'sexual assault',
  'non-consensual',
  'snuff',
  'child abuse',
  'human trafficking',
  'explicit sex'
]);

const TAG_RULES: Array<{
  warning: ContentWarningKey;
  minRating: AgeRatingCode;
  minRank: number;
  patterns: RegExp[];
}> = [
  {
    warning: 'explicitSex',
    minRating: '18',
    minRank: 65,
    patterns: [
      /\bhentai\b/,
      /\bexplicit sex\b/,
      /\beroge\b/,
      /\bfutanari\b/,
      /\bincest\b/,
      /\bnetorare\b/,
      /\bntr\b/,
      /\bbestia(lity)?\b/,
      /\bgangbang\b/,
      /\bahegao\b/,
      /\bcreampie\b/,
      /\bgroup sex\b/,
      /\bprostitution\b/,
      /\bporn\b/
    ]
  },
  {
    warning: 'sexualViolence',
    minRating: '16',
    minRank: 55,
    patterns: [/\brape\b/, /\bsexual assault\b/, /\bnon-consensual\b/]
  },
  {
    warning: 'selfHarm',
    minRating: '16',
    minRank: 45,
    patterns: [/\bsuicide\b/, /\bself[- ]harm\b/]
  },
  {
    warning: 'gore',
    minRating: '16',
    minRank: 50,
    patterns: [
      /\bgore\b/,
      /\bbody horror\b/,
      /\btorture\b/,
      /\bdismemberment\b/,
      /\bamputation\b/,
      /\bcannibalism\b/,
      /\bbloody\b/,
      /\bguro\b/,
      /\bsnuff\b/,
      /\bsevere violence\b/,
      /\bexecution\b/,
      /\bslasher\b/
    ]
  },
  {
    warning: 'nudity',
    minRating: '16',
    minRank: 45,
    patterns: [/\bnudity\b/, /\bfull frontal\b/, /\btopless\b/, /\bexhibitionism\b/]
  },
  {
    warning: 'ecchi',
    minRating: '14',
    minRank: 45,
    patterns: [
      /\becchi\b/,
      /\bfanservice\b/,
      /\bbondage\b/,
      /\bbdsm\b/,
      /\blarge breasts\b/,
      /\bboob\b/,
      /\bpanty\b/,
      /\bsexual\b/,
      /\bharem\b/
    ]
  },
  {
    warning: 'drugs',
    minRating: '14',
    minRank: 50,
    patterns: [
      /\bdrugs?\b/,
      /\bsubstance abuse\b/,
      /\balcohol\b/,
      /\bsmoking\b/,
      /\bcigarette\b/,
      /\baddiction\b/,
      /\boverdose\b/
    ]
  },
  {
    warning: 'crime',
    minRating: '14',
    minRank: 50,
    patterns: [
      /\bcrime\b/,
      /\bmafia\b/,
      /\byakuza\b/,
      /\bgangs?\b/,
      /\bterrorism\b/,
      /\bassassin(s|ation)?\b/,
      /\bhuman trafficking\b/,
      /\bserial killer\b/,
      /\bgambling\b/,
      /\bdelinquents\b/
    ]
  },
  {
    warning: 'horror',
    minRating: '14',
    minRank: 50,
    patterns: [
      /^horror$/,
      /\b(cosmic|psychological|eco|eldritch|folk|survival)[\s-]*horror\b/,
      /\bslasher\b/
    ]
  },
  {
    warning: 'psychological',
    minRating: '14',
    minRank: 50,
    patterns: [
      /\bpsychological\b/,
      /\bdementia\b/,
      /\btrauma\b/,
      /\bdepression\b/,
      /\bgaslighting\b/,
      /\bbullying\b/,
      /\babuse\b/,
      /\bmental illness\b/,
      /\bexistential\b/
    ]
  },
  {
    warning: 'darkThemes',
    minRating: '14',
    minRank: 55,
    patterns: [
      /\bwar\b/,
      /\bgenocide\b/,
      /\bslavery\b/,
      /\brevenge\b/,
      /\btragedy\b/,
      /\bchild abuse\b/,
      /\bdomestic violence\b/,
      /\bdystopian\b/,
      /\bpost-apocalyptic\b/,
      /\bdeath game\b/,
      /\bbattle royale\b/,
      /\banti-hero\b/
    ]
  },
  {
    warning: 'violence',
    minRating: '12',
    minRank: 50,
    patterns: [
      /\bviolence\b/,
      /\bfighting\b/,
      /\bmartial arts\b/,
      /\bswordplay\b/,
      /\bguns?\b/,
      /\bmilitary\b/,
      /\bmecha\b/,
      /\bblood\b/,
      /\bcombat\b/
    ]
  },
  {
    warning: 'language',
    minRating: '14',
    minRank: 50,
    patterns: [/\bprofanity\b/, /\bvulgar\b/, /\bstrong language\b/]
  }
];

export function classifyContent(input: ContentRatingInput): ContentRatingResult {
  const genres = new Set((input.genres ?? []).map((g) => g.trim().toLowerCase()));
  const tags = (input.tags ?? []).filter((t): t is MediaTagLike => Boolean(t?.name));
  const warnings = new Set<ContentWarningKey>();

  const isLightComedy =
    genres.has('comedy') &&
    (genres.has('slice of life') || genres.has('romance')) &&
    !genres.has('drama') &&
    !genres.has('thriller') &&
    !genres.has('horror') &&
    !genres.has('mystery');

  const isKidsTagged = tags.some((t) => {
    const n = (t.name || '').trim().toLowerCase();
    return (n === 'kids' || n === 'kodomo') && (t.rank ?? 0) >= 60;
  });

  let rating: AgeRatingCode = 'L';
  const bump = (next: AgeRatingCode) => {
    if (RATING_ORDER[next] > RATING_ORDER[rating]) rating = next;
  };

  if (input.isAdult || genres.has('hentai')) {
    bump('18');
    warnings.add('explicitSex');
    warnings.add('nudity');
  }

  if (genres.has('ecchi')) {
    bump('14');
    warnings.add('ecchi');
  }
  if (genres.has('horror')) {
    bump('14');
    warnings.add('horror');
  }
  if (genres.has('psychological')) {
    if (isLightComedy) {
      bump('12');
    } else {
      bump('14');
      warnings.add('psychological');
    }
  }
  if (genres.has('thriller')) {
    bump('14');
    warnings.add('psychological');
  }
  if (genres.has('horror') && (genres.has('psychological') || genres.has('thriller'))) {
    bump('16');
  }
  if (genres.has('ecchi') && (genres.has('action') || genres.has('horror') || genres.has('supernatural'))) {
    bump('16');
  }

  if (genres.has('action') || genres.has('mecha')) {
    bump('12');
    warnings.add('violence');
  } else if (genres.has('supernatural') || genres.has('mystery') || genres.has('drama') || genres.has('sci-fi')) {
    bump('12');
  } else if (genres.has('adventure') || genres.has('fantasy') || genres.has('sports') || genres.has('romance')) {
    bump('10');
  }

  for (const tag of tags) {
    const rawName = (tag.name || '').trim().toLowerCase();
    if (!rawName) continue;
    const rank = typeof tag.rank === 'number' ? tag.rank : 50;
    const isCritical = SAFETY_CRITICAL_TAGS.has(rawName);
    if (tag.isMediaSpoiler && !isCritical) continue;

    for (const rule of TAG_RULES) {
      const effectiveMinRank =
        input.isAdult && rule.warning === 'explicitSex' ? 20 : rule.minRank;
      if (rank < effectiveMinRank) continue;
      if (!rule.patterns.some((re) => re.test(rawName))) continue;

      if (rule.warning === 'explicitSex') {
        if (!input.isAdult && rawName === 'prostitution') {
          warnings.add('explicitSex');
          bump('16');
        } else if (!input.isAdult && rawName === 'incest' && rank < 75) {
          warnings.add('darkThemes');
          bump('16');
        } else {
          warnings.add('explicitSex');
          bump('18');
        }
        continue;
      }

      if (rule.warning === 'sexualViolence') {
        warnings.add('sexualViolence');
        bump(rank >= 70 || input.isAdult ? '18' : '16');
        continue;
      }

      if (rule.warning === 'nudity') {
        warnings.add('nudity');
        bump(rank < 60 && !input.isAdult ? '14' : '16');
        continue;
      }

      if (rule.warning === 'ecchi') {
        const isMildOnly = /harem|large breasts|boob|panty/.test(rawName);
        if (isMildOnly && !genres.has('ecchi')) {
          bump('12');
        } else if (/bondage|bdsm/.test(rawName)) {
          warnings.add('ecchi');
          bump('16');
        } else {
          warnings.add('ecchi');
          bump('14');
        }
        continue;
      }

      if (rule.warning === 'drugs') {
        const isMildSubstance = /alcohol|smoking|cigarette/.test(rawName);
        if (isMildSubstance) {
          if (rank >= 55) {
            warnings.add('drugs');
            bump('12');
          }
        } else {
          warnings.add('drugs');
          bump(rank >= 75 ? '16' : '14');
        }
        continue;
      }

      if (rule.warning === 'crime') {
        if (/human trafficking|terrorism|serial killer/.test(rawName)) {
          warnings.add('crime');
          bump('16');
        } else if (isLightComedy && rank < 85) {
          warnings.add('crime');
          bump('12');
        } else {
          warnings.add('crime');
          bump('14');
        }
        continue;
      }

      if (rule.warning === 'darkThemes') {
        if (/child abuse|domestic violence/.test(rawName) && rank >= 60) {
          warnings.add('darkThemes');
          bump('16');
        } else if (
          (/^(war|revenge|tragedy|dystopian|post-apocalyptic|anti-hero)$/.test(rawName) &&
            rank < 65) ||
          (isLightComedy && rawName === 'war' && rank < 90)
        ) {
          bump('12');
        } else {
          warnings.add('darkThemes');
          bump('14');
        }
        continue;
      }

      if (rule.warning === 'psychological') {
        if (rawName === 'bullying' && rank < 70) {
          bump('12');
        } else {
          warnings.add('psychological');
          bump('14');
        }
        continue;
      }

      warnings.add(rule.warning);
      bump(rule.minRating);
    }
  }

  // Only extreme snuff / guro / severe torture pushes non-adult titles to 18+
  const hasExtremeGore = tags.some((t) => {
    const n = (t.name || '').trim().toLowerCase();
    const r = t.rank ?? 0;
    return ((n === 'snuff' || n === 'guro') && r >= 70) || (n === 'torture' && r >= 85);
  });
  if (hasExtremeGore && warnings.has('gore')) {
    bump('18');
  }

  // Protect kids/kodomo titles from false-positive mature tags (e.g. Pokemon tagged Slavery)
  const hasSevereContent =
    input.isAdult ||
    genres.has('hentai') ||
    genres.has('ecchi') ||
    genres.has('horror') ||
    warnings.has('explicitSex') ||
    warnings.has('sexualViolence') ||
    warnings.has('nudity') ||
    warnings.has('gore') ||
    warnings.has('selfHarm');
  if (isKidsTagged && !hasSevereContent) {
    rating = genres.has('action') ? '10' : 'L';
    warnings.delete('darkThemes');
    warnings.delete('crime');
    warnings.delete('drugs');
    warnings.delete('psychological');
    warnings.delete('language');
    if (rating === 'L') warnings.delete('violence');
  }

  // Avoid showing redundant "Ecchi" when "Explicit sexual content" is already flagged
  if (warnings.has('explicitSex')) {
    warnings.delete('ecchi');
  }

  const orderedWarnings = WARNING_ORDER.filter((w) => warnings.has(w));
  return {
    rating,
    rank: RATING_ORDER[rating],
    warnings: orderedWarnings,
    hasDetailedTags: tags.length > 0
  };
}

interface RatingCopy {
  heading: string;
  mayContain: string;
  noWarnings: string;
  disclaimer: string;
  genreOnlyNote: string;
  ageDesc: Record<AgeRatingCode, string>;
  ageShort: Record<AgeRatingCode, string>;
  warnings: Record<ContentWarningKey, string>;
}

const COPY_BY_LOCALE: Record<string, RatingCopy> = {
  pt: {
    heading: 'Classificação indicativa',
    mayContain: 'Pode conter:',
    noWarnings: 'Sem alertas relevantes de conteúdo detectados.',
    disclaimer: 'Classificação estimada automaticamente com base nos gêneros e tags do catálogo.',
    genreOnlyNote: 'Estimada apenas por gênero (tags detalhadas indisponíveis para este título).',
    ageShort: { L: 'Livre', '10': '10+', '12': '12+', '14': '14+', '16': '16+', '18': '18+' },
    ageDesc: {
      L: 'Livre para todos os públicos',
      '10': 'Não recomendado para menores de 10 anos',
      '12': 'Não recomendado para menores de 12 anos',
      '14': 'Não recomendado para menores de 14 anos',
      '16': 'Não recomendado para menores de 16 anos',
      '18': 'Conteúdo adulto — exclusivo para maiores de 18 anos'
    },
    warnings: {
      explicitSex: 'Conteúdo sexual explícito',
      sexualViolence: 'Violência sexual',
      nudity: 'Nudez',
      ecchi: 'Apelo sexual / Ecchi',
      gore: 'Violência extrema / Gore',
      violence: 'Violência',
      horror: 'Terror / Medo',
      psychological: 'Temas psicológicos',
      selfHarm: 'Automutilação / Suicídio',
      drugs: 'Drogas ou álcool',
      crime: 'Crime / Ações ilícitas',
      darkThemes: 'Temas pesados',
      language: 'Linguagem imprópria'
    }
  },
  en: {
    heading: 'Age rating & content advisory',
    mayContain: 'May contain:',
    noWarnings: 'No significant content warnings detected.',
    disclaimer: 'Estimated automatically from catalog genres and community tags.',
    genreOnlyNote: 'Estimated from genres only (detailed tags unavailable for this title).',
    ageShort: { L: 'All Ages', '10': '10+', '12': '12+', '14': '14+', '16': '16+', '18': '18+' },
    ageDesc: {
      L: 'Suitable for all ages',
      '10': 'Recommended for ages 10 and up',
      '12': 'Recommended for ages 12 and up',
      '14': 'Recommended for ages 14 and up',
      '16': 'Recommended for ages 16 and up',
      '18': 'Adults only — 18+'
    },
    warnings: {
      explicitSex: 'Explicit sexual content',
      sexualViolence: 'Sexual violence',
      nudity: 'Nudity',
      ecchi: 'Sexual themes / Ecchi',
      gore: 'Extreme violence / Gore',
      violence: 'Violence',
      horror: 'Horror / Fear',
      psychological: 'Psychological themes',
      selfHarm: 'Self-harm / Suicide',
      drugs: 'Drugs or alcohol',
      crime: 'Crime / Illicit themes',
      darkThemes: 'Heavy / Dark themes',
      language: 'Strong language'
    }
  },
  es: {
    heading: 'Clasificación por edades',
    mayContain: 'Puede contener:',
    noWarnings: 'Sin alertas de contenido relevantes.',
    disclaimer: 'Clasificación estimada automáticamente según géneros y etiquetas.',
    genreOnlyNote: 'Estimada solo por género (etiquetas detalladas no disponibles).',
    ageShort: { L: 'Todo público', '10': '10+', '12': '12+', '14': '14+', '16': '16+', '18': '18+' },
    ageDesc: {
      L: 'Apto para todo público',
      '10': 'No recomendado para menores de 10 años',
      '12': 'No recomendado para menores de 12 años',
      '14': 'No recomendado para menores de 14 años',
      '16': 'No recomendado para menores de 16 años',
      '18': 'Contenido adulto — solo mayores de 18 años'
    },
    warnings: {
      explicitSex: 'Contenido sexual explícito',
      sexualViolence: 'Violencia sexual',
      nudity: 'Desnudez',
      ecchi: 'Temas sexuales / Ecchi',
      gore: 'Violencia extrema / Gore',
      violence: 'Violencia',
      horror: 'Terror / Miedo',
      psychological: 'Temas psicológicos',
      selfHarm: 'Autolesiones / Suicidio',
      drugs: 'Drogas o alcohol',
      crime: 'Crimen / Delitos',
      darkThemes: 'Temas oscuros',
      language: 'Lenguaje fuerte'
    }
  },
  fr: {
    heading: 'Classification et avertissements',
    mayContain: 'Peut contenir :',
    noWarnings: 'Aucun avertissement de contenu majeur détecté.',
    disclaimer: 'Estimation automatique d’après les genres et tags du catalogue.',
    genreOnlyNote: 'Estimée uniquement à partir des genres (tags détaillés indisponibles).',
    ageShort: { L: 'Tout public', '10': '10+', '12': '12+', '14': '14+', '16': '16+', '18': '18+' },
    ageDesc: {
      L: 'Tout public',
      '10': 'Déconseillé aux moins de 10 ans',
      '12': 'Déconseillé aux moins de 12 ans',
      '14': 'Déconseillé aux moins de 14 ans',
      '16': 'Déconseillé aux moins de 16 ans',
      '18': 'Contenu adulte — réservé aux 18 ans et plus'
    },
    warnings: {
      explicitSex: 'Contenu sexuel explicite',
      sexualViolence: 'Violence sexuelle',
      nudity: 'Nudité',
      ecchi: 'Suggestif / Ecchi',
      gore: 'Violence extrême / Gore',
      violence: 'Violence',
      horror: 'Horreur / Peur',
      psychological: 'Thèmes psychologiques',
      selfHarm: 'Automutilation / Suicide',
      drugs: 'Drogues ou alcool',
      crime: 'Crime / Délits',
      darkThemes: 'Thèmes sombres',
      language: 'Langage grossier'
    }
  },
  de: {
    heading: 'Altersfreigabe & Hinweise',
    mayContain: 'Kann enthalten:',
    noWarnings: 'Keine wesentlichen Inhaltswarnungen erkannt.',
    disclaimer: 'Automatisch anhand von Genres und Tags geschätzt.',
    genreOnlyNote: 'Nur anhand der Genres geschätzt (keine detaillierten Tags verfügbar).',
    ageShort: { L: 'Alle', '10': '10+', '12': '12+', '14': '14+', '16': '16+', '18': '18+' },
    ageDesc: {
      L: 'Für alle Altersgruppen geeignet',
      '10': 'Empfohlen ab 10 Jahren',
      '12': 'Empfohlen ab 12 Jahren',
      '14': 'Empfohlen ab 14 Jahren',
      '16': 'Empfohlen ab 16 Jahren',
      '18': 'Nur für Erwachsene ab 18 Jahren'
    },
    warnings: {
      explicitSex: 'Explizite sexuelle Inhalte',
      sexualViolence: 'Sexuelle Gewalt',
      nudity: 'Nacktheit',
      ecchi: 'Sexuelle Anspielungen / Ecchi',
      gore: 'Extreme Gewalt / Gore',
      violence: 'Gewalt',
      horror: 'Horror / Angst',
      psychological: 'Psychologische Themen',
      selfHarm: 'Selbstverletzung / Suizid',
      drugs: 'Drogen oder Alkohol',
      crime: 'Kriminalität',
      darkThemes: 'Düstere Themen',
      language: 'Derbe Sprache'
    }
  },
  it: {
    heading: 'Classificazione e avvisi',
    mayContain: 'Può contenere:',
    noWarnings: 'Nessun avviso di contenuto rilevante.',
    disclaimer: 'Stima automatica basata su generi e tag del catalogo.',
    genreOnlyNote: 'Stimata solo dai generi (tag dettagliati non disponibili).',
    ageShort: { L: 'Tutti', '10': '10+', '12': '12+', '14': '14+', '16': '16+', '18': '18+' },
    ageDesc: {
      L: 'Adatto a tutte le età',
      '10': 'Consigliato dai 10 anni in su',
      '12': 'Consigliato dai 12 anni in su',
      '14': 'Consigliato dai 14 anni in su',
      '16': 'Consigliato dai 16 anni in su',
      '18': 'Contenuti per adulti — vietato ai minori di 18 anni'
    },
    warnings: {
      explicitSex: 'Contenuto sessuale esplicito',
      sexualViolence: 'Violenza sessuale',
      nudity: 'Nudità',
      ecchi: 'Temi sessuali / Ecchi',
      gore: 'Violenza estrema / Gore',
      violence: 'Violenza',
      horror: 'Horror / Paura',
      psychological: 'Temi psicologici',
      selfHarm: 'Autolesionismo / Suicidio',
      drugs: 'Droghe o alcol',
      crime: 'Criminalità',
      darkThemes: 'Temi cupi',
      language: 'Linguaggio volgare'
    }
  },
  ja: {
    heading: '年齢区分・コンテンツ注意',
    mayContain: '含まれる可能性のある表現：',
    noWarnings: '強い表現の警告は検出されていません。',
    disclaimer: 'ジャンルとタグに基づく自動推定の区分です。',
    genreOnlyNote: 'ジャンルのみに基づく推定（詳細タグ未登録）。',
    ageShort: { L: '全年齢', '10': '10+', '12': '12+', '14': '14+', '16': '16+', '18': '18+' },
    ageDesc: {
      L: '全年齢対象',
      '10': '10歳以上推奨',
      '12': '12歳以上推奨',
      '14': '14歳以上推奨',
      '16': '16歳以上推奨',
      '18': '18歳以上のみ（成人向け）'
    },
    warnings: {
      explicitSex: '露骨な性的表現',
      sexualViolence: '性的暴力',
      nudity: 'ヌード表現',
      ecchi: '性的描写 / エッチ',
      gore: '過激な暴力 / グロ',
      violence: '暴力表現',
      horror: 'ホラー / 恐怖',
      psychological: '心理的テーマ',
      selfHarm: '自傷 / 自殺',
      drugs: '薬物・アルコール',
      crime: '犯罪描写',
      darkThemes: '重いテーマ',
      language: '不適切な言葉遣い'
    }
  },
  ko: {
    heading: '연령 등급 및 주의 안내',
    mayContain: '포함될 수 있는 요소:',
    noWarnings: '특이 콘텐츠 경고가 감지되지 않았습니다.',
    disclaimer: '장르 및 태그 기반 자동 추정 등급입니다.',
    genreOnlyNote: '장르만으로 추정된 등급입니다(세부 태그 없음).',
    ageShort: { L: '전체', '10': '10+', '12': '12+', '14': '14+', '16': '16+', '18': '18+' },
    ageDesc: {
      L: '전체 관람가',
      '10': '10세 이상 권장',
      '12': '12세 이상 권장',
      '14': '14세 이상 권장',
      '16': '16세 이상 권장',
      '18': '청소년 관람불가 (18+)'
    },
    warnings: {
      explicitSex: '노골적인 성적 콘텐츠',
      sexualViolence: '성폭력',
      nudity: '노출',
      ecchi: '선정성 / 에치',
      gore: '극심한 폭력 / 고어',
      violence: '폭력',
      horror: '공포',
      psychological: '심리적 주제',
      selfHarm: '자해 / 자살',
      drugs: '약물 및 음주',
      crime: '범죄',
      darkThemes: '어두운 주제',
      language: '부적절한 언어'
    }
  },
  zh: {
    heading: '年龄分级与内容提示',
    mayContain: '可能包含：',
    noWarnings: '未检测到显著的内容警告。',
    disclaimer: '根据作品类型与标签自动估算。',
    genreOnlyNote: '仅根据类型估算（暂无详细标签）。',
    ageShort: { L: '全年龄', '10': '10+', '12': '12+', '14': '14+', '16': '16+', '18': '18+' },
    ageDesc: {
      L: '适合所有年龄段',
      '10': '建议 10 岁以上观看',
      '12': '建议 12 岁以上观看',
      '14': '建议 14 岁以上观看',
      '16': '建议 16 岁以上观看',
      '18': '仅限成人观看（18+）'
    },
    warnings: {
      explicitSex: '露骨色情内容',
      sexualViolence: '性暴力',
      nudity: '裸露画面',
      ecchi: '性暗示 / 擦边',
      gore: '重度暴力 / 血腥',
      violence: '暴力画面',
      horror: '恐怖 / 惊悚',
      psychological: '心理主题',
      selfHarm: '自残 / 自杀',
      drugs: '毒品或酒精',
      crime: '犯罪元素',
      darkThemes: '沉重主题',
      language: '不当语言'
    }
  },
  ru: {
    heading: 'Возрастной рейтинг и предупреждения',
    mayContain: 'Может содержать:',
    noWarnings: 'Серьёзных предупреждений не обнаружено.',
    disclaimer: 'Оценено автоматически по жанрам и тегам каталога.',
    genreOnlyNote: 'Оценено только по жанрам (подробные теги недоступны).',
    ageShort: { L: '0+', '10': '10+', '12': '12+', '14': '14+', '16': '16+', '18': '18+' },
    ageDesc: {
      L: 'Для любого возраста',
      '10': 'Рекомендуется от 10 лет',
      '12': 'Рекомендуется от 12 лет',
      '14': 'Рекомендуется от 14 лет',
      '16': 'Рекомендуется от 16 лет',
      '18': 'Только для взрослых (18+)'
    },
    warnings: {
      explicitSex: 'Откровенный сексуальный контент',
      sexualViolence: 'Сексуальное насилие',
      nudity: 'Нагота',
      ecchi: 'Сексуальный подтекст / Этти',
      gore: 'Жестокое насилие / Гор',
      violence: 'Насилие',
      horror: 'Ужасы / Страх',
      psychological: 'Психологические темы',
      selfHarm: 'Самоповреждение / Суицид',
      drugs: 'Наркотики или алкоголь',
      crime: 'Криминал',
      darkThemes: 'Тяжёлые темы',
      language: 'Ненормативная лексика'
    }
  },
  ar: {
    heading: 'التصنيف العمري وتنبيهات المحتوى',
    mayContain: 'قد يحتوي على:',
    noWarnings: 'لم يتم رصد تنبيهات محتوى بارزة.',
    disclaimer: 'تقدير تلقائي مبني على التصنيفات والوسوم.',
    genreOnlyNote: 'تم التقدير حسب التصنيفات فقط (لا تتوفر وسوم تفصيلية).',
    ageShort: { L: 'الكل', '10': '10+', '12': '12+', '14': '14+', '16': '16+', '18': '18+' },
    ageDesc: {
      L: 'مناسب لجميع الأعمار',
      '10': 'مناسب لعمر 10 سنوات فأكثر',
      '12': 'مناسب لعمر 12 سنة فأكثر',
      '14': 'مناسب لعمر 14 سنة فأكثر',
      '16': 'مناسب لعمر 16 سنة فأكثر',
      '18': 'محتوى للبالغين فقط (+18)'
    },
    warnings: {
      explicitSex: 'محتوى جنسي صريح',
      sexualViolence: 'عنف جنسي',
      nudity: 'عري',
      ecchi: 'إيحاءات جنسية / إيتشي',
      gore: 'عنف شديد / دموية',
      violence: 'عنف',
      horror: 'رعب / خوف',
      psychological: 'مواضيع نفسية',
      selfHarm: 'إيذاء النفس / انتحار',
      drugs: 'مخدرات أو كحول',
      crime: 'جريمة',
      darkThemes: 'مواضيع ثقيلة',
      language: 'ألفاظ غير لائقة'
    }
  },
  hi: {
    heading: 'आयु रेटिंग और सामग्री चेतावनी',
    mayContain: 'इसमें शामिल हो सकता है:',
    noWarnings: 'कोई गंभीर सामग्री चेतावनी नहीं मिली।',
    disclaimer: 'शैलियों और टैग्स के आधार पर स्वतः अनुमानित।',
    genreOnlyNote: 'केवल शैलियों के आधार पर अनुमानित (विस्तृत टैग उपलब्ध नहीं)।',
    ageShort: { L: 'सभी', '10': '10+', '12': '12+', '14': '14+', '16': '16+', '18': '18+' },
    ageDesc: {
      L: 'सभी उम्र के लिए उपयुक्त',
      '10': '10 वर्ष और उससे अधिक के लिए',
      '12': '12 वर्ष और उससे अधिक के लिए',
      '14': '14 वर्ष और उससे अधिक के लिए',
      '16': '16 वर्ष और उससे अधिक के लिए',
      '18': 'केवल वयस्कों के लिए (18+)'
    },
    warnings: {
      explicitSex: 'स्पष्ट यौन सामग्री',
      sexualViolence: 'यौन हिंसा',
      nudity: 'नग्नता',
      ecchi: 'यौन संकेत / एक्ची',
      gore: 'अत्यधिक हिंसा / रक्तपात',
      violence: 'हिंसा',
      horror: 'हॉरर / डर',
      psychological: 'मनोवैज्ञानिक विषय',
      selfHarm: 'आत्म-हानि / आत्महत्या',
      drugs: 'नशा या शराब',
      crime: 'अपराध',
      darkThemes: 'गंभीर विषय',
      language: 'अभद्र भाषा'
    }
  },
  bn: {
    heading: 'বয়স রেটিং ও সতর্কবার্তা',
    mayContain: 'থাকতে পারে:',
    noWarnings: 'গুরুতর কোনো কনটেন্ট সতর্কতা পাওয়া যায়নি।',
    disclaimer: 'ধরন এবং ট্যাগের ভিত্তিতে স্বয়ংক্রিয়ভাবে নির্ধারিত।',
    genreOnlyNote: 'শুধু ধরনের ভিত্তিতে নির্ধারিত (বিস্তারিত ট্যাগ নেই)।',
    ageShort: { L: 'সবার জন্য', '10': '10+', '12': '12+', '14': '14+', '16': '16+', '18': '18+' },
    ageDesc: {
      L: 'সকল বয়সের জন্য উপযুক্ত',
      '10': '১০ বছর বা তার বেশি বয়সীদের জন্য',
      '12': '১২ বছর বা তার বেশি বয়সীদের জন্য',
      '14': '১৪ বছর বা তার বেশি বয়সীদের জন্য',
      '16': '১৬ বছর বা তার বেশি বয়সীদের জন্য',
      '18': 'শুধুমাত্র প্রাপ্তবয়স্কদের জন্য (১৮+)'
    },
    warnings: {
      explicitSex: 'স্পষ্ট যৌন কনটেন্ট',
      sexualViolence: 'যৌন সহিংসতা',
      nudity: 'নগ্নতা',
      ecchi: 'যৌন ইঙ্গিত / এচ্চি',
      gore: 'তীব্র সহিংসতা / রক্তপাত',
      violence: 'সহিংসতা',
      horror: 'ভয় / হরর',
      psychological: 'মনস্তাত্ত্বিক বিষয়',
      selfHarm: 'আত্মহানি / আত্মহত্যা',
      drugs: 'মাদক বা অ্যালকোহল',
      crime: 'অপরাধ',
      darkThemes: 'ভারী / অন্ধকার বিষয়',
      language: 'আপত্তিকর ভাষা'
    }
  }
};

export function getRatingCopy(locale?: string): RatingCopy {
  const base = (locale || 'en').toLowerCase().split('-')[0];
  return COPY_BY_LOCALE[base] || COPY_BY_LOCALE.en;
}
