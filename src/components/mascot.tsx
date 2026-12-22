'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowUp, ChevronRight, Download, EyeOff, Github, Minus, ShieldCheck, Shirt, Sparkles, Users } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { usePathname, useRouter } from '@/i18n/navigation';
import { usePWAInstall } from '@/hooks/use-pwa-install';
import { openLoftGuardian } from './loft-guardian';
import { loadPersonalization } from '@/lib/personalization';
import { getSavedSeasonPref, resolveSeason } from '@/lib/season';
import { readNsfwPreferenceBrowser } from '@/lib/nsfw-cookie';
import {
  COMPANIONS,
  type CompanionId,
  KUBO_STYLES,
  type KuboStyle,
  NagisaChibi,
  getCompanionMeta,
  isValidCompanionId,
  isValidKuboStyle,
  resolveDefaultKuboStyle
} from './nagisa-chibi';

type PageContext = 'home' | 'browse' | 'manga' | 'list' | 'schedule' | 'anime' | 'settings' | 'other';

function detectContext(pathname: string): PageContext {
  if (pathname === '/' || pathname === '') return 'home';
  if (pathname.startsWith('/manga')) return 'manga';
  if (pathname.startsWith('/browse') || pathname.startsWith('/search')) return 'browse';
  if (pathname.startsWith('/list')) return 'list';
  if (pathname.startsWith('/schedule')) return 'schedule';
  if (pathname.startsWith('/anime')) return 'anime';
  if (pathname.startsWith('/settings')) return 'settings';
  return 'other';
}

