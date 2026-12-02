'use client';

import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowUp, BookOpen, ChevronRight, Download, EyeOff, Minus, Sparkles } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { usePathname, useRouter } from '@/i18n/navigation';
import { usePWAInstall } from '@/hooks/use-pwa-install';

type PageContext = 'home' | 'browse' | 'list' | 'schedule' | 'anime' | 'settings' | 'other';
type YukiStyle = 'classic' | 'visor' | 'cat' | 'scarf';

function detectContext(pathname: string): PageContext {
  if (pathname === '/' || pathname === '') return 'home';
  if (pathname.startsWith('/browse') || pathname.startsWith('/search')) return 'browse';
  if (pathname.startsWith('/list')) return 'list';
  if (pathname.startsWith('/schedule')) return 'schedule';
  if (pathname.startsWith('/anime')) return 'anime';
  if (pathname.startsWith('/settings')) return 'settings';
  return 'other';
}

const CONTEXT_TIPS: Record<string, Partial<Record<PageContext, string>>> = {
  en: {
    browse: 'Filter by year, season or genre — use Arrow keys to glide across cards and Enter to open.',
    list: 'Here are your saved titles, watch history and synced AniList categories (Watching to Completed).',
    schedule: 'Weekly simulcast times automatically convert to your device’s local timezone.',
    anime: 'Switch between Episodes, Overview & More Like This — or launch the trailer right here.',
    settings: 'Switch between Dark, OLED, Sakura and Light themes, or install Anime Loft as an app.'
  },
  pt: {
    browse: 'Filtre por ano, temporada ou gênero — navegue pelos cards com as Setas e abra com Enter.',
    list: 'Aqui ficam seus favoritos, histórico e suas listas do AniList (Assistindo até Completado).',
    schedule: 'Os horários da Agenda Semanal são convertidos automaticamente para o seu fuso local.',
    anime: 'Alterne entre Episódios, Visão geral e Títulos parecidos — ou assista ao trailer.',
    settings: 'Troque entre Dark, OLED, Sakura e Claro, ou instale o Anime Loft como aplicativo.'
  },
  es: {
    browse: 'Filtra por año, temporada o género — navega por las tarjetas con las flechas del teclado.',
    list: 'Aquí tienes tus favoritos, historial y tus listas sincronizadas de AniList.',
    schedule: 'Los horarios semanales se muestran convertidos automáticamente a tu hora local.',
    anime: 'Cambia entre Episodios, Resumen y Similares — o mira el tráiler aquí mismo.',
    settings: 'Cambia entre temas Oscuro, OLED, Sakura y Claro, o instala la app nativa.'
  },
  fr: {
    browse: 'Filtrez par année, saison ou genre — naviguez entre les cartes avec les flèches.',
    list: 'Retrouvez vos favoris, votre historique et vos listes AniList synchronisées.',
    schedule: 'Les horaires simulcast sont affichés directement dans votre fuseau horaire.',
    anime: 'Basculez entre Épisodes, Aperçu et Titres similaires, ou lancez la bande-annonce.',
    settings: 'Choisissez entre Sombre, OLED, Sakura et Clair, ou installez l’application.'
  },
  zh: {
    browse: '按年份、季度或类型筛选——使用方向键即可在卡片网格间快速移动。',
    list: '这里汇总了本地收藏、观看历史以及同步的 AniList 列表状态。',
    schedule: '每周放送时间表已自动换算为您设备的本地时间。',
    anime: '可在剧集、简介和相似推荐之间切换，也可以直接观看预告片。',
    settings: '可切换深色、OLED、樱花与浅色主题，或安装为桌面/手机独立应用。'
  },
  hi: {
    browse: 'वर्ष, ऋतु या शैली से फ़िल्टर करें — कार्ड पर जाने के लिए तीर कुंजियाँ उपयोग करें।',
    list: 'यहाँ आपके सहेजे गए एनीमे, इतिहास और AniList सूचियाँ दिखाई देती हैं।',
    schedule: 'साप्ताहिक समय आपके डिवाइस के स्थानीय समय के अनुसार दिखता है।',
    anime: 'एपिसोड, विवरण और मिलते-जुलते शीर्षक के बीच स्विच करें या ट्रेलर देखें।',
    settings: 'डार्क, OLED, साकुरा या लाइट थीम चुनें, या इसे ऐप के रूप में इंस्टॉल करें।'
  },
  ar: {
    browse: 'صفِّ حسب السنة أو الموسم أو النوع — وتنقّل بين البطاقات بالأسهم.',
    list: 'هنا مفضلتك وسجل المشاهدة وقوائم AniList المتزامنة.',
    schedule: 'تُعرض أوقات البث الأسبوعي بتوقيت جهازك المحلي تلقائيًا.',
    anime: 'بدّل بين الحلقات ونظرة عامة والأعمال المشابهة أو شاهد الإعلان.',
    settings: 'بدّل بين السمة الداكنة وOLED وساكورا والفاتحة أو ثبّت التطبيق.'
  },
  bn: {
    browse: 'বছর, মৌসুম বা ধরন দিয়ে ফিল্টার করুন — তীর বোতাম দিয়ে কার্ডে যান।',
    list: 'এখানে আপনার প্রিয়, ইতিহাস এবং সিঙ্ক করা AniList তালিকা পাবেন।',
    schedule: 'সাপ্তাহিক সম্প্রচারের সময় আপনার ডিভাইসের স্থানীয় সময়ে দেখানো হয়।',
    anime: 'পর্ব, সারসংক্ষেপ এবং অনুরূপ শিরোনামের মধ্যে পরিবর্তন করুন বা ট্রেইলার দেখুন।',
    settings: 'ডার্ক, OLED, সাকুরা বা লাইট থিম বেছে নিন বা অ্যাপ হিসেবে ইনস্টল করুন।'
  },
  de: {
    browse: 'Filtere nach Jahr, Saison oder Genre — mit den Pfeiltasten navigierst du durch die Karten.',
    list: 'Hier findest du deine Favoriten, den Verlauf und synchronisierte AniList-Listen.',
    schedule: 'Sendezeiten werden automatisch in deine lokale Zeitzone umgerechnet.',
    anime: 'Wechsle zwischen Episoden, Übersicht und Ähnlichem oder starte den Trailer.',
    settings: 'Wähle zwischen Anilili, Animeflix, Dark, OLED, Sakura oder Hell.'
  },
  ja: {
    browse: '年・季節・ジャンルで絞り込み。矢印キーでカード間を移動できます。',
    list: 'お気に入り、視聴履歴、同期されたAniListリストを確認できます。',
    schedule: '週間スケジュールは端末のローカル時刻に自動変換されます。',
    anime: 'エピソード、概要、関連作品を切り替えたり、予告編を再生できます。',
    settings: 'Anilili、Animeflix、ダーク、OLED、サクラなどのテーマを切り替えられます。'
  },
  ko: {
    browse: '연도, 시즌, 장르로 필터링하고 화살표 키로 카드를 탐색하세요.',
    list: '즐겨찾기, 시청 기록, 동기화된 AniList 목록을 여기서 확인하세요.',
    schedule: '주간 편성표는 기기의 현지 시간으로 자동 변환됩니다.',
    anime: '에피소드, 줄거리, 추천 작품을 전환하거나 예고편을 감상하세요.',
    settings: 'Anilili, Animeflix, 다크, OLED, 사쿠라 테마로 변경하거나 앱으로 설치하세요.'
  },
  ru: {
    browse: 'Фильтруйте по году, сезону или жанру — стрелки переключают карточки.',
    list: 'Здесь хранятся избранное, история просмотров и списки AniList.',
    schedule: 'Расписание автоматически переводится в ваш часовой пояс.',
    anime: 'Переключайте серии, описание и похожие тайтлы или смотрите трейлер.',
    settings: 'Выбирайте темы Anilili, Animeflix, Dark, OLED, Sakura или устанавливайте приложение.'
  }
};

