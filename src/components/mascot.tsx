'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowUp, BookOpen, ChevronRight, Download, EyeOff, Minus } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { usePathname, useRouter } from '@/i18n/navigation';
import { usePWAInstall } from '@/hooks/use-pwa-install';

const LINES: Record<string, string[]> = {
  en: [
    'Hi, I’m Yuki. Pick a card, press play, and I’ll remember where you stopped.',
    'Connect AniList in My List to pull Watching, Rewatching, Paused, Dropped & Completed — Favorites sync two ways.',
    'Check the Simulcast Schedule page to see upcoming episodes in your local time.',
    'Streams come from third parties and may show ads. Use Brave and Adblock to stay safe.',
    'You can also connect GitHub or Discord from the account menu or Settings.',
    'Press / to search from anywhere, or switch themes including Sakura Dusk.'
  ],
  pt: [
    'Oi, eu sou a Yuki. Escolha um card, aperte play e eu lembro onde você parou.',
    'Conecte o AniList em Minha Lista para trazer Assistindo, Reassistindo, Pausado, Dropado e Completado — e sincronizar Favoritos em 2 vias.',
    'Veja a Agenda Semanal para conferir os próximos lançamentos no seu fuso horário.',
    'As transmissões vêm de terceiros e podem ter anúncios. Use Brave e Adblock para se proteger.',
    'Você também pode conectar GitHub ou Discord no menu de conta ou nas Configurações.',
    'Aperte / para buscar de qualquer lugar, ou troque o tema para OLED ou Sakura.'
  ],
  es: [
    'Hola, soy Yuki. Elige una tarjeta, dale play y recordaré dónde te quedaste.',
    'Conecta AniList en Mi Lista para importar tus listas y sincronizar tus Favoritos en dos vías.',
    'Visita la Agenda Semanal para ver los próximos estrenos en tu horario local.',
    'Los streams vienen de terceros y pueden mostrar anuncios. Usa Brave y Adblock para protegerte.',
    'También puedes conectar GitHub o Discord desde el menú de cuenta o Ajustes.',
    'Pulsa / para buscar desde cualquier lugar, o prueba el tema Sakura.'
  ],
  fr: [
    'Salut, moi c’est Yuki. Choisissez une carte, appuyez sur lecture et je retiendrai où vous en étiez.',
    'Connectez AniList dans Ma Liste pour synchroniser vos listes et vos Favoris dans les deux sens.',
    'Consultez le Calendrier pour voir les prochains épisodes à votre heure locale.',
    'Les streams viennent de tiers et peuvent afficher des pubs. Utilisez Brave et Adblock pour rester protégé.',
    'Vous pouvez aussi connecter GitHub ou Discord depuis le menu ou les Paramètres.',
    'Appuyez sur / pour rechercher partout, ou essayez le thème Sakura.'
  ],
  zh: [
    '嗨，我是 Yuki。选一张卡片，按下播放，我会记住你停在哪里。',
    '在“我的列表”连接 AniList，即可同步所有观看状态列表与双向收藏。',
    '前往“放送时间表”查看本地时区的最新连载更新。',
    '视频流来自第三方，可能会显示广告。建议使用 Brave 与 Adblock 保护自己。',
    '也可以在账号菜单或设置中连接 GitHub 或 Discord。',
    '按 / 可随时搜索，还可以在设置切换 Sakura 樱花主题。'
  ],
  hi: [
    'नमस्ते, मैं Yuki हूँ। एक कार्ड चुनें, play दबाएं और मैं याद रखूंगी कि आप कहाँ रुके थे।',
    'अपनी सभी सूचियाँ और Favorites दो-तरफ़ा सिंक करने के लिए मेरी सूची में AniList कनेक्ट करें।',
    'अपने स्थानीय समय में आगामी एपिसोड देखने के लिए साप्ताहिक शेड्यूल देखें।',
    'streams तीसरे पक्ष से आते हैं। सुरक्षित रहने के लिए Brave और Adblock का उपयोग करें।',
    'आप अकाउंट मेनू या सेटिंग्स से GitHub या Discord भी कनेक्ट कर सकते हैं।',
    'कहीं से भी खोजने के लिए / दबाएं या Sakura थीम आज़माएं।'
  ],
  ar: [
    'مرحبًا، أنا Yuki. اختر بطاقة واضغط تشغيل وسأتذكر أين توقفت.',
    'اربط AniList في قائمتي لمزامنة قوائمك والمفضلة في الاتجاهين.',
    'تحقق من جدول البث الأسبوعي لمعرفة مواعيد الحلقات القادمة بتوقيتك.',
    'البثوث من أطراف ثالثة وقد تعرض إعلانات. استخدم Brave و Adblock للبقاء آمنًا.',
    'يمكنك أيضًا ربط GitHub أو Discord من قائمة الحساب أو الإعدادات.',
    'اضغط / للبحث من أي مكان، أو جرّب سمة Sakura.'
  ],
  bn: [
    'হাই, আমি Yuki। একটি কার্ড বেছে নিন, play চাপুন এবং আমি মনে রাখব কোথায় থেমেছিলেন।',
    'সব তালিকা ও Favorites দুই-দিকে সিঙ্ক করতে আমার তালিকায় AniList সংযুক্ত করুন।',
    'আপনার স্থানীয় সময়ে পরবর্তী পর্ব দেখতে সাপ্তাহিক সময়সূচি দেখুন।',
    'স্ট্রিম তৃতীয় পক্ষ থেকে আসে। নিরাপদ থাকতে Brave ও Adblock ব্যবহার করুন।',
    'অ্যাকাউন্ট মেনু বা সেটিংস থেকে GitHub অথবা Discord সংযুক্ত করতে পারেন।',
    'যেকোনো জায়গা থেকে খুঁজতে / চাপুন অথবা Sakura থিম ব্যবহার করুন।'
  ]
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

  useEffect(() => {
    const dev = localStorage.getItem('loft_device');
    const isSmallOrTv = window.innerWidth < 768 || dev === 'tv';
    const savedBubble = localStorage.getItem('loft_mascot_min');
    const savedHidden = localStorage.getItem('loft_mascot_hidden') === '1';
    setHidden(savedHidden);
    // Open bubble automatically on desktop unless minimized; compact on mobile
    setBubbleOpen(savedBubble !== null ? savedBubble === '0' : !isSmallOrTv);

    const timer = setInterval(() => {
      setIdx((i) => i + 1);
    }, 18000);

    function onScroll() {
      setShowTop(window.scrollY > 480);
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    return () => {
      clearInterval(timer);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  if (pathname.startsWith('/watch')) return null;

  const lines = LINES[locale] || LINES.en;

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
      {/* Floating Back-to-Top button on opposite side */}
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
            className="fixed bottom-[calc(var(--tab-h,0px)+16px+env(safe-area-inset-bottom))] start-4 z-40 grid h-11 w-11 place-items-center rounded-2xl border border-line/25 bg-surface/85 text-text shadow-xl backdrop-blur-xl transition-colors hover:border-accent-hi hover:bg-accent hover:text-white"
          >
            <ArrowUp className="h-4 w-4" aria-hidden="true" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Corner Chibi Yuki Nagato Companion */}
      <aside className="pointer-events-none fixed bottom-[calc(var(--tab-h,0px)+10px+env(safe-area-inset-bottom))] end-3 z-40 flex max-w-[min(320px,calc(100vw-24px))] flex-col items-end gap-1.5 sm:end-5">
        <AnimatePresence>
          {!hidden && bubbleOpen && (
            <motion.div
              key="yuki-bubble"
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.94 }}
              animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              className="mascot-bubble pointer-events-auto relative flex flex-col gap-2.5 rounded-2xl border border-line/25 bg-surface/92 p-3.5 text-text shadow-[0_18px_48px_rgba(0,0,0,0.5)] backdrop-blur-xl"
            >
              <div className="flex items-center justify-between gap-2">
                <strong className="text-xs font-bold tracking-wide text-accent-hi">Yuki Nagato</strong>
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
                key={idx % lines.length}
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22 }}
                className="text-xs leading-relaxed text-text/90 sm:text-sm"
              >
                {renderLine(lines[idx % lines.length])}
              </motion.p>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={recommend}
                  disabled={loading}
                  className="min-h-[34px] rounded-xl bg-accent px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-accent-hi disabled:opacity-50"
                >
                  {loading ? '…' : t('recommend')}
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
                <a
                  href="https://github.com/iam0din6-art/AnimeLoft"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[34px] items-center rounded-xl bg-raised px-2.5 py-1 text-xs font-semibold transition-colors hover:bg-card"
                >
                  GitHub
                </a>
              </div>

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
            className="pointer-events-auto grid h-11 w-11 place-items-center rounded-2xl border border-line/25 bg-surface/90 text-accent-hi shadow-lg backdrop-blur-xl transition-transform hover:scale-105"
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
                : { y: [0, -4, 0] }
            }
            transition={
              prefersReducedMotion
                ? undefined
                : { duration: 3.4, repeat: Infinity, ease: 'easeInOut' }
            }
            whileHover={prefersReducedMotion ? undefined : { scale: 1.07 }}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
            className="pointer-events-auto relative flex items-end justify-center focus-visible:outline-none"
          >
            {imgOk ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src="/assets/yuki-chibi.png"
                alt="Yuki Nagato"
                className={`w-auto select-none object-contain drop-shadow-[0_10px_20px_rgba(0,0,0,0.65)] transition-all duration-300 ${
                  bubbleOpen ? 'h-24 sm:h-28' : 'h-20 sm:h-24'
                }`}
                onError={() => setImgOk(false)}
              />
            ) : (
              <span className="grid h-12 w-12 place-items-center rounded-full border border-accent-hi bg-accent text-white shadow-lg">
                <BookOpen className="h-5 w-5" aria-hidden="true" />
              </span>
            )}
          </motion.button>
        )}
      </aside>
    </>
  );
}