const CONTEXT_TIPS: Record<string, Partial<Record<PageContext, string>>> = {
  en: {
    browse: 'Filter by year, season, studio or genre — use Arrow keys to glide across cards and Enter to open.',
    manga: 'Pick your reading language, browse the full chapters list & author works, and sync progress with AniList.',
    list: 'Here are your saved titles, watch & reading history and synced AniList anime & manga lists.',
    schedule: 'Weekly simulcast times automatically convert to your device’s local timezone.',
    anime: 'Switch between Episodes, Overview, Watch Order & More Like This — or launch the trailer.',
    settings: 'Customize my accessories, switch between Animeflix/Anilili/OLED/Sakura themes, or install the app.'
  },
  pt: {
    browse: 'Filtre por ano, temporada, estúdio ou gênero — navegue pelos cards com as Setas e abra com Enter.',
    manga: 'Escolha o idioma de leitura, navegue pela lista de capítulos e obras do autor e sincronize com o AniList.',
    list: 'Aqui ficam seus favoritos, histórico e suas listas de animes e mangás sincronizadas no AniList.',
    schedule: 'Os horários da Agenda Semanal são convertidos automaticamente para o seu fuso local.',
    anime: 'Alterne entre Episódios, Visão geral, Ordem Cronológica e Parecidos — ou veja o trailer.',
    settings: 'Troque meus acessórios, mude para os temas Animeflix, Anilili, OLED ou Sakura, ou instale o app.'
  },
  es: {
    browse: 'Filtra por año, temporada, estudio o género — navega por las tarjetas con las flechas del teclado.',
    manga: 'Elige tu idioma, explora la lista de capítulos y obras del autor, y sincroniza con AniList.',
    list: 'Aquí tienes tus favoritos, historial y tus listas sincronizadas de AniList.',
    schedule: 'Los horarios semanales se muestran convertidos automáticamente a tu hora local.',
    anime: 'Cambia entre Episodios, Resumen, Orden Cronológico y Similares — o mira el tráiler.',
    settings: 'Personaliza mis accesorios, cambia de tema o instala Anime Loft como app.'
  },
  fr: {
    browse: 'Filtrez par année, saison, studio ou genre — naviguez entre les cartes avec les flèches.',
    manga: 'Choisissez votre langue, parcourez les chapitres et les œuvres de l’auteur avec sync AniList.',
    list: 'Retrouvez vos favoris, votre historique et vos listes AniList synchronisées.',
    schedule: 'Les horaires simulcast sont affichés directement dans votre fuseau horaire.',
    anime: 'Basculez entre Épisodes, Aperçu, Ordre de visionnage et Titres similaires.',
    settings: 'Personnalisez mes accessoires, changez de thème ou installez l’application.'
  },
  zh: {
    browse: '按年份、季度、制作公司或类型筛选——使用方向键即可快速移动。',
    manga: '选择阅读语言，查看完整章节列表与作者其他作品，并同步到 AniList。',
    list: '这里汇总了本地收藏、观看历史以及同步的 AniList 列表状态。',
    schedule: '每周放送时间表已自动换算为您设备的本地时间。',
    anime: '可在剧集、简介、观看顺序和相似推荐之间切换，也可以观看预告片。',
    settings: '可以给我换上不同配饰、切换主题，或把网站安装为独立应用。'
  },
  hi: {
    browse: 'वर्ष, ऋतु, स्टूडियो या शैली से फ़िल्टर करें — कार्ड पर जाने के लिए तीर कुंजियाँ उपयोग करें।',
    manga: 'पढ़ने की भाषा चुनें, अध्यायों की सूची और लेखक की अन्य रचनाएँ देखें, और AniList सिंक करें।',
    list: 'यहाँ आपके सहेजे गए एनीमे, इतिहास और AniList सूचियाँ दिखाई देती हैं।',
    schedule: 'साप्ताहिक समय आपके डिवाइस के स्थानीय समय के अनुसार दिखता है।',
    anime: 'एपिसोड, विवरण, वॉच ऑर्डर और मिलते-जुलते शीर्षक के बीच स्विच करें।',
    settings: 'मेरी एक्सेसरीज़ बदलें, थीम चुनें या Anime Loft को ऐप की तरह इंस्टॉल करें।'
  },
  ar: {
    browse: 'صفِّ حسب السنة أو الموسم أو الاستوديو أو النوع — وتنقّل بالأسهم.',
    manga: 'اختر لغة القراءة وتصفح قائمة الفصول وأعمال المؤلف مع مزامنة AniList.',
    list: 'هنا مفضلتك وسجل المشاهدة وقوائم AniList المتزامنة.',
    schedule: 'تُعرض أوقات البث الأسبوعي بتوقيت جهازك المحلي تلقائيًا.',
    anime: 'بدّل بين الحلقات والترتيب الزمني والأعمال المشابهة أو شاهد الإعلان.',
    settings: 'خصّص إكسسواراتي أو بدّل السمة أو ثبّت Anime Loft كتطبيق.'
  },
  bn: {
    browse: 'বছর, মৌসুম, স্টুডিও বা ধরন দিয়ে ফিল্টার করুন — তীর বোতাম দিয়ে কার্ডে যান।',
    manga: 'পড়ার ভাষা বেছে নিন, অধ্যায়ের তালিকা ও লেখকের অন্যান্য কাজ দেখুন এবং AniList সিঙ্ক করুন।',
    list: 'এখানে আপনার প্রিয়, ইতিহাস এবং সিঙ্ক করা AniList তালিকা পাবেন।',
    schedule: 'সাপ্তাহিক সম্প্রচারের সময় আপনার ডিভাইসের স্থানীয় সময়ে দেখানো হয়।',
    anime: 'পর্ব, সারসংক্ষেপ, দেখার ক্রম এবং অনুরূপ শিরোনামের মধ্যে পরিবর্তন করুন।',
    settings: 'আমার অ্যাক্সেসরি পাল্টান, থিম বদলান বা Anime Loft অ্যাপ হিসেবে ইনস্টল করুন।'
  },
  de: {
    browse: 'Filtere nach Jahr, Saison, Studio oder Genre — mit den Pfeiltasten navigierst du durch die Karten.',
    manga: 'Wähle deine Lesesprache, stöbere in Kapiteln und Werken des Autors mit AniList-Sync.',
    list: 'Hier findest du deine Favoriten, den Verlauf und synchronisierte AniList-Listen.',
    schedule: 'Sendezeiten werden automatisch in deine lokale Zeitzone umgerechnet.',
    anime: 'Wechsle zwischen Episoden, Übersicht, Reihenfolge und Ähnlichem.',
    settings: 'Passe meine Accessoires an, wechsle Themes oder installiere die App.'
  },
  ja: {
    browse: '年・季節・制作会社・ジャンルで絞り込み。矢印キーでカード移動できます。',
    manga: '言語を選んでチャプター一覧や作者の他作品を閲覧し、AniListと同期できます。',
    list: 'お気に入り、視聴履歴、同期されたAniListリストを確認できます。',
    schedule: '週間スケジュールは端末のローカル時刻に自動変換されます。',
    anime: 'エピソード、概要、視聴順、関連作品を切り替えられます。',
    settings: 'アクセサリーを変えたり、テーマ切り替えやアプリ化ができます。'
  },
  ko: {
    browse: '연도, 시즌, 스튜디오, 장르로 필터링하고 화살표 키로 탐색하세요.',
    manga: '읽기 언어를 고르고 챕터 목록과 작가의 다른 작품을 보며 AniList와 동기화하세요.',
    list: '즐겨찾기, 시청 기록, 동기화된 AniList 목록을 여기서 확인하세요.',
    schedule: '주간 편성표는 기기의 현지 시간으로 자동 변환됩니다.',
    anime: '에피소드, 줄거리, 시청 순서, 추천 작품을 전환해 보세요.',
    settings: '제 액세서리를 바꾸거나 테마 변경 및 앱 설치를 할 수 있어요.'
  },
  ru: {
    browse: 'Фильтруйте по году, сезону, студии или жанру — стрелки переключают карточки.',
    manga: 'Выберите язык чтения, список глав и другие работы автора с синхронизацией AniList.',
    list: 'Здесь хранятся избранное, история просмотров и списки AniList.',
    schedule: 'Расписание автоматически переводится в ваш часовой пояс.',
    anime: 'Переключайте серии, порядок просмотра и похожие тайтлы.',
    settings: 'Настраивайте мои аксессуары, темы оформления или установите приложение.'
  }
};