const LINES: Record<string, string[]> = {
  en: [
    'Hi, I’m Yuki. Pick a card, press play, and I’ll remember where you stopped.',
    'Press S or / anytime to jump straight to search, Arrow keys for cards, and Esc to close popups.',
    'Connect AniList in My List to pull Watching, Rewatching, Paused, Dropped & Completed — Favorites sync two ways.',
    'Streams come from third parties and may show ads. Use Brave and Adblock to stay safe.',
    'Connect Discord from the account menu or Settings, and toggle Rich Presence anytime.'
  ],
  pt: [
    'Oi, eu sou a Yuki. Escolha um card, aperte play e eu lembro onde você parou.',
    'Aperte S ou / para buscar na hora, Setas para navegar nos cards e Esc para fechar janelas.',
    'Conecte o AniList em Minha Lista para trazer Assistindo, Reassistindo, Pausado, Dropado e Completado — e sincronizar Favoritos em 2 vias.',
    'As transmissões vêm de terceiros e podem ter anúncios. Use Brave e Adblock para se proteger.',
    'Conecte o Discord no menu de conta ou nas Configurações e ative o Rich Presence quando quiser.'
  ],
  es: [
    'Hola, soy Yuki. Elige una tarjeta, dale play y recordaré dónde te quedaste.',
    'Pulsa S o / para buscar al instante, las Flechas para navegar y Esc para cerrar modales.',
    'Conecta AniList en Mi Lista para importar tus listas y sincronizar tus Favoritos en dos vías.',
    'Los streams vienen de terceros y pueden mostrar anuncios. Usa Brave y Adblock para protegerte.',
    'Conecta Discord desde el menú de cuenta o Ajustes y activa Rich Presence cuando quieras.'
  ],
  fr: [
    'Salut, moi c’est Yuki. Choisissez une carte, appuyez sur lecture et je retiendrai où vous en étiez.',
    'Appuyez sur S ou / pour rechercher, les Flèches pour naviguer et Esc pour fermer les fenêtres.',
    'Connectez AniList dans Ma Liste pour synchroniser vos listes et vos Favoris dans les deux sens.',
    'Les streams viennent de tiers et peuvent afficher des pubs. Utilisez Brave et Adblock pour rester protégé.',
    'Connectez Discord depuis le menu ou les Paramètres et activez le Rich Presence.'
  ],
  zh: [
    '嗨，我是 Yuki。选一张卡片，按下播放，我会记住你停在哪里。',
    '随时按 S 或 / 快速搜索，用方向键浏览卡片，按 Esc 关闭弹窗。',
    '在“我的列表”连接 AniList，即可同步所有观看状态列表与双向收藏。',
    '视频流来自第三方，可能会显示广告。建议使用 Brave 与 Adblock 保护自己。',
    '可在账号菜单或设置连接 Discord，并随时开启或关闭 Rich Presence 状态。'
  ],
  hi: [
    'नमस्ते, मैं Yuki हूँ। एक कार्ड चुनें, play दबाएं और मैं याद रखूंगी कि आप कहाँ रुके थे।',
    'तुरंत खोजने के लिए S या / दबाएं, कार्ड्स के लिए तीर कुंजियाँ और बंद करने के लिए Esc।',
    'अपनी सभी सूचियाँ और Favorites दो-तरफ़ा सिंक करने के लिए मेरी सूची में AniList कनेक्ट करें।',
    'streams तीसरे पक्ष से आते हैं। सुरक्षित रहने के लिए Brave और Adblock का उपयोग करें।',
    'अकाउंट मेनू या सेटिंग्स से Discord कनेक्ट करें और चाहें तो Rich Presence चालू करें।'
  ],
  ar: [
    'مرحبًا، أنا Yuki. اختر بطاقة واضغط تشغيل وسأتذكر أين توقفت.',
    'اضغط S أو / للبحث الفوري، والأسهم للتنقل بين البطاقات، و Esc لإغلاق النوافذ.',
    'اربط AniList في قائمتي لمزامنة قوائمك والمفضلة في الاتجاهين.',
    'البثوث من أطراف ثالثة وقد تعرض إعلانات. استخدم Brave و Adblock للبقاء آمنًا.',
    'اربط Discord من قائمة الحساب أو الإعدادات وفعّل Rich Presence وقتما تشاء.'
  ],
  bn: [
    'হাই, আমি Yuki। একটি কার্ড বেছে নিন, play চাপুন এবং আমি মনে রাখব কোথায় থেমেছিলেন।',
    'যেকোনো সময় খুঁজতে S বা / চাপুন, কার্ড ঘোরাতে তীর কী এবং বন্ধ করতে Esc চাপুন।',
    'সব তালিকা ও Favorites দুই-দিকে সিঙ্ক করতে আমার তালিকায় AniList সংযুক্ত করুন।',
    'স্ট্রিম তৃতীয় পক্ষ থেকে আসে। নিরাপদ থাকতে Brave ও Adblock ব্যবহার করুন।',
    'অ্যাকাউন্ট মেনু বা সেটিংস থেকে Discord যুক্ত করুন এবং ইচ্ছামতো Rich Presence চালু করুন।'
  ],
  de: [
    'Hallo, ich bin Yuki. Wähle eine Karte, drücke Play und ich merke mir, wo du aufgehört hast.',
    'Drücke S oder / für die Schnellsuche, Pfeiltasten für Karten und Esc zum Schließen.',
    'Verbinde AniList in Meine Liste für Zwei-Wege-Sync deiner Watchlists und Favoriten.',
    'Streams stammen von Drittanbietern. Nutze Brave und Adblock zum Schutz.',
    'Verbinde Discord über das Kontomenü oder Einstellungen und schalte Rich Presence ein.'
  ],
  ja: [
    'こんにちは、有希です。作品を選んで再生すれば、続きの場所を覚えておきます。',
    'S や / で即検索、矢印キーでカード移動、Esc でポップアップを閉じられます。',
    'マイリストで AniList を連携すると視聴リストとお気に入りが双方向同期されます。',
    '配信は外部ソースを利用しています。安全のため Brave や広告ブロックを推奨します。',
    '設定またはアカウントメニューから Discord 連携と Rich Presence を切り替えられます。'
  ],
  ko: [
    '안녕, 나는 유키야. 카드를 고르고 재생하면 멈춘 곳을 기억해 둘게.',
    'S 또는 / 로 바로 검색하고 화살표 키로 이동, Esc 로 창을 닫을 수 있어요.',
    '내 목록에서 AniList를 연결하면 시청 목록과 즐겨찾기가 양방향 동기화됩니다.',
    '스트림은 외부 제공처를 사용합니다. 안전을 위해 Brave와 광고 차단을 권장해요.',
    '계정 메뉴 또는 설정에서 Discord 로그인과 Rich Presence를 켜고 끌 수 있어요.'
  ],
  ru: [
    'Привет, я Юки. Выбери аниме и нажми play — я запомню, где ты остановился.',
    'Нажми S или / для поиска, стрелки для карточек и Esc для закрытия окон.',
    'Подключи AniList в «Моём списке» для двусторонней синхронизации списков и избранного.',
    'Видеопотоки идут от сторонних источников. Используйте Brave и Adblock для защиты.',
    'Подключай Discord в меню аккаунта или Настройках и управляй Rich Presence.'
  ]
};

