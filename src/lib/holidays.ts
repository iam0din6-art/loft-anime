export type HolidayId =
  | 'christmas'
  | 'newyear'
  | 'carnival'
  | 'valentines'
  | 'junina'
  | 'tanabata'
  | 'childrens'
  | 'halloween'
  | 'lunar';

export type HolidayPref = 'auto' | 'off' | HolidayId;

export const HOLIDAY_OPTIONS: HolidayPref[] = [
  'auto',
  'christmas',
  'newyear',
  'carnival',
  'junina',
  'valentines',
  'childrens',
  'halloween',
  'tanabata',
  'lunar',
  'off'
];

export const HOLIDAY_STORAGE_KEY = 'loft_holiday_pref';

export function isValidHolidayPref(value: string | null | undefined): value is HolidayPref {
  return (
    value === 'auto' ||
    value === 'off' ||
    value === 'christmas' ||
    value === 'newyear' ||
    value === 'carnival' ||
    value === 'valentines' ||
    value === 'junina' ||
    value === 'tanabata' ||
    value === 'childrens' ||
    value === 'halloween' ||
    value === 'lunar'
  );
}

function getEasterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); // 3 = March, 4 = April
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

function isBrazilCarnival(now: Date): boolean {
  const easter = getEasterSunday(now.getFullYear());
  // Carnival Saturday (-50 days) through Ash Wednesday morning (-46 days -> Tuesday is -47)
  const start = new Date(easter.getFullYear(), easter.getMonth(), easter.getDate() - 50);
  const end = new Date(easter.getFullYear(), easter.getMonth(), easter.getDate() - 47);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return today >= start && today <= end;
}

const LUNAR_NEW_YEAR_DATES: Record<number, [number, number]> = {
  2025: [1, 29],
  2026: [2, 17],
  2027: [2, 6],
  2028: [1, 26],
  2029: [2, 13],
  2030: [2, 3],
  2031: [1, 23],
  2032: [2, 11]
};

function isLunarNewYear(now: Date): boolean {
  const entry = LUNAR_NEW_YEAR_DATES[now.getFullYear()];
  if (!entry) return false;
  const lny = new Date(now.getFullYear(), entry[0] - 1, entry[1]);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((today.getTime() - lny.getTime()) / 86400000);
  return diffDays >= -1 && diffDays <= 1;
}

/**
 * Resolves the active commemorative event based on local date/time:
 * - Dec 24 from 23:00 onwards & all of Dec 25 -> 'christmas'
 * - Dec 31 & Jan 1 -> 'newyear'
 * - Dynamic Lunar New Year window -> 'lunar'
 * - Jun 12 (Brazil Dia dos Namorados) & Feb 14 -> 'valentines'
 * - Dynamic Brazil Carnival Saturday–Tuesday -> 'carnival'
 * - May 5 (Children's Day) & Oct 12 (Dia das Crianças Brazil) -> 'childrens'
 * - Jun 23–25 (São João / Festa Junina) -> 'junina'
 * - Jul 7 (Tanabata) -> 'tanabata'
 * - Oct 31 -> 'halloween'
 */
export function resolveHoliday(pref: HolidayPref = 'auto', now: Date = new Date()): HolidayId | null {
  if (pref === 'off') return null;
  if (pref !== 'auto') return pref;

  const month = now.getMonth() + 1; // 1..12
  const day = now.getDate();
  const hour = now.getHours();

  // Dec 24 starting at 23:00 through all of Dec 25
  if ((month === 12 && day === 24 && hour >= 23) || (month === 12 && day === 25)) {
    return 'christmas';
  }

  // New Year's Eve & New Year's Day
  if ((month === 12 && day === 31) || (month === 1 && day === 1)) {
    return 'newyear';
  }

  // Valentine's Day (Global) & Dia dos Namorados (Brazil)
  if ((month === 2 && day === 14) || (month === 6 && day === 12)) {
    return 'valentines';
  }

  // Children's Day (JP/KR May 5 & Brazil Oct 12)
  if ((month === 5 && day === 5) || (month === 10 && day === 12)) {
    return 'childrens';
  }

  // Festa Junina / São João
  if (month === 6 && day >= 23 && day <= 25) {
    return 'junina';
  }

  // Tanabata
  if (month === 7 && day === 7) {
    return 'tanabata';
  }

  // Halloween
  if (month === 10 && day === 31) {
    return 'halloween';
  }

  // Dynamic Brazil Carnival (Sat–Tue before Ash Wednesday)
  if (isBrazilCarnival(now)) {
    return 'carnival';
  }

  // Dynamic Lunar New Year window
  if (isLunarNewYear(now)) {
    return 'lunar';
  }

  return null;
}

export function getSavedHolidayPref(): HolidayPref {
  if (typeof window === 'undefined') return 'auto';
  try {
    const raw = window.localStorage.getItem(HOLIDAY_STORAGE_KEY);
    return isValidHolidayPref(raw) ? raw : 'auto';
  } catch {
    return 'auto';
  }
}