const LINES: Record<string, string[]> = {
  en: [
    'Hi! I’m {name} — I promise you won’t stay invisible here. Pick an anime and I’ll keep track right where you stopped.',
    'Press S or / anytime to jump straight to search, Arrow keys for cards, K to toggle me, and Esc to close.',
    'Connect AniList in My List to pull Watching to Completed — and Favorites sync both ways automatically.',
    'Streams come from third parties and may show ads. Use Brave and Adblock for a clean, quiet watch.',
    'Try customizing my scarf, cat ears, headphones or beret in Settings → Appearance!'
  ],
  pt: [
    'Oi! Eu sou {name} — prometo que você não passa despercebido por aqui. Dê play e eu guardo onde você parou!',
    'Aperte S ou / para buscar na hora, Setas para navegar nos cards, K para me chamar e Esc para fechar.',
    'Conecte o AniList em Minha Lista para trazer Assistindo até Completado — e sincronizar Favoritos em 2 vias.',
    'As transmissões vêm de terceiros e podem ter anúncios. Use Brave e Adblock para assistir sem sustos.',
    'Experimente trocar meus acessórios (cachecol, orelhas de gato, fone, boina e mais) lá em Configurações!'
  ],
  es: [
    '¡Hola! Soy {name}. Elige un anime, dale play y recordaré exactamente dónde te quedaste.',
    'Pulsa S o / para buscar al instante, las Flechas para navegar, K para llamarme y Esc para cerrar.',
    'Conecta AniList en Mi Lista para importar tus listas y sincronizar Favoritos en dos vías.',
    'Los streams vienen de terceros y pueden mostrar anuncios. Usa Brave y Adblock para protegerte.',
    'Personaliza mi bufanda, orejas de gato, auriculares o boina en Ajustes → Apariencia.'
  ],
  fr: [
    'Salut ! Moi c’est {name}. Choisissez un anime et je garderai toujours votre progression en mémoire.',
    'Appuyez sur S ou / pour rechercher, les Flèches pour naviguer, K pour m’afficher et Esc pour fermer.',
    'Connectez AniList dans Ma Liste pour synchroniser vos listes et Favoris dans les deux sens.',
    'Les streams viennent de tiers. Utilisez Brave et Adblock pour regarder tranquillement.',
    'Changez mon écharpe, mes oreilles de chat ou mon béret dans Paramètres → Apparence !'
  ],
  zh: [
    '嗨！我是{name}。选一部动画按下播放，我会牢牢记住你看到哪里哦！',
    '随时按 S 或 / 快速搜索，方向键浏览卡片，按 K 召唤或隐藏我，按 Esc 关闭弹窗。',
    '在“我的列表”连接 AniList，即可同步所有观看状态列表与双向收藏。',
    '视频流来自第三方。建议使用 Brave 与 Adblock 享受清爽无弹窗体验。',
    '快去“设置 → 外观”里给我换上围巾、猫耳、耳机或贝雷帽吧！'
  ],
  hi: [
    'हाय! मैं {name} हूँ — कोई एनीमे चुनें, प्ले दबाएं और मैं याद रखूंगी कि आप कहाँ रुके थे!',
    'तुरंत खोजने के लिए S या / दबाएं, कार्ड्स के लिए तीर कुंजियाँ, और मुझे दिखाने के लिए K।',
    'अपनी सभी सूचियाँ और Favorites दो-तरफ़ा सिंक करने के लिए AniList कनेक्ट करें।',
    'बेहतर और विज्ञापन-मुक्त अनुभव के लिए Brave और Adblock का उपयोग करें।',
    'सेटिंग्स → दिखावट में जाकर मेरे स्कार्फ़, कैट इयर्स या हेडफ़ोन बदलें!'
  ],
  ar: [
    'مرحبًا! أنا {name}. اختر أنمي واضغط تشغيل وسأحفظ لك مكان توقفك دائمًا.',
    'اضغط S أو / للبحث الفوري، والأسهم للتنقل، و K لإظهاري وإخفائي.',
    'اربط AniList في قائمتي لمزامنة قوائمك والمفضلة في الاتجاهين.',
    'البثوث من أطراف ثالثة. استخدم Brave و Adblock لتجربة خالية من الإعلانات.',
    'جرّب تغيير الوشاح أو أذني القطة أو سماعات الرأس في الإعدادات!'
  ],
  bn: [
    'হাই! আমি {name} — যেকোনো অ্যানিমে প্লে করুন, আপনি ঠিক কোথায় থেমেছিলেন আমি মনে রাখব!',
    'যেকোনো সময় খুঁজতে S বা / চাপুন, কার্ড ঘোরাতে তীর কী এবং আমাকে ডাকতে K চাপুন।',
    'সব তালিকা ও Favorites দুই-দিকে সিঙ্ক করতে আমার তালিকায় AniList যুক্ত করুন।',
    'অ্যাড-মুক্ত নিরাপদ অভিজ্ঞতার জন্য Brave ও Adblock ব্যবহার করুন।',
    'সেটিংস থেকে আমার স্কার্ফ, বিড়ালের কান বা হেডফোন কাস্টমাইজ করে দেখুন!'
  ],
  de: [
    'Hi! Ich bin {name}. Such dir einen Anime aus — ich merke mir genau, wo du aufgehört hast.',
    'Drücke S oder / für die Schnellsuche, Pfeiltasten für Karten und K für mich.',
    'Verbinde AniList in Meine Liste für Zwei-Wege-Sync deiner Watchlists und Favoriten.',
    'Streams stammen von Drittanbietern. Nutze Brave und Adblock zum Schutz.',
    'Probiere meinen Schal, Katzenohren, Kopfhörer oder Barett unter Einstellungen!'
  ],
  ja: [
    'やっほー、{name}だよ！観たい作品を選んでね、どこまで観たかちゃんと覚えておくから。',
    'S や / で即検索、矢印キーでカード移動、K キーでいつでも私を呼べるよ。',
    'マイリストで AniList を連携すると視聴リストとお気に入りが双方向同期されます。',
    '配信は外部ソースを利用しています。快適視聴のため Brave や広告ブロックを推奨します。',
    '設定の見た目タブからマフラーや猫耳、ヘッドホンに着せ替えできるよ！'
  ],
  ko: [
    '안녕! 나는 {name}(이)야. 애니를 고르고 재생하면 멈춘 곳을 꼭 기억해 둘게.',
    'S 또는 / 로 검색하고 화살표 키로 이동, K 키로 나를 부르거나 숨길 수 있어.',
    '내 목록에서 AniList를 연결하면 시청 목록과 즐겨찾기가 양방향 동기화됩니다.',
    '스트림은 외부 제공처를 사용합니다. Brave와 광고 차단을 권장해요.',
    '설정에서 내 목도리, 고양이 귀, 헤드폰 액세서리를 바꿔보세요!'
  ],
  ru: [
    'Привет! Я {name}. Выбирай аниме и жми Play — я точно запомню, где ты остановился.',
    'Нажми S или / для поиска, стрелки для карточек и K чтобы позвать меня.',
    'Подключи AniList в «Моём списке» для двусторонней синхронизации списков и избранного.',
    'Видеопотоки идут от сторонних источников. Используйте Brave и Adblock для защиты.',
    'Поменяй мой шарф, кошачьи ушки, наушники или берет в Настройках!'
  ]
};