const GENRE_REACTIONS: Record<string, Record<string, string>> = {
  en: {
    Action: 'High-energy action! Try Cinema Mode (L) and HLS Theater for crisp fights.',
    Romance: 'A romance pick… quiet lighting and zero ads make the mood way better.',
    Horror: 'Horror night? Lower the room brightness with L in the player if you dare.',
    Comedy: 'Great comedy pick — perfect for a relaxed marathon without pop-ups.',
    'Sci-Fi': 'Sci-Fi data loaded. My interface systems approve this choice.',
    Fantasy: 'Entering a new fantasy arc — don’t forget to check the Watch Order tab!',
    'Slice of Life': 'Cozy Slice of Life vibes. Grab a warm drink and press play.',
    Mystery: 'Mystery detected. Pay close attention — no spoilers in the database.'
  },
  pt: {
    Action: 'Ação pesada! Experimente o Modo Cinema (tecla L) e o player HLS nas lutas.',
    Romance: 'Um bom romance… apague as luzes no player (L) para entrar no clima!',
    Horror: 'Sessão de terror? Ative o Modo Cinema no player se tiver coragem.',
    Comedy: 'Comédia escolhida — perfeita para maratonar sem pop-ups usando Brave ou Adblock.',
    'Sci-Fi': 'Dados de Ficção Científica carregados. Meus sistemas aprovam essa escolha.',
    Fantasy: 'Hora de isekai/fantasia! Dê uma olhada na aba Ordem Cronológica ali embaixo.',
    'Slice of Life': 'Clima tranquilo de Slice of Life. Pegue um café ou chá e dê o play.',
    Mystery: 'Mistério detectado. Sem spoilers no catálogo — boa investigação!'
  },
  es: {
    Action: '¡Pura acción! Prueba el Modo Cine (tecla L) para disfrutar las peleas.',
    Romance: 'Buen romance… apaga las luces del reproductor con L para mejor ambiente.',
    Horror: '¿Noche de terror? Activa el Modo Cine si te atreves.',
    Comedy: 'Comedia ideal para maratonear sin anuncios con Brave o Adblock.',
    'Sci-Fi': 'Datos de Ciencia Ficción cargados. Mis sistemas aprueban esta elección.',
    Fantasy: '¡Fantasía detectada! Revisa la pestaña Orden Cronológico para no perderte.',
    'Slice of Life': 'Ambiente tranquilo de Slice of Life. Prepara algo caliente y dale play.',
    Mystery: 'Misterio detectado. Cero spoilers en mi base de datos.'
  },
  fr: {
    Action: 'Action intense ! Testez le Mode Cinéma (touche L) pendant les combats.',
    Romance: 'Une belle romance… baissez la lumière du lecteur avec L.',
    Horror: 'Soirée horreur ? Activez le Mode Cinéma si vous osez.',
    Comedy: 'Parfait pour rire tranquille sans pop-ups avec Brave ou Adblock.',
    'Sci-Fi': 'Données Sci-Fi chargées. Choix validé par mes capteurs.',
    Fantasy: 'Univers Fantasy ! Jetez un œil à l’onglet Ordre de visionnage.',
    'Slice of Life': 'Ambiance calme Slice of Life. Installez-vous bien.',
    Mystery: 'Mystère en cours. Aucun spoiler dans la base de données.'
  },
  de: {
    Action: 'Volle Action! Probier den Kino-Modus (Taste L) bei den Kämpfen.',
    Romance: 'Romantik gewählt… dimme das Licht mit Taste L für bessere Stimmung.',
    Horror: 'Horror-Abend? Schalte das Licht im Player aus, wenn du dich traust.',
    Comedy: 'Perfekte Komödie für entspanntes Schauen ohne Werbung.',
    'Sci-Fi': 'Sci-Fi-Daten geladen. Meine Systeme stimmen dieser Wahl zu.',
    Fantasy: 'Fantasy-Abenteuer! Schau auch in den Tab Reihenfolge.',
    'Slice of Life': 'Gemütlicher Slice of Life. Mach es dir bequem.',
    Mystery: 'Mystery erkannt. Keine Spoiler in meiner Datenbank!'
  },
  ja: {
    Action: '熱いアクション作品ですね。シアターモード（Lキー）での視聴がおすすめです。',
    Romance: '恋愛ジャンル…Lキーで背景を暗くするとより集中できます。',
    Horror: 'ホラー視聴ですか？照明を落とすなら覚悟してください。',
    Comedy: '気楽に楽しめるコメディです。Brave や広告ブロックで快適にどうぞ。',
    'Sci-Fi': 'SFデータを解析完了。私のシステムも高く評価しています。',
    Fantasy: 'ファンタジー世界ですね。シリーズ視聴順タブも確認してみてください。',
    'Slice of Life': '穏やかな日常系です。温かい飲み物と一緒にどうぞ。',
    Mystery: 'ミステリー作品を検出。データベースにネタバレはありません。'
  },
  ko: {
    Action: '박진감 넘치는 액션! 플레이어에서 영화관 모드(L)를 켜보세요.',
    Romance: '로맨스 작품이네요… 조명을 낮추면 몰입감이 훨씬 좋아요.',
    Horror: '공포 장르네요… 담력이 있다면 영화관 모드를 켜보세요.',
    Comedy: '가볍게 즐기기 좋은 코미디! Brave나 광고 차단과 함께 쾌적하게 보세요.',
    'Sci-Fi': 'SF 데이터 로드 완료. 제 시스템도 이 선택을 승인합니다.',
    Fantasy: '판타지 세계관! 아래 시청 순서 탭에서 시리즈 순서를 확인해 보세요.',
    'Slice of Life': '잔잔한 일상물 분위기네요. 편하게 재생하세요.',
    Mystery: '미스터리 감지됨. 스포일러 없이 추리를 즐겨보세요.'
  },
  ru: {
    Action: 'Мощный экшен! Попробуйте режим кинотеатра (клавиша L).',
    Romance: 'Романтика… приглушите свет в плеере клавишей L для атмосферы.',
    Horror: 'Вечер хоррора? Отключайте свет в плеере, если осмелитесь.',
    Comedy: 'Отличная комедия — идеально с Brave или Adblock без всплывающих окон.',
    'Sci-Fi': 'Данные научной фантастики загружены. Система одобряет выбор.',
    Fantasy: 'Фэнтези-приключение! Проверьте вкладку «Порядок просмотра».',
    'Slice of Life': 'Уютная повседневность. Заварите чай и нажимайте Play.',
    Mystery: 'Обнаружен детектив. Никаких спойлеров в моей базе.'
  },
  zh: {
    Action: '高燃动作番！看打戏时试试影院熄灯模式（L 键）。',
    Romance: '恋爱题材…在播放器按 L 键关灯更有氛围。',
    Horror: '恐怖之夜？有胆量的话试试影院熄灯模式。',
    Comedy: '轻松喜剧最适合连看，配合 Brave 或拦截插件更清爽。',
    'Sci-Fi': '科幻数据读取完成，我的系统认可这个选择。',
    Fantasy: '奇幻异世界！别忘了看下方的“观看顺序”标签页。',
    'Slice of Life': '治愈日常风，端杯热茶按下播放吧。',
    Mystery: '检测到悬疑推理。数据库已屏蔽剧透。'
  },
  hi: {
    Action: 'ज़बरदस्त एक्शन! फाइट्स के लिए प्लेयर में सिनेमा मोड (L) आज़माएँ।',
    Romance: 'रोमांस चुना है… बेहतर माहौल के लिए L से लाइट कम करें।',
    Horror: 'हॉरर नाइट? हिम्मत हो तो सिनेमा मोड ऑन करें।',
    Comedy: 'मज़ेदार कॉमेडी — बिना पॉप-अप्स देखने के लिए Brave इस्तेमाल करें।',
    'Sci-Fi': 'Sci-Fi डेटा लोड हो गया। मेरा सिस्टम इसे मंज़ूरी देता है।',
    Fantasy: 'फैंटेसी सफ़र! नीचे वॉच ऑर्डर टैब जरूर देखें।',
    'Slice of Life': 'सुकून भरा Slice of Life। आराम से प्ले दबाएँ।',
    Mystery: 'मिस्ट्री डिटेक्ट हुई। डेटाबेस में कोई स्पॉइलर नहीं है।'
  },
  ar: {
    Action: 'أكشن حماسي! جرّب وضع السينما (مفتاح L) أثناء القتالات.',
    Romance: 'اختيار رومانسي… خفّض الإضاءة في المشغل عبر L لأجواء أهدأ.',
    Horror: 'ليلة رعب؟ شغّل وضع السينما إن كنت تجرؤ.',
    Comedy: 'كوميديا رائعة — استمتع بها بلا نوافذ منبثقة مع Brave أو Adblock.',
    'Sci-Fi': 'تم تحميل بيانات الخيال العلمي. أنظمتي توافق على هذا الاختيار.',
    Fantasy: 'عالم فانتازيا! تفقد تبويب ترتيب المشاهدة بالأسفل.',
    'Slice of Life': 'أجواء شريحة من الحياة هادئة. اضغط تشغيل واسترخِ.',
    Mystery: 'تم رصد غموض. لا توجد أي حروق في قاعدة البيانات.'
  },
  bn: {
    Action: 'দারুণ অ্যাকশন! ফাইট সিনের জন্য প্লেয়ারে সিনেমা মোড (L) ব্যবহার করুন।',
    Romance: 'রোমান্স পছন্দ… L চেপে আলো কমিয়ে নিলে পরিবেশ আরও ভালো লাগে।',
    Horror: 'হহরর রাত? সাহস থাকলে সিনেমা মোড চালু করুন।',
    Comedy: 'মজার কমেডি — অ্যাড ছাড়া দেখতে Brave বা Adblock ব্যবহার করুন।',
    'Sci-Fi': 'সাই-ফাই ডেটা লোড হয়েছে। আমার সিস্টেম এটি পছন্দ করেছে।',
    Fantasy: 'ফ্যান্টাসি জগৎ! নিচের দেখার ক্রম ট্যাবটি দেখে নিতে পারেন।',
    'Slice of Life': 'শান্ত Slice of Life ভাইব। আরাম করে প্লে চাপুন।',
    Mystery: 'রহস্য শনাক্ত হয়েছে। ডেটাবেসে কোনো স্পয়লার নেই।'
  }
};

