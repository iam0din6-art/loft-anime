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
 * - Dec 20–25 (ends Dec 26 at 00:00) -> 'christmas'
 * - Dec 31 23:00 through Jan 1 23:59 -> 'newyear'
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

  // Keep the Christmas theme active through Dec 25; ends automatically at Dec 26 00:00.
  if (month === 12 && day >= 20 && day <= 25) {
    return 'christmas';
  }

  // New Year's theme starts Dec 31 at 23:00 and lasts through Jan 1.
  if ((month === 12 && day === 31 && hour >= 23) || (month === 1 && day === 1)) {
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

export const HOLIDAY_QUOTES: Record<HolidayId, Record<string, string[]>> = {
  newyear: {
    pt: [
      'Que o novo ano traga paz no coração, sonhos realizados e capítulos inesquecíveis dentro e fora da tela. O melhor episódio da sua história começa agora!',
      'Que este novo ano abra capítulos onde sua coragem fale mais alto que qualquer medo. Feliz Novo Ano!',
      'Você atravessou cada desafio do ano que passou — agora é hora de colher leveza, boas amizades e conquistas gigantes.',
      'Não tenha pressa de chegar ao topo: celebre cada pequeno passo, cuide de quem caminha com você e faça deste ano inesquecível.',
      'Novo ano, página em branco: escreva metas gentis consigo mesmo, transforme sonhos em rotina e nunca duvide da sua própria força.',
      'Que nunca falte saúde, um café quentinho nos dias frios e motivos sinceros para sorrir em cada nova estação que vem pela frente.'
    ],
    en: [
      'May the new year bring peace to your heart, dreams coming true, and unforgettable chapters on and off the screen. Your brightest season begins now!',
      'May this new year open chapters where your courage speaks louder than any doubt. Happy New Year!',
      'You made it through every challenge of the past year—now step forward with quiet confidence, joy, and purpose.',
      'Do not rush the climb: honor every small step, cherish the people beside you, and make this year truly yours.',
      'A fresh year and a blank canvas: set kind goals, turn bold dreams into daily habits, and trust your own strength.',
      'Wishing you steady health, warm moments on cold nights, and countless reasons to smile through every season ahead.'
    ],
    es: [
      'Que el nuevo año traiga paz al corazón, sueños cumplidos y capítulos inolvidables dentro y fuera de la pantalla. ¡Tu mejor temporada comienza ahora!',
      'Que este nuevo año abra capítulos donde tu valentía supere cualquier duda. ¡Feliz Año Nuevo!',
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
  },
  christmas: {
    pt: [
      'Feliz Natal! Que sua noite tenha luzes quentinhas, um bom anime, risadas sinceras e descanso no coração.',
      'Entre presentes, nevasca lá fora e cobertor no sofá — que a magia de dezembro aqueça cada instante seu.',
      'Boas festas! Que a paz desta véspera renove suas forças e encha sua casa de abraços e gratidão.'
    ],
    en: [
      'Merry Christmas! May glowing lights, warm cocoa, a great anime marathon, and true peace fill your night.',
      'Through drifting winter snow and quiet midnight lights—may December bring warmth to your heart and home.',
      'Warmest holiday wishes! May tonight wrap you in rest, laughter, and bright memories.'
    ],
    es: [
      '¡Feliz Navidad! Que las luces cálidas, una buena maratón de anime y la paz llenen tu hogar esta noche.',
      'Entre nieve suave y abrazos sinceros, que la magia de diciembre ilumine cada momento.'
    ],
    fr: [
      'Joyeux Noël ! Que les lumières chaleureuses, un bon animé et la sérénité illuminent votre réveillon.',
      'Sous la neige d’hiver et les guirlandes scintillantes, passez de très douces fêtes !'
    ],
    de: [
      'Frohe Weihnachten! Mögen Lichter, gemütliche Anime-Stunden und Frieden deinen Abend wärmen.',
      'Genieße die stille Wintermagie, warmes Licht und wundervolle Festtage!'
    ],
    ja: [
      'メリークリスマス！あたたかな光と雪の夜に、お気に入りのアニメで穏やかな聖夜を。',
      '冬のきらめきと笑顔が、あなたの大切な時間を優しく包みますように。'
    ],
    ko: [
      '메리 크리스마스! 반짝이는 조명 아래 따뜻한 겨울밤과 즐거운 애니 정주행 되세요.',
      '포근한 눈꽃과 함께 마음까지 훈훈해지는 행복한 성탄절 보내세요.'
    ],
    zh: [
      '圣诞快乐！愿温暖的灯光、飘雪与好番陪你度过最宁静愉快的冬夜。',
      '祝你收获满满的祝福、安宁与笑容，节日愉快！'
    ],
    ru: [
      'Счастливого Рождества! Пусть тёплые огни, уютный плед и любимое аниме сделают этот вечер волшебным.',
      'Пусть зимнее чудо принесёт тепло, покой и радость вашему дому.'
    ],
    ar: [
      'عيد ميلاد مجيد! نتمنى لك أمسية دافئة بالأضواء الجميلة والراحة والفرح مع من تحب.',
      'ليملأ دفء الشتاء ولحظات السعادة قلبك في هذا الموسم الاحتفالي.'
    ],
    hi: [
      'मैरी क्रिसमस! रोशनी, सुकून और पसंदीदा एनीमे के साथ यह सर्द शाम बेहद खास बीते।',
      'यह त्योहार आपके जीवन में शांति, मुस्कान और गर्मजोशी लेकर आए।'
    ],
    bn: [
      'শুভ বড়দিন! উষ্ণ আলো, প্রিয় অ্যানিমে আর প্রশান্তিতে ভরে উঠুক আজকের শীতের রাত।',
      'উৎসবের এই আনন্দ আপনার ঘরে শান্তি ও উষ্ণতা বয়ে আনুক।'
    ]
  },
  carnival: {
    pt: [
      'Bora curtir o Carnaval! Confetes no ar, ritmo contagiante e energia no máximo aqui no Anime Loft!',
      'Entre um bloquinho e outro, recarregue as energias com seus episódios favoritos e muita música boa.'
    ],
    en: [
      'Carnival is live! Confetti in the air, vibrant rhythms, and nonstop anime vibes all weekend long.',
      'Step into the celebration with electric colors, bright beats, and your favorite episodes.'
    ],
    es: [
      '¡Llegó el Carnaval! Confeti brillante, ritmo vibrante y pura alegría para disfrutar sin parar.'
    ],
    fr: [
      'C’est le Carnaval ! Confettis colorés, musique entraînante et bonne humeur au programme !'
    ],
    de: [
      'Karnevalszeit! Buntes Konfetti, gute Laune und beste Anime-Stimmung!'
    ],
    ja: [
      'カーニバル開幕！カラフルな紙吹雪とリズムに包まれて、最高に楽しい時間を過ごそう！'
    ],
    ko: [
      '카니발 축제 시작! 반짝이는 색종이와 흥겨운 리듬 속에서 즐거운 시간 보내세요!'
    ],
    zh: [
      '狂欢节开始啦！缤纷彩纸与欢快节奏点亮整个夜晚！'
    ],
    ru: [
      'Карнавал начинается! Яркое конфетти, музыка и море отличного настроения!'
    ],
    ar: [
      'انطلق الكرنفال! أجواء مبهجة وألوان زاهية وإيقاعات تملأ المكان بالفرح!'
    ],
    hi: [
      'कार्निवल शुरू हो गया है! रंगीन कन्फेटी और शानदार संगीत के साथ जश्न मनाएँ!'
    ],
    bn: [
      'কার্নিভ্যাল শুরু! রঙিন কনফেটি আর আনন্দের তালে মেতে উঠুন!'
    ]
  },
  valentines: {
    pt: [
      'Feliz Dia dos Namorados! Convide quem você ama para um Watch Party especial com pipa, cobertor e anime!',
      'Histórias inesquecíveis ficam ainda melhores quando compartilhadas lado a lado.'
    ],
    en: [
      'Happy Valentine’s Day! Start a cozy Watch Party with someone special and share your favorite episodes together.',
      'Sweet stories, warm feelings, and unforgettable moments—happy love & friendship day!'
    ],
    es: [
      '¡Feliz San Valentín! Comparte un Watch Party acogedor con esa persona especial.'
    ],
    fr: [
      'Joyeuse Saint-Valentin ! Partagez une séance Watch Party toute douce à deux.'
    ],
    de: [
      'Alles Liebe zum Valentinstag! Genießt gemeinsame Watch-Party-Momente.'
    ],
    ja: [
      'ハッピーバレンタイン！大切な人と一緒に、心あたたまるウォッチパーティーを楽しもう。'
    ],
    ko: [
      '해피 발렌타인데이! 소중한 사람과 함께 따뜻한 워치파티를 열어보세요.'
    ],
    zh: [
      '情人节快乐！和心爱的人一起开启温馨的同步放映吧！'
    ],
    ru: [
      'С Днём всех влюблённых! Устройте уютный совместный просмотр с близким человеком.'
    ],
    ar: [
      'عيد حب سعيد! شارك لحظات المشاهدة الدافئة مع من تحب في سهرة مميزة.'
    ],
    hi: [
      'हैप्पी वैलेंटाइन्स डे! अपने खास साथी के साथ एक प्यारी सी वॉच पार्टी का आनंद लें।'
    ],
    bn: [
      'শুভ ভালোবাসা দিবস! প্রিয় মানুষটির সাথে একসাথে পছন্দের অ্যানিমে উপভোগ করুন।'
    ]
  },
  junina: {
    pt: [
      'Olha a fogueira acesa! Bandeirinhas, quentão, canjica e animes quentinhos no nosso arraiá digital!',
      'É tempo de São João! Que não falte alegria, música boa e calor no coração nessa festa linda.'
    ],
    en: [
      'São João Festival vibes! Paper lanterns, warm bonfires, and cozy nights in the loft.',
      'Traditional Brazilian June festival celebration—lanterns glowing, sparks rising, smiles everywhere!'
    ],
    es: [
      '¡Viva São João! Faroles cálidos, banderines de colores y noches alegres de festejo.'
    ],
    fr: [
      'Fête de la Saint-Jean ! Fanions colorés, lanternes et soirée chaleureuse au programme.'
    ],
    de: [
      'Mittsommerfest! Leuchtende Laternen und gesellige Wärme im Anime Loft.'
    ],
    ja: [
      '夏至・サンジョアンの祭り！色とりどりの旗とランタンの灯りが夜を彩ります。'
    ],
    ko: [
      '상주앙 축제! 알록달록한 깃발과 따뜻한 불빛이 밤하늘을 수놓습니다.'
    ],
    zh: [
      '仲夏节庆典！五彩小旗与温暖天灯点亮欢乐的夜晚。'
    ],
    ru: [
      'Праздник Сан-Жуан! Тёплые фонарики, яркие флажки и уютное настроение.'
    ],
    ar: [
      'أجواء مهرجان يونيو الدافئة! فوانيس مضيئة وأعلام ملونة تبهج المساء.'
    ],
    hi: [
      'जून उत्सव की रौनक! रंगीन झंडियाँ और गर्म लालटेन इस शाम को खास बनाते हैं।'
    ],
    bn: [
      'জুন উৎসবের আনন্দ! রঙিন পতাকা আর উষ্ণ লণ্ঠনে আলোকিত সন্ধ্যা।'
    ]
  },
  tanabata: {
    pt: [
      'Noite de Tanabata! Escreva seu desejo em um tanzaku e assista às estrelas cruzarem a Via Láctea.',
      'Sob o brilho de Vega e Altair, que cada sonho seu encontre caminho até você!'
    ],
    en: [
      'Happy Tanabata! Hang a wish upon the bamboo stars and let the Milky Way carry your dreams tonight.',
      'Under shimmering summer constellations, may your sincerest wishes come true.'
    ],
    es: [
      '¡Feliz Tanabata! Pide un deseo bajo las estrellas de la Vía Láctea.'
    ],
    fr: [
      'Joyeux Tanabata ! Accrochez votre vœu sous la Voie lactée scintillante.'
    ],
    de: [
      'Frohes Tanabata-Fest! Schicke deine Wünsche unter dem Sternenhimmel auf die Reise.'
    ],
    ja: [
      '七夕おめでとう！天の川に願いを込めて、短冊にあなたの夢を描こう。'
    ],
    ko: [
      '행복한 칠석! 은하수 아래 반짝이는 별들에게 소원을 빌어보세요.'
    ],
    zh: [
      '七夕快乐！在璀璨银河下挂起心愿笺，愿所有美好期盼都如愿以偿。'
    ],
    ru: [
      'С праздником Танабата! Загадайте заветное желание под звёздным небом Млечного Пути.'
    ],
    ar: [
      'تاناباتا سعيد! علّق أمنيتك تحت نجوم درب التبانة المتلألئة هذه الليلة.'
    ],
    hi: [
      'शुभ तानाबाता! चमकते तारों के नीचे अपनी प्यारी सी ख्वाहिश माँगें।'
    ],
    bn: [
      'শুভ তানাবাতা! তারায় ভরা আকাশের নিচে আপনার মনের ইচ্ছাগুলো পূর্ণ হোক।'
    ]
  },
  childrens: {
    pt: [
      'Feliz Dia das Crianças! Hora de celebrar a imaginação, aventuras épicas e a criança que nunca deixa de sonhar!',
      'Aventuras clássicas e mundos mágicos esperando por você hoje.'
    ],
    en: [
      'Happy Children’s Day! Celebrate boundless imagination, wonder, and classic anime adventures!',
      'Dream big, stay curious, and enjoy a day full of bright stories.'
    ],
    es: [
      '¡Feliz Día del Niño! Celebra la imaginación con aventuras llenas de magia y diversión.'
    ],
    fr: [
      'Bonne fête des Enfants ! Place à l’imagination et aux plus belles aventures animées.'
    ],
    de: [
      'Alles Gute zum Kindertag! Zeit für Fantasie, Abenteuer und ganz viel Freude.'
    ],
    ja: [
      'こどもの日おめでとう！夢いっぱいの冒険と想像力を思い切り楽しもう！'
    ],
    ko: [
      '어린이날 축하해요! 순수한 상상력과 신나는 모험이 가득한 하루 보내세요.'
    ],
    zh: [
      '儿童节快乐！愿你的想象力永远充满光芒，尽情享受精彩冒险！'
    ],
    ru: [
      'С Днём защиты детей! Праздник фантазии, ярких приключений и добрых улыбок!'
    ],
    ar: [
      'يوم طفل سعيد! لنحتفل بالخيال الواسع والمغامرات المبهجة في كل وقت.'
    ],
    hi: [
      'बाल दिवस की शुभकामनाएँ! कल्पना और रोमांच की दुनिया का भरपूर आनंद लें।'
    ],
    bn: [
      'শুভ শিশু দিবস! কল্পনা আর রোমাঞ্চকর অ্যাডভেঞ্চারের আনন্দ ছড়িয়ে পড়ুক।'
    ]
  },
  halloween: {
    pt: [
      'Gostosuras ou episódios! Uma noite sombria cheia de mistério, lanternas de abóbora e animes épicos.',
      'Lua cheia, morcegos no céu e maratona de suspense e sobrenatural até amanhecer!'
    ],
    en: [
      'Trick or stream! Glowing jack-o’-lanterns, midnight mystery, and supernatural anime chills await.',
      'Under the crescent Halloween moon—grab some treats and dive into a spooky marathon!'
    ],
    es: [
      '¡Dulce o maratón! Noche de misterio, calabazas brillantes y anime sobrenatural.'
    ],
    fr: [
      'Joyeux Halloween ! Citrouilles lumineuses et soirée anime mystérieuse au programme.'
    ],
    de: [
      'Happy Halloween! Leuchtende Kürbisse, Vollmond und geheimnisvolle Anime-Spannung.'
    ],
    ja: [
      'ハッピーハロウィン！ランタンの灯りと一緒に、ミステリアスな夜のアニメを満喫しよう。'
    ],
    ko: [
      '해피 할로윈! 으스스하고 신비로운 밤, 미스터리 애니와 함께 즐겨보세요.'
    ],
    zh: [
      '万圣节快乐！南瓜灯亮起，准备迎接神秘又刺激的奇幻之夜！'
    ],
    ru: [
      'Счастливого Хэллоуина! Тыквенные фонари, полуночные тайны и лучший мистический марафон!'
    ],
    ar: [
      'هالوين سعيد! فوانيس متوهجة وأجواء غامضة مثالية لسهرة تشويق لا تُنسى.'
    ],
    hi: [
      'हैप्पी हैलोवीन! रहस्यमयी कहानियों और चमकती लालटेन की इस रात का मजा लें।'
    ],
    bn: [
      'হ্যাপি হ্যালোইন! রহস্যময় রাত আর রোমাঞ্চকর অ্যানিমে ম্যারাথনের জন্য প্রস্তুত হোন।'
    ]
  },
  lunar: {
    pt: [
      'Feliz Ano Novo Lunar! Lanternas vermelhas, sorte dobrada e muita prosperidade para todo o seu ano!',
      'Que a força e a luz deste novo ciclo iluminem cada objetivo seu.'
    ],
    en: [
      'Happy Lunar New Year! Glowing red lanterns, golden fortune, and radiant energy for the year ahead!',
      'Wishing you prosperity, joyous reunions, and bold new beginnings.'
    ],
    es: [
      '¡Feliz Año Nuevo Lunar! Linternas rojas y dorada prosperidad para este nuevo ciclo.'
    ],
    fr: [
      'Bonne Année Lunaire ! Lanternes rouges, chance dorée et bonheur partagé !'
    ],
    de: [
      'Frohes Mond-Neujahr! Rote Laternen und viel Glück für das kommende Jahr!'
    ],
    ja: [
      '旧正月おめでとう！赤い提灯と黄金の幸運があなたの新しい一年を照らします。'
    ],
    ko: [
      '새해 복 많이 받으세요! 붉은 등불처럼 따뜻하고 행운 가득한 한 해 되세요.'
    ],
    zh: [
      '新春快乐，万事如意！红灯笼高挂，愿新的一年平安顺遂、好运连连！'
    ],
    ru: [
      'С Лунным Новым годом! Пусть красные фонарики принесут удачу, достаток и счастье!'
    ],
    ar: [
      'سنة قمرية جديدة سعيدة! فوانيس حمراء متألقة وحظ وفير طوال العام الجديد!'
    ],
    hi: [
      'चंद्र नव वर्ष की शुभकामनाएँ! लाल लालटेन और सुनहरी समृद्धि आपका साल रोशन करें।'
    ],
    bn: [
      'শুভ চন্দ্র নববর্ষ! লাল লণ্ঠনের আলোয় ভরে উঠুক আপনার নতুন বছরের যাত্রা।'
    ]
  }
};

export const NEW_YEAR_QUOTES: Record<string, string[]> = HOLIDAY_QUOTES.newyear;

export function getHolidayQuotePoolLength(holiday: HolidayId, locale: string): number {
  const short = locale.slice(0, 2).toLowerCase();
  const byHoliday = HOLIDAY_QUOTES[holiday] || HOLIDAY_QUOTES.newyear;
  const pool = byHoliday[short] || byHoliday.en;
  return pool.length;
}

export function pickHolidayMessage(holiday: HolidayId, locale: string, seedIndex?: number): string {
  const short = locale.slice(0, 2).toLowerCase();
  const byHoliday = HOLIDAY_QUOTES[holiday] || HOLIDAY_QUOTES.newyear;
  const pool = byHoliday[short] || byHoliday.en;
  if (typeof seedIndex === 'number' && seedIndex >= 0) {
    return pool[seedIndex % pool.length];
  }
  if (typeof window === 'undefined') return pool[0];
  try {
    const key = `loft_hol_seed_${holiday}`;
    let seed = Number(window.localStorage.getItem(key));
    if (!Number.isFinite(seed) || seed < 0) {
      seed = Math.floor(Math.random() * 10000);
      window.localStorage.setItem(key, String(seed));
    }
    return pool[seed % pool.length];
  } catch {
    return pool[0];
  }
}

export function pickNewYearMessage(locale: string, seedIndex?: number): string {
  return pickHolidayMessage('newyear', locale, seedIndex);
}

/** Returns the year being celebrated (next year on Dec 31, current year otherwise). */
export function getNewYearTargetYear(now: Date = new Date()): number {
  return now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
}

/** Returns remaining minutes/seconds during the final hour of Dec 31 (23:00–23:59). */
export function getNewYearCountdown(now: Date = new Date()): { minutes: number; seconds: number } | null {
  if (now.getMonth() !== 11 || now.getDate() !== 31 || now.getHours() !== 23) {
    return null;
  }
  const midnight = new Date(now.getFullYear() + 1, 0, 1, 0, 0, 0, 0).getTime();
  const remaining = Math.max(0, midnight - now.getTime());
  const totalSec = Math.floor(remaining / 1000);
  return {
    minutes: Math.floor(totalSec / 60),
    seconds: totalSec % 60
  };
}