const GENRE_REACTIONS: Record<string, Record<string, string>> = {
  en: {
    Action: 'High-energy action! Try Cinema Mode (L) and HLS Theater for crisp fights.',
    Romance: 'Ooh, romance? Dim the lights with L in the player — makes every scene sweeter.',
    Horror: 'Horror night?! Okay, stick close and use L in the player if you dare.',
    Comedy: 'A fun comedy pick — grab snacks and let Brave or Adblock keep pop-ups away.',
    'Sci-Fi': 'Sci-Fi vibes! Future tech looks even sharper in HLS Theater 1080p.',
    Fantasy: 'Off to a new fantasy world! Check the Watch Order tab below so you don’t miss a prequel.',
    'Slice of Life': 'Cozy Slice of Life — my favorite! Grab a warm drink and relax.',
    Mystery: 'Oooh, mystery! Keep an eye on every clue — zero spoilers here.'
  },
  pt: {
    Action: 'Ação pesada! Experimente o Modo Cinema (tecla L) e o player HLS nas lutas.',
    Romance: 'Uuh, romance escolhido… apague as luzes no player (L) que o clima fica perfeito!',
    Horror: 'Sessão de terror?! Fique por perto e ative o Modo Cinema (L) se tiver coragem!',
    Comedy: 'Boa comédia — perfeita para maratonar leve usando Brave ou Adblock sem anúncios.',
    'Sci-Fi': 'Clima Sci-Fi! No player HLS em qualidade máxima os detalhes ficam incríveis.',
    Fantasy: 'Hora de aventura e fantasia! Dê uma olhada na aba Ordem Cronológica logo abaixo.',
    'Slice of Life': 'Slice of Life aconchegante — meu estilo favorito! Pegue um café e dê o play.',
    Mystery: 'Mistério no ar! Fique de olho nas pistas — aqui não tem spoilers no catálogo.'
  },
  es: {
    Action: '¡Pura acción! Prueba el Modo Cine (tecla L) para disfrutar las peleas.',
    Romance: 'Buen romance… apaga las luces del reproductor con L para mejor ambiente.',
    Horror: '¿Noche de terror? Activa el Modo Cine si te atreves.',
    Comedy: 'Comedia ideal para maratonear sin anuncios con Brave o Adblock.',
    'Sci-Fi': 'Vibras de Ciencia Ficción — disfruta al máximo con HLS Theater.',
    Fantasy: '¡Fantasía detectada! Revisa la pestaña Orden Cronológico para no perderte.',
    'Slice of Life': 'Ambiente tranquilo de Slice of Life. Prepara algo caliente y dale play.',
    Mystery: 'Misterio detectado. Cero spoilers en el catálogo.'
  },
  fr: {
    Action: 'Action intense ! Testez le Mode Cinéma (touche L) pendant les combats.',
    Romance: 'Une belle romance… baissez la lumière du lecteur avec L.',
    Horror: 'Soirée horreur ? Activez le Mode Cinéma si vous osez.',
    Comedy: 'Parfait pour rire tranquille sans pop-ups avec Brave ou Adblock.',
    'Sci-Fi': 'Ambiance Sci-Fi ! Profitez-en en haute qualité.',
    Fantasy: 'Univers Fantasy ! Jetez un œil à l’onglet Ordre de visionnage.',
    'Slice of Life': 'Ambiance calme Slice of Life. Installez-vous bien.',
    Mystery: 'Mystère en cours. Aucun spoiler ici.'
  },
  de: {
    Action: 'Volle Action! Probier den Kino-Modus (Taste L) bei den Kämpfen.',
    Romance: 'Romantik gewählt… dimme das Licht mit Taste L für bessere Stimmung.',
    Horror: 'Horror-Abend? Schalte das Licht im Player aus, wenn du dich traust.',
    Comedy: 'Perfekte Komödie für entspanntes Schauen ohne Werbung mit Brave.',
    'Sci-Fi': 'Sci-Fi-Vibes! In voller HLS-Qualität gestochen scharf.',
    Fantasy: 'Fantasy-Abenteuer! Schau auch in den Tab Reihenfolge.',
    'Slice of Life': 'Gemütlicher Slice of Life. Mach es dir bequem.',
    Mystery: 'Mystery erkannt. Keine Spoiler hier!'
  },
  ja: {
    Action: '熱いアクションですね！シアターモード（Lキー）での視聴がおすすめです。',
    Romance: '恋愛ジャンル…Lキーで背景を暗くすると雰囲気ぴったりです。',
    Horror: 'ホラー視聴ですか？照明を落とすなら一緒に見ましょうか。',
    Comedy: '気楽に楽しめるコメディです。Brave や広告ブロックで快適にどうぞ。',
    'Sci-Fi': 'SF作品ですね！HLS高画質でぜひ楽しんでください。',
    Fantasy: 'ファンタジー世界ですね！シリーズ視聴順タブも確認してみてください。',
    'Slice of Life': '穏やかな日常系、私も大好きです。お茶と一緒にどうぞ。',
    Mystery: 'ミステリーですね。ネタバレなしでじっくり推理しましょう！'
  },
  ko: {
    Action: '박진감 넘치는 액션! 플레이어에서 영화관 모드(L)를 켜보세요.',
    Romance: '로맨스 작품이네요… 조명을 낮추면 몰입감이 훨씬 좋아요.',
    Horror: '공포 장르네요… 담력이 있다면 영화관 모드를 켜보세요.',
    Comedy: '가볍게 즐기기 좋은 코미디! Brave나 광고 차단과 함께 보세요.',
    'Sci-Fi': 'SF 감성! HLS 고화질로 더욱 선명하게 감상해 보세요.',
    Fantasy: '판타지 세계관! 아래 시청 순서 탭도 확인해 보세요.',
    'Slice of Life': '잔잔한 일상물 분위기네요. 편하게 재생하세요.',
    Mystery: '미스터리 작품이네요. 스포일러 없이 즐겨보세요!'
  },
  ru: {
    Action: 'Мощный экшен! Попробуйте режим кинотеатра (клавиша L).',
    Romance: 'Романтика… приглушите свет в плеере клавишей L для атмосферы.',
    Horror: 'Вечер хоррора? Отключайте свет в плеере, если осмелитесь.',
    Comedy: 'Отличная комедия — идеально с Brave или Adblock.',
    'Sci-Fi': 'Научная фантастика! Включайте максимальное качество в HLS.',
    Fantasy: 'Фэнтези-приключение! Проверьте вкладку «Порядок просмотра».',
    'Slice of Life': 'Уютная повседневность — мой любимый жанр!',
    Mystery: 'Детектив и загадки. Никаких спойлеров!'
  },
  zh: {
    Action: '高燃动作番！看打戏时试试影院熄灯模式（L 键）。',
    Romance: '恋爱题材…按 L 键关灯更有氛围哦。',
    Horror: '恐怖之夜？有胆量的话试试影院熄灯模式。',
    Comedy: '轻松喜剧最适合连看，配合 Brave 或拦截插件更清爽。',
    'Sci-Fi': '科幻题材！试试 HLS 最高画质播放。',
    Fantasy: '奇幻异世界！别忘了看下方的“观看顺序”标签页。',
    'Slice of Life': '治愈日常风，最适合放松啦！',
    Mystery: '悬疑推理番！这里绝对零剧透。'
  },
  hi: {
    Action: 'ज़बरदस्त एक्शन! फाइट्स के लिए प्लेयर में सिनेमा मोड (L) आज़माएँ।',
    Romance: 'रोमांस चुना है… बेहतर माहौल के लिए L से लाइट कम करें।',
    Horror: 'हॉरर नाइट? हिम्मत हो तो सिनेमा मोड ऑन करें।',
    Comedy: 'मज़ेदार कॉमेडी — बिना पॉप-अप्स देखने के लिए Brave इस्तेमाल करें।',
    'Sci-Fi': 'Sci-Fi वाइब्स! HLS मैक्स क्वालिटी में बेहद शार्प दिखेगा।',
    Fantasy: 'फैंटेसी सफ़र! नीचे वॉच ऑर्डर टैब जरूर देखें।',
    'Slice of Life': 'सुकून भरा Slice of Life। आराम से प्ले दबाएँ।',
    Mystery: 'मिस्ट्री डिटेक्ट हुई — यहाँ कोई स्पॉइलर नहीं है!'
  },
  ar: {
    Action: 'أكشن حماسي! جرّب وضع السينما (مفتاح L) أثناء القتالات.',
    Romance: 'اختيار رومانسي… خفّض الإضاءة في المشغل عبر L لأجواء أهدأ.',
    Horror: 'ليلة رعب؟ شغّل وضع السينما إن كنت تجرؤ.',
    Comedy: 'كوميديا رائعة — استمتع بها بلا نوافذ منبثقة مع Brave أو Adblock.',
    'Sci-Fi': 'خيال علمي مشوق! جرب أعلى جودة في HLS.',
    Fantasy: 'عالم فانتازيا! تفقد تبويب ترتيب المشاهدة بالأسفل.',
    'Slice of Life': 'أجواء شريحة من الحياة هادئة. اضغط تشغيل واسترخِ.',
    Mystery: 'غموض وتحقيق! لا توجد أي حروق هنا.'
  },
  bn: {
    Action: 'দারুণ অ্যাকশন! ফাইট সিনের জন্য প্লেয়ারে সিনেমা মোড (L) ব্যবহার করুন।',
    Romance: 'রোমান্স পছন্দ… L চেপে আলো কমিয়ে নিলে পরিবেশ আরও ভালো লাগে।',
    Horror: 'হহরর রাত? সাহস থাকলে সিনেমা মোড চালু করুন।',
    Comedy: 'মজার কমেডি — অ্যাড ছাড়া দেখতে Brave বা Adblock ব্যবহার করুন।',
    'Sci-Fi': 'সাই-ফাই! HLS-এ সর্বোচ্চ কোয়ালিটিতে দারুণ লাগবে।',
    Fantasy: 'ফ্যান্টাসি জগৎ! নিচের দেখার ক্রম ট্যাবটি দেখে নিতে পারেন।',
    'Slice of Life': 'শান্ত Slice of Life ভাইব — আমার খুব প্রিয়!',
    Mystery: 'রহস্য শনাক্ত হয়েছে — কোনো স্পয়লার নেই!'
  }
};

export function Mascot() {
  const locale = useLocale();
  const t = useTranslations('mascot');
  const tg = useTranslations('guardian');
  const ti = useTranslations('install');
  const pathname = usePathname();
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
  const { isInstallable, isInstalled, install } = usePWAInstall();

  const [bubbleOpen, setBubbleOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [idx, setIdx] = useState(0);
  const [loading, setLoading] = useState(false);
  const [showTop, setShowTop] = useState(false);
  const [animeGenres, setAnimeGenres] = useState<string[]>([]);
  const [companionId, setCompanionId] = useState<CompanionId>('nagisa');
  const [kuboStyle, setKuboStyle] = useState<KuboStyle>(() => resolveDefaultKuboStyle(resolveSeason('auto')));
  const [nickname, setNickname] = useState('');
  const companionMeta = getCompanionMeta(companionId);

  const companionShortName = companionMeta.name.split(' ')[0] || companionMeta.name;
  const pageCtx = detectContext(pathname);
  const { lines, greetingIndex } = useMemo(() => {
    const rawBase = LINES[locale] || LINES.en;
    const base = rawBase.map((line) => line.replace(/\{name\}/g, companionMeta.name));
    const personalizedBase = nickname
      ? [`${nickname} — ${base[0]}`, ...base.slice(1)]
      : base;
    const genreDict = GENRE_REACTIONS[locale] || GENRE_REACTIONS.en;
    const matchedGenre = animeGenres.find((g) => Boolean(genreDict[g]));
    const genreTip = matchedGenre ? genreDict[matchedGenre] : null;
    const ctxTip = CONTEXT_TIPS[locale]?.[pageCtx] ?? CONTEXT_TIPS.en?.[pageCtx];
    if (genreTip && ctxTip) return { lines: [genreTip, ctxTip, ...personalizedBase], greetingIndex: 2 };
    if (genreTip) return { lines: [genreTip, ...personalizedBase], greetingIndex: 1 };
    if (ctxTip) return { lines: [ctxTip, ...personalizedBase], greetingIndex: 1 };
    return { lines: personalizedBase, greetingIndex: 0 };
  }, [locale, pageCtx, animeGenres, nickname, companionMeta.name]);

  const prevCompanionRef = useRef<CompanionId>(companionId);

  useEffect(() => {
    setIdx(0);
  }, [pageCtx, animeGenres]);

  useEffect(() => {
    if (prevCompanionRef.current !== companionId) {
      prevCompanionRef.current = companionId;
      setIdx(greetingIndex);
    }
  }, [companionId, greetingIndex]);

  useEffect(() => {
    const dev = localStorage.getItem('loft_device');
    const isSmallOrTv = window.innerWidth < 768 || dev === 'tv';
    const savedBubble = localStorage.getItem('loft_mascot_min');
    const savedHidden = localStorage.getItem('loft_mascot_hidden') === '1';
    const savedStyle = localStorage.getItem('loft_kubo_style') || localStorage.getItem('loft_yuki_style');
    if (isValidKuboStyle(savedStyle)) {
      setKuboStyle(savedStyle);
    } else {
      setKuboStyle(resolveDefaultKuboStyle(resolveSeason(getSavedSeasonPref())));
    }
    const savedCompanion = localStorage.getItem('loft_companion');
    if (isValidCompanionId(savedCompanion)) {
      setCompanionId(savedCompanion);
    }
    const pInit = loadPersonalization();
    setNickname(pInit.nickname);
    setHidden(savedHidden || !pInit.mascotVisible);
    setBubbleOpen(savedBubble !== null ? savedBubble === '0' : !isSmallOrTv);

    const timer = setInterval(() => {
      setIdx((i) => i + 1);
    }, 18000);

    function onScroll() {
      setShowTop(window.scrollY > 480);
    }
    function onEscape() {
      setBubbleOpen(false);
      localStorage.setItem('loft_mascot_min', '1');
    }
    function onAnimeContext(e: Event) {
      const detail = (e as CustomEvent<{ genres?: string[] }>).detail;
      setAnimeGenres(Array.isArray(detail?.genres) ? detail.genres : []);
    }
    function onMascotStyle(e: Event) {
      const next = (e as CustomEvent<string>).detail;
      if (isValidKuboStyle(next)) {
        setKuboStyle(next);
      }
    }
    function onCompanionChange(e: Event) {
      const next = (e as CustomEvent<string>).detail;
      if (isValidCompanionId(next)) {
        setCompanionId(next);
        setBubbleOpen(true);
        localStorage.setItem('loft_mascot_min', '0');
      }
    }
    function onToggleMascot() {
      setHidden((prevHidden) => {
        if (prevHidden) {
          localStorage.setItem('loft_mascot_hidden', '0');
          localStorage.setItem('loft_mascot_min', '0');
          setBubbleOpen(true);
          return false;
        }
        setBubbleOpen((prevOpen) => {
          const next = !prevOpen;
          localStorage.setItem('loft_mascot_min', next ? '0' : '1');
          return next;
        });
        return prevHidden;
      });
    }

    function syncFromStorage() {
      const nextComp = localStorage.getItem('loft_companion');
      if (isValidCompanionId(nextComp)) setCompanionId(nextComp);
      const nextStyle = localStorage.getItem('loft_kubo_style') || localStorage.getItem('loft_yuki_style');
      if (isValidKuboStyle(nextStyle)) setKuboStyle(nextStyle);
    }
    function onStorage(e: StorageEvent) {
      if (!e.key || e.key === 'loft_companion' || e.key === 'loft_kubo_style' || e.key === 'loft_yuki_style') {
        syncFromStorage();
      }
    }

    function onPersonalizationChanged() {
      const pNext = loadPersonalization();
      setNickname(pNext.nickname);
      setHidden(localStorage.getItem('loft_mascot_hidden') === '1' || !pNext.mascotVisible);
    }

    function onSeasonChange() {
      const nextStyle = localStorage.getItem('loft_kubo_style') || localStorage.getItem('loft_yuki_style');
      if (!isValidKuboStyle(nextStyle)) {
        setKuboStyle(resolveDefaultKuboStyle(resolveSeason(getSavedSeasonPref())));
      }
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('focus', syncFromStorage);
    window.addEventListener('storage', onStorage);
    window.addEventListener('loft:escape', onEscape);
    window.addEventListener('loft:toggle-mascot', onToggleMascot);
    window.addEventListener('loft:toggle-yuki', onToggleMascot);
    window.addEventListener('loft:anime-context', onAnimeContext);
    window.addEventListener('loft:kubo-style', onMascotStyle);
    window.addEventListener('loft:yuki-style', onMascotStyle);
    window.addEventListener('loft:companion', onCompanionChange);
    window.addEventListener('loft:season-changed', onSeasonChange);
    window.addEventListener('loft:personalization-changed', onPersonalizationChanged);
    onScroll();

    return () => {
      clearInterval(timer);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('focus', syncFromStorage);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('loft:escape', onEscape);
      window.removeEventListener('loft:toggle-mascot', onToggleMascot);
      window.removeEventListener('loft:toggle-yuki', onToggleMascot);
      window.removeEventListener('loft:anime-context', onAnimeContext);
      window.removeEventListener('loft:kubo-style', onMascotStyle);
      window.removeEventListener('loft:yuki-style', onMascotStyle);
      window.removeEventListener('loft:companion', onCompanionChange);
      window.removeEventListener('loft:season-changed', onSeasonChange);
      window.removeEventListener('loft:personalization-changed', onPersonalizationChanged);
    };
  }, []);

  if (pathname.startsWith('/watch')) return null;

  function renderLine(text: string) {
    if (!/brave|adblock/i.test(text)) return text;
    const parts = text.split(/(brave|adblock)/i);
    return parts.map((p, i) => {
      if (/^brave$/i.test(p))
        return (
          <a
            key={i}
            href="https://brave.com/download/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-accent-hi underline underline-offset-2"
          >
            Brave
          </a>
        );
      if (/^adblock$/i.test(p))
        return (
          <a
            key={i}
            href="https://getadblock.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-accent-hi underline underline-offset-2"
          >
            Adblock
          </a>
        );
      return p;
    });
  }

  function toggleBubble() {
    const next = !bubbleOpen;
    setBubbleOpen(next);
    localStorage.setItem('loft_mascot_min', next ? '0' : '1');
  }

  function toggleHidden(next: boolean) {
    setHidden(next);
    localStorage.setItem('loft_mascot_hidden', next ? '1' : '0');
    if (!next) {
      setBubbleOpen(true);
      localStorage.setItem('loft_mascot_min', '0');
    }
  }

  function cycleCompanion() {
    const cur = COMPANIONS.findIndex((c) => c.id === companionId);
    const next = COMPANIONS[(cur + 1) % COMPANIONS.length].id;
    setCompanionId(next);
    setIdx(greetingIndex);
    localStorage.setItem('loft_companion', next);
    window.dispatchEvent(new CustomEvent('loft:companion', { detail: next }));
  }

  function cycleAccessory() {
    const cur = KUBO_STYLES.indexOf(kuboStyle);
    const next = KUBO_STYLES[(cur + 1) % KUBO_STYLES.length];
    setKuboStyle(next);
    localStorage.setItem('loft_kubo_style', next);
    localStorage.setItem('loft_yuki_style', next);
    window.dispatchEvent(new CustomEvent('loft:kubo-style', { detail: next }));
  }

  async function recommend() {
    setLoading(true);
    try {
      const nsfw = readNsfwPreferenceBrowser();
      const adultArg = nsfw ? '' : ',isAdult:false';
      const page = 1 + Math.floor(Math.random() * 10);
      const res = await fetch('https://graphql.anilist.co', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          query: `query($p:Int){Page(page:$p,perPage:50){media(type:ANIME,sort:POPULARITY_DESC,averageScore_greater:75${adultArg}){id}}}`,
          variables: { p: page }
        })
      });
      const json = await res.json();
      const list = json.data?.Page?.media || [];
      if (list.length) router.push(`/anime/${list[Math.floor(Math.random() * list.length)].id}`);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {/* Floating Back-to-Top button (desktop/tablet only) */}
      <AnimatePresence>
        {showTop && (
          <motion.button
            type="button"
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.9 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.9 }}
            transition={{ duration: 0.2 }}
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label={t('backToTop')}
            title={t('backToTop')}
            className="fixed bottom-4 start-4 z-40 hidden h-11 w-11 place-items-center rounded-2xl border border-line/30 bg-surface text-text shadow-xl transition-colors hover:border-accent-hi hover:bg-accent hover:text-white md:grid"
          >
            <ArrowUp className="h-4 w-4" aria-hidden="true" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Corner Floating Companion (No dark rectangle box/overlay behind the character) */}
      <aside className="pointer-events-none fixed bottom-[calc(var(--tab-h,0px)+8px+env(safe-area-inset-bottom))] end-2.5 z-[45] flex w-[min(340px,calc(100vw-20px))] flex-col items-end gap-1.5 sm:end-5">
        <AnimatePresence>
          {!hidden && bubbleOpen && (
            <motion.div
              key="kubo-bubble"
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.94 }}
              animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              className="mascot-bubble pointer-events-auto relative w-full overflow-visible rounded-2xl border border-line/40 bg-surface/95 p-3.5 text-text shadow-[0_24px_60px_rgba(0,0,0,0.72)] backdrop-blur-xl"
            >
              <div className="pointer-events-none absolute inset-x-4 top-0 h-[2px] rounded-full bg-gradient-to-r from-accent/0 via-accent-hi/80 to-accent/0" />

              <div className="flex items-center justify-between gap-2 pb-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full bg-accent-hi shadow-[0_0_8px_rgba(56,189,248,0.8)]"
                    aria-hidden="true"
                  />
                  <strong className="truncate text-xs font-bold tracking-wide text-text">
                    {companionMeta.name}
                  </strong>
                </div>

                <div className="flex shrink-0 items-center gap-1 rounded-xl border border-line/20 bg-raised/70 p-0.5">
                  <button
                    type="button"
                    onClick={cycleCompanion}
                    className="grid h-7 w-7 place-items-center rounded-lg text-muted transition-colors hover:bg-card hover:text-accent-hi"
                    aria-label={t('cycleCompanion')}
                    title={t('cycleCompanion')}
                  >
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={cycleAccessory}
                    className="grid h-7 w-7 place-items-center rounded-lg text-muted transition-colors hover:bg-card hover:text-accent-hi"
                    aria-label={t('cycleAccessory')}
                    title={t('cycleAccessory')}
                  >
                    <Shirt className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIdx((i) => i + 1)}
                    className="grid h-7 w-7 place-items-center rounded-lg text-muted transition-colors hover:bg-card hover:text-text"
                    aria-label={t('nextTip')}
                    title={t('nextTip')}
                  >
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <span className="mx-0.5 h-3.5 w-px bg-line/25" aria-hidden="true" />
                  <button
                    type="button"
                    onClick={toggleBubble}
                    className="grid h-7 w-7 place-items-center rounded-lg text-muted transition-colors hover:bg-card hover:text-text"
                    aria-label={t('minimize')}
                    title={t('minimize')}
                  >
                    <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleHidden(true)}
                    className="grid h-7 w-7 place-items-center rounded-lg text-muted transition-colors hover:bg-card hover:text-rose-400"
                    aria-label={t('hideYuki', { name: companionShortName })}
                    title={t('hideYuki', { name: companionShortName })}
                  >
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <motion.p
                key={loading ? 'thinking' : `${companionId}-${pageCtx}-${idx % lines.length}`}
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className="pb-3 text-[12.5px] leading-[1.48] text-text/95"
              >
                {loading ? t('thinking') : renderLine(lines[idx % lines.length])}
              </motion.p>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={recommend}
                    disabled={loading}
                    className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-accent px-3 py-1.5 text-[12px] font-semibold text-white shadow-sm transition-colors hover:bg-accent-hi disabled:opacity-50"
                  >
                    <Sparkles className={`h-3.5 w-3.5 shrink-0 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                    <span className="truncate">{loading ? t('thinking') : t('recommend')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={openLoftGuardian}
                    title={tg('title')}
                    aria-label={tg('openHelper')}
                    className="inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-bold text-emerald-400 transition-colors hover:bg-emerald-500 hover:text-white"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{tg('openHelper')}</span>
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  {isInstallable && !isInstalled && (
                    <button
                      type="button"
                      onClick={install}
                      className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-line/25 bg-raised px-2.5 py-1 text-[11px] font-semibold text-accent-hi transition-colors hover:border-accent-hi/50 hover:bg-card"
                    >
                      <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{ti('prompt')}</span>
                    </button>
                  )}
                  <a
                    href="https://discord.gg/3qeKkseWSs"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-line/25 bg-raised px-2.5 py-1 text-[11px] font-semibold text-text transition-colors hover:border-indigo-400/60 hover:text-indigo-300"
                  >
                    <svg viewBox="0 0 24 24" fill="currentColor" className="h-3.5 w-3.5 shrink-0 text-[#5865F2]" aria-hidden="true">
                      <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
                    </svg>
                    <span>Discord</span>
                  </a>
                  <a
                    href={process.env.NEXT_PUBLIC_GITHUB_URL || 'https://github.com/iam0din6-art/AnimeLoft-Release'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-line/25 bg-raised px-2.5 py-1 text-[11px] font-semibold text-text transition-colors hover:border-accent-hi/60 hover:text-accent-hi"
                  >
                    <Github className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>GitHub</span>
                  </a>
                </div>
              </div>

              <p className="mt-2.5 border-t border-line/20 pt-2 text-[10.5px] font-medium leading-tight text-muted">
                {t('shortcuts', { name: companionShortName })}
              </p>

              {/* Solid opaque speech bubble pointer arrow toward active companion */}
              <span
                aria-hidden="true"
                className="absolute -bottom-2 end-9 h-4 w-4 rotate-45 border-b border-e border-line/40 bg-surface"
              />
            </motion.div>
          )}
        </AnimatePresence>

        {hidden ? (
          <button
            type="button"
            onClick={() => toggleHidden(false)}
            aria-label={t('showYuki', { name: companionShortName })}
            title={t('showYuki', { name: companionShortName })}
            className="pointer-events-auto grid h-11 w-11 place-items-center rounded-xl border border-line/35 bg-surface text-accent-hi shadow-xl transition-transform hover:scale-105"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : (
          <motion.button
            type="button"
            onClick={toggleBubble}
            aria-label={companionMeta.name}
            aria-expanded={bubbleOpen}
            animate={
              prefersReducedMotion
                ? undefined
                : loading
                  ? { y: [0, -6, 0], rotate: [-2, 2, -2] }
                  : { y: [0, -4, 0], rotate: 0 }
            }
            transition={
              prefersReducedMotion
                ? undefined
                : loading
                  ? { duration: 0.7, repeat: Infinity, ease: 'easeInOut' }
                  : { duration: 3.4, repeat: Infinity, ease: 'easeInOut' }
            }
            whileHover={prefersReducedMotion ? undefined : { scale: 1.07 }}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
            className="pointer-events-auto relative flex items-end justify-center overflow-visible border-0 bg-transparent p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
          >
            <NagisaChibi
              companion={companionId}
              accessory={kuboStyle}
              size={bubbleOpen ? 'lg' : 'md'}
              mood={loading ? 'thinking' : 'happy'}
              className="relative z-10 drop-shadow-[0_10px_22px_rgba(0,0,0,0.68)] transition-all duration-300"
            />
          </motion.button>
        )}
      </aside>
    </>
  );
}