export function Mascot() {
  const locale = useLocale();
  const t = useTranslations('mascot');
  const ti = useTranslations('install');
  const pathname = usePathname();
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
  const { isInstallable, isInstalled, install } = usePWAInstall();

  const [bubbleOpen, setBubbleOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [idx, setIdx] = useState(0);
  const [loading, setLoading] = useState(false);
  const [imgOk, setImgOk] = useState(true);
  const [showTop, setShowTop] = useState(false);
  const [animeGenres, setAnimeGenres] = useState<string[]>([]);
  const [yukiStyle, setYukiStyle] = useState<YukiStyle>('classic');

  const pageCtx = detectContext(pathname);
  const lines = useMemo(() => {
    const base = LINES[locale] || LINES.en;
    const genreDict = GENRE_REACTIONS[locale] || GENRE_REACTIONS.en;
    const matchedGenre = animeGenres.find((g) => Boolean(genreDict[g]));
    const genreTip = matchedGenre ? genreDict[matchedGenre] : null;
    const ctxTip = CONTEXT_TIPS[locale]?.[pageCtx] ?? CONTEXT_TIPS.en?.[pageCtx];
    if (genreTip && ctxTip) return [genreTip, ctxTip, ...base];
    if (genreTip) return [genreTip, ...base];
    return ctxTip ? [ctxTip, ...base] : base;
  }, [locale, pageCtx, animeGenres]);

  useEffect(() => {
    setIdx(0);
  }, [pageCtx, animeGenres]);

  useEffect(() => {
    const dev = localStorage.getItem('loft_device');
    const isSmallOrTv = window.innerWidth < 768 || dev === 'tv';
    const savedBubble = localStorage.getItem('loft_mascot_min');
    const savedHidden = localStorage.getItem('loft_mascot_hidden') === '1';
    const savedStyle = localStorage.getItem('loft_yuki_style') as YukiStyle | null;
    if (savedStyle === 'visor' || savedStyle === 'cat' || savedStyle === 'scarf') {
      setYukiStyle(savedStyle);
    }
    setHidden(savedHidden);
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
    function onYukiStyle(e: Event) {
      const next = (e as CustomEvent<YukiStyle>).detail;
      if (next === 'classic' || next === 'visor' || next === 'cat' || next === 'scarf') {
        setYukiStyle(next);
      }
    }
    function onToggleYuki() {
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

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('loft:escape', onEscape);
    window.addEventListener('loft:toggle-yuki', onToggleYuki);
    window.addEventListener('loft:anime-context', onAnimeContext);
    window.addEventListener('loft:yuki-style', onYukiStyle);
    onScroll();

    return () => {
      clearInterval(timer);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('loft:escape', onEscape);
      window.removeEventListener('loft:toggle-yuki', onToggleYuki);
      window.removeEventListener('loft:anime-context', onAnimeContext);
      window.removeEventListener('loft:yuki-style', onYukiStyle);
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

  async function recommend() {
    setLoading(true);
    try {
      const nsfw = document.cookie.includes('loft_nsfw=1');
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
      {/* Floating Back-to-Top button (desktop/tablet only so mobile stays clean) */}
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
            className="fixed bottom-4 start-4 z-40 hidden h-11 w-11 place-items-center rounded-2xl border border-line/25 bg-surface/85 text-text shadow-xl backdrop-blur-xl transition-colors hover:border-accent-hi hover:bg-accent hover:text-white md:grid"
          >
            <ArrowUp className="h-4 w-4" aria-hidden="true" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Corner Chibi Yuki Nagato Companion */}
      <aside className="pointer-events-none fixed bottom-[calc(var(--tab-h,0px)+8px+env(safe-area-inset-bottom))] end-2.5 z-30 flex max-w-[min(310px,calc(100vw-20px))] flex-col items-end gap-1.5 sm:end-5">
        <AnimatePresence>
          {!hidden && bubbleOpen && (
            <motion.div
              key="yuki-bubble"
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.94 }}
              animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              className="mascot-bubble pointer-events-auto relative flex flex-col gap-2.5 rounded-2xl border border-line/25 bg-surface/94 p-3.5 text-text shadow-[0_18px_48px_rgba(0,0,0,0.52)] backdrop-blur-xl"
            >
              <div className="flex items-center justify-between gap-2">
                <strong className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-accent-hi">
                  <span>Yuki Nagato</span>
                </strong>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setIdx((i) => i + 1)}
                    className="grid h-7 w-7 place-items-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-text"
                    aria-label={t('nextTip')}
                    title={t('nextTip')}
                  >
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={toggleBubble}
                    className="grid h-7 w-7 place-items-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-text"
                    aria-label={t('minimize')}
                    title={t('minimize')}
                  >
                    <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleHidden(true)}
                    className="grid h-7 w-7 place-items-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-text"
                    aria-label={t('hideYuki')}
                    title={t('hideYuki')}
                  >
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <motion.p
                key={loading ? 'thinking' : `${pageCtx}-${idx % lines.length}`}
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className="text-xs leading-relaxed text-text/90 sm:text-sm"
              >
                {loading ? t('thinking') : renderLine(lines[idx % lines.length])}
              </motion.p>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={recommend}
                  disabled={loading}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-accent px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-accent-hi disabled:opacity-50"
                >
                  <Sparkles className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>{loading ? t('thinking') : t('recommend')}</span>
                </button>
                {isInstallable && !isInstalled && (
                  <button
                    type="button"
                    onClick={install}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-raised px-2.5 py-1 text-xs font-semibold text-accent-hi transition-colors hover:bg-card"
                  >
                    <Download className="h-3 w-3" aria-hidden="true" />
                    {ti('prompt')}
                  </button>
                )}
                <a
                  href="https://discord.gg/3qeKkseWSs"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[34px] items-center rounded-xl bg-raised px-2.5 py-1 text-xs font-semibold transition-colors hover:bg-card"
                >
                  Discord
                </a>
              </div>

              <p className="border-t border-line/15 pt-1.5 text-[10px] font-medium text-muted">
                {t('shortcuts')}
              </p>

              {/* Speech bubble pointer arrow toward chibi Yuki */}
              <span
                aria-hidden="true"
                className="absolute -bottom-2 end-7 h-4 w-4 rotate-45 border-b border-e border-line/25 bg-surface/95"
              />
            </motion.div>
          )}
        </AnimatePresence>

        {hidden ? (
          <button
            type="button"
            onClick={() => toggleHidden(false)}
            aria-label={t('showYuki')}
            title={t('showYuki')}
            className="pointer-events-auto grid h-10 w-10 place-items-center rounded-xl border border-line/25 bg-surface/90 text-accent-hi shadow-lg backdrop-blur-xl transition-transform hover:scale-105"
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : (
          <motion.button
            type="button"
            onClick={toggleBubble}
            aria-label="Yuki Nagato"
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
            className="pointer-events-auto relative flex items-end justify-center rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
          >
            {imgOk ? (
              <span className="relative inline-flex items-end justify-center">
                {yukiStyle === 'cat' && (
                  <svg
                    viewBox="0 0 80 30"
                    className="pointer-events-none absolute -top-3 left-1/2 z-10 w-11 -translate-x-1/2 drop-shadow sm:w-14"
                    aria-hidden="true"
                  >
                    <path d="M12 28 L20 4 L34 22 Z" fill="#1e1b4b" stroke="#818cf8" strokeWidth="2.5" strokeLinejoin="round" />
                    <path d="M18 23 L22 11 L29 21 Z" fill="#f472b6" />
                    <path d="M68 28 L60 4 L46 22 Z" fill="#1e1b4b" stroke="#818cf8" strokeWidth="2.5" strokeLinejoin="round" />
                    <path d="M62 23 L58 11 L51 21 Z" fill="#f472b6" />
                  </svg>
                )}
                {yukiStyle === 'visor' && (
                  <svg
                    viewBox="0 0 80 24"
                    className="pointer-events-none absolute top-[28%] left-1/2 z-10 w-9 -translate-x-1/2 drop-shadow-[0_0_8px_rgba(56,203,248,0.85)] sm:w-12"
                    aria-hidden="true"
                  >
                    <rect x="8" y="6" width="27" height="11" rx="3" fill="rgba(56,203,248,0.35)" stroke="#38cbf8" strokeWidth="2.2" />
                    <rect x="45" y="6" width="27" height="11" rx="3" fill="rgba(56,203,248,0.35)" stroke="#38cbf8" strokeWidth="2.2" />
                    <path d="M35 11 H45" stroke="#38cbf8" strokeWidth="2.5" />
                  </svg>
                )}
                {yukiStyle === 'scarf' && (
                  <svg
                    viewBox="0 0 80 30"
                    className="pointer-events-none absolute bottom-[24%] left-1/2 z-10 w-9 -translate-x-1/2 drop-shadow sm:w-12"
                    aria-hidden="true"
                  >
                    <path d="M18 8 Q40 16 62 8 L58 18 Q40 24 22 18 Z" fill="#e11d48" stroke="#fda4af" strokeWidth="1.5" />
                    <path d="M46 16 L58 28 L44 28 Z" fill="#be123c" />
                  </svg>
                )}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/assets/yuki-chibi.png"
                  alt="Yuki Nagato"
                  className={`w-auto select-none object-contain drop-shadow-[0_10px_20px_rgba(0,0,0,0.65)] transition-all duration-300 ${
                    bubbleOpen ? 'h-20 sm:h-24' : 'h-14 sm:h-20'
                  }`}
                  onError={() => setImgOk(false)}
                />
              </span>
            ) : (
              <span className="grid h-11 w-11 place-items-center rounded-full border border-accent-hi bg-accent text-white shadow-lg">
                <BookOpen className="h-5 w-5" aria-hidden="true" />
              </span>
            )}
          </motion.button>
        )}
      </aside>
    </>
  );
}