export function applyHolidayPref(pref: HolidayPref): HolidayId | null {
  const resolved = resolveHoliday(pref);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(HOLIDAY_STORAGE_KEY, pref);
    } catch {
      /* ignore */
    }
    const curHol = document.documentElement.getAttribute('data-holiday');
    if (resolved) {
      if (curHol !== resolved) {
        document.documentElement.setAttribute('data-holiday', resolved);
      }
    } else if (curHol !== null) {
      document.documentElement.removeAttribute('data-holiday');
    }
    window.dispatchEvent(new CustomEvent('loft:holiday-changed', { detail: { pref, holiday: resolved } }));
  }
  return resolved;
}

export const NEW_YEAR_QUOTES: Record<string, string[]> = {
  pt: [
    'Que este novo ano abra capítulos onde sua coragem fale mais alto que qualquer medo. O melhor episódio da sua história começa hoje!',
    'Você sobreviveu a cada tempestade do ano que passou — agora é hora de colher paz, boas amizades e conquistas gigantes.',
    'Não tenha pressa de chegar ao topo: celebre cada pequeno passo, cuide de quem caminha com você e faça deste ano inesquecível.',
    'Novo ano, página em branco: escreva metas gentis consigo mesmo, transforme sonhos em rotina e nunca duvide da sua própria força.',
    'Que nunca falte saúde, um café quentinho nos dias frios e motivos sinceros para sorrir em cada nova estação que vem pela frente.'
  ],
  en: [
    'May this new year open chapters where your courage speaks louder than any doubt. Your brightest season begins right now.',
    'You made it through every challenge of the past year—now step forward with quiet confidence, joy, and purpose.',
    'Do not rush the climb: honor every small step, cherish the people beside you, and make this year truly yours.',
    'A fresh year and a blank canvas: set kind goals, turn bold dreams into daily habits, and trust your own strength.',
    'Wishing you steady health, warm moments on cold nights, and countless reasons to smile through every season ahead.'
  ],
  es: [
    'Que este nuevo año abra capítulos donde tu valentía supere cualquier duda. ¡Tu mejor temporada comienza hoy!',
    'Superaste cada reto del año que termina; ahora avanza con serenidad, alegría y metas que te llenen el corazón.',
    'Sin prisa pero sin pausa: celebra cada pequeño avance, cuida a quienes quieres y haz de este año algo inolvidable.',
    'Año nuevo, página en blanco: traza metas amables contigo, convierte tus sueños en hábitos y confía en tu fuerza.',
    'Que nunca falte salud, buenos momentos con amigos y motivos sinceros para sonreír en cada estación.'
  ],
  fr: [
    'Que cette nouvelle année ouvre des chapitres où votre courage dépasse chaque doute. Votre plus belle saison commence aujourd’hui.',
    'Vous avez traversé chaque épreuve passée ; avancez maintenant avec sérénité, joie et de grands projets.',
    'Ne brûlez pas les étapes : savourez chaque progrès, prenez soin de vos proches et faites de cette année la vôtre.',
    'Nouvelle année, page blanche : fixez-vous des objectifs bienveillants et croyez pleinement en votre force.',
    'Belle santé, instants chaleureux et mille raisons de sourire tout au long des saisons à venir.'
  ],
  de: [
    'Möge dieses neue Jahr Kapitel öffnen, in denen dein Mut lauter spricht als jeder Zweifel. Deine beste Zeit beginnt jetzt.',
    'Du hast jede Hürde des letzten Jahres gemeistert – geh nun voller Zuversicht, Freude und Ruhe weiter.',
    'Kein Grund zur Eile: feiere jeden kleinen Schritt, schätze deine Freunde und mach dieses Jahr unvergesslich.',
    'Neues Jahr, leere Seite: setze dir freundliche Ziele und vertraue auf deine eigene Stärke.',
    'Viel Gesundheit, gemütliche Momente an kalten Tagen und unzählige Gründe zum Lächeln.'
  ],
  ja: [
    '新しい一年が、どんな迷いよりも大きな勇気に満ちた物語になりますように。最高の一章は今日から始まります。',
    'これまでの困難を乗り越えてきたあなたへ。新しい年は穏やかな心と大きな実りに恵まれますように。',
    '焦らず一歩ずつ。小さな前進を喜び、大切な人との時間を守りながら、かけがえのない一年にしよう。',
    '真っ白な新しいページに、自分に優しい目標を描こう。あなたの力はきっと未来を明るく照らします。',
    '健康とあたたかな日々、そして季節ごとに笑顔があふれる一年になりますように。'
  ],
  ko: [
    '새해에는 어떤 망설임보다 당신의 용기가 더 크게 빛나는 한 해가 되길 바랍니다. 최고의 이야기가 오늘 시작됩니다.',
    '지난 해의 모든 순간을 이겨낸 당신에게 평온함과 기쁨, 그리고 큰 성취가 찾아오길 응원합니다.',
    '서두르지 않아도 괜찮아요. 작은 걸음 하나하나를 축하하며 소중한 사람들과 잊지 못할 해를 만들어 보세요.',
    '새하얀 새 페이지 위에 스스로에게 다정한 목표를 적어보세요. 당신 안의 힘은 생각보다 훨씬 강합니다.',
    '건강과 따뜻한 커피 한 잔의 여유, 그리고 매 계절 웃을 일이 가득한 새해가 되길 바랍니다.'
  ],
  zh: [
    '愿新的一年为你开启勇敢超越迷茫的新篇章。属于你的高光时刻，从今天正式启程！',
    '你已经走过过去一年的风雨，现在请带着从容、喜悦与坚定，迎接更广阔的风景。',
    '不必急于求成：珍惜每一个微小的进步，守护身边的挚友，让今年成为难忘的一年。',
    '新年是一张崭新的画纸：给自己定下温柔而坚定的目标，永远相信自己内在的力量。',
    '愿你身体健康、寒冷时有热饮相伴，在未来的每一个季节都有发自内心的笑容。'
  ],
  ru: [
    'Пусть новый год откроет главы, где ваша смелость окажется сильнее любых сомнений. Лучшее время начинается сегодня!',
    'Вы преодолели все испытания ушедшего года — теперь шагайте вперёд с миром в душе, радостью и уверенностью.',
    'Не торопитесь на вершину: цените каждый маленький шаг, берегите близких и сделайте этот год по-настоящему своим.',
    'Новый год — чистая страница: ставьте добрые цели, превращайте мечты в привычку и верьте в себя.',
    'Пусть в каждом новом сезоне будут здоровье, уют и искренние поводы улыбаться.'
  ],
  ar: [
    'ليفتح لك هذا العام الجديد فصولًا يكون فيها شغفك وشجاعتك أقوى من أي قلق. أجمل مواسمك يبدأ اليوم!',
    'لقد تجاوزت كل تحديات العام الماضي؛ حان الوقت للمضي قدمًا بطمأنينة وفرح وإنجازات رائعة.',
    'لا تستعجل الوصول: احتفل بكل خطوة صغيرة، واعتز بمن حولك واجعل هذا العام لا يُنسى.',
    'عام جديد وصفحة بيضاء: ضع أهدافًا لطيفة مع نفسك وثق بقوتك الداخلية.',
    'نتمنى لك دوام الصحة، ودفء اللحظات الجميلة، وأسبابًا لا تُحصى للابتسام في كل فصل.'
  ],
  hi: [
    'नया साल आपके जीवन में ऐसे अध्याय खोले जहाँ आपका साहस हर डर से बड़ा हो। आपकी सबसे बेहतरीन कहानी आज से शुरू होती है!',
    'आपने बीते साल की हर चुनौती पार की है — अब शांति, खुशी और बड़ी सफलताओं के साथ आगे बढ़ें।',
    'जल्दबाज़ी न करें: हर छोटे कदम का जश्न मनाएँ, अपने साथियों का साथ सहेजें और इस साल को यादगार बनाएँ।',
    'नया साल, एक नया पन्ना: अपने प्रति दयालु लक्ष्य रखें और अपनी ताकत पर हमेशा भरोसा रखें।',
    'हर आने वाले मौसम में आपको उत्तम स्वास्थ्य, सुकून और मुस्कुराने की अनगिनत वजहें मिलें।'
  ],
  bn: [
    'নতুন বছর আপনার জীবনে এমন অধ্যায় খুলুক যেখানে আপনার সাহস সব ভয়কে ছাড়িয়ে যাবে। সেরা সময় আজ থেকেই শুরু!',
    'বিগত বছরের সব চ্যালেঞ্জ পেরিয়ে আপনি এগিয়ে এসেছেন—এবার শান্তি, আনন্দ ও বড় অর্জনের পালা।',
    'তাড়াহুড়ো নয়: প্রতিটি ছোট অগ্রগতি উদযাপন করুন, প্রিয়জনদের পাশে রাখুন এবং বছরটি স্মরণীয় করে তুলুন।',
    'নতুন বছর মানেই নতুন সাদা পাতা: নিজের প্রতি সদয় লক্ষ্য ঠিক করুন এবং নিজের শক্তির ওপর বিশ্বাস রাখুন।',
    'প্রতিটি ঋতুতে আপনার জীবনে থাকুক সুস্বাস্থ্য, উষ্ণ মুহূর্ত আর হাসির অসংখ্য কারণ।'
  ]
};

export function pickNewYearMessage(locale: string, seedIndex?: number): string {
  const short = locale.slice(0, 2).toLowerCase();
  const pool = NEW_YEAR_QUOTES[short] || NEW_YEAR_QUOTES.en;
  if (typeof seedIndex === 'number' && seedIndex >= 0) {
    return pool[seedIndex % pool.length];
  }
  if (typeof window === 'undefined') return pool[0];
  try {
    let seed = Number(window.localStorage.getItem('loft_ny_seed'));
    if (!Number.isFinite(seed) || seed < 0) {
      seed = Math.floor(Math.random() * 10000);
      window.localStorage.setItem('loft_ny_seed', String(seed));
    }
    return pool[seed % pool.length];
  } catch {
    return pool[0];
  }
}
