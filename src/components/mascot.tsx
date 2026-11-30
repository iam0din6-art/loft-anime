'use client';

import { useEffect, useState } from 'react';
import { BookOpen, Minus } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { usePathname, useRouter } from '@/i18n/navigation';

const LINES: Record<string, string[]> = {
  en: [
    'Hi, I’m Yuki. Pick a card, press play, and I’ll remember where you stopped.',
    'Anime Loft is non-profit and open source — no ads, no paywall, just the community.',
    'Streams come from third parties and may show ads. Use Brave and Adblock to stay safe.',
    'Connect GitHub in My List to keep your favorites synced across devices.',
    'Press / to search from anywhere.',
    'If a video stays black, you can switch servers anytime in the player.'
  ],
  pt: [
    'Oi, eu sou a Yuki. Escolha um card, aperte play e eu lembro onde você parou.',
    'O Anime Loft é sem fins lucrativos e open source — sem anúncios, sem paywall, só a comunidade.',
    'As transmissões vêm de terceiros e podem ter anúncios. Use Brave e Adblock para se proteger.',
    'Conecte o GitHub em Minha Lista para sincronizar sua biblioteca em qualquer dispositivo.',
    'Aperte / para buscar de qualquer lugar.',
    'Se um servidor falhar, você pode trocar de servidor direto no player.'
  ],
  es: [
    'Hola, soy Yuki. Elige una tarjeta, dale play y recordaré dónde te quedaste.',
    'Anime Loft es sin fines de lucro y de código abierto: sin anuncios, sin paywall, solo la comunidad.',
    'Los streams vienen de terceros y pueden mostrar anuncios. Usa Brave y Adblock para protegerte.',
    'Conecta GitHub en Mi Lista para sincronizar tu biblioteca en todos tus dispositivos.',
    'Pulsa / para buscar desde cualquier lugar.',
    'Si un servidor falla, puedes cambiar de servidor directamente en el reproductor.'
  ],
  fr: [
    'Salut, moi c’est Yuki. Choisissez une carte, appuyez sur lecture et je retiendrai où vous en étiez.',
    'Anime Loft est non-profit et open source — sans pub, sans paywall, juste la communauté.',
    'Les streams viennent de tiers et peuvent afficher des pubs. Utilisez Brave et Adblock pour rester protégé.',
    'Connectez GitHub dans Ma Liste pour synchroniser vos favoris sur tous vos appareils.',
    'Appuyez sur / pour rechercher partout.',
    'Si une vidéo ne charge pas, changez de serveur directement dans le lecteur.'
  ],
  zh: [
    '嗨，我是 Yuki。选一张卡片，按下播放，我会记住你停在哪里。',
    'Anime Loft 是非营利且开源的——没有广告、没有付费墙，只有社区。',
    '流来自第三方，可能会显示广告。使用 Brave 和 Adblock 来保护自己。',
    '在“我的列表”连接 GitHub，即可跨设备同步你的收藏库。',
    '按 / 可从任何地方搜索。',
    '如果视频无法加载，可以在播放器中随时切换服务器。'
  ],
  hi: [
    'नमस्ते, मैं Yuki हूँ। एक कार्ड चुनें, play दबाएं और मैं याद रखूंगा कि आप कहाँ रुके थे।',
    'Anime Loft गैर-लाभकारी और ओपन सोर्स है — कोई विज्ञापन नहीं, कोई paywall नहीं, सिर्फ समुदाय।',
    'streams तीसरे पक्ष से आते हैं और विज्ञापन दिखा सकते हैं। सुरक्षित रहने के लिए Brave और Adblock का उपयोग करें।',
    'अपनी लाइब्रेरी सिंक करने के लिए मेरी सूची में GitHub कनेक्ट करें।',
    'कहीं से भी खोजने के लिए / दबाएं।',
    'यदि वीडियो लोड नहीं होता, तो प्लेयर में सर्वर बदलें।'
  ],
  ar: [
    'مرحبًا، أنا Yuki. اختر بطاقة، اضغط تشغيل وسأتذكر أين توقفت.',
    'Anime Loft غير ربحي ومفتوح المصدر — بلا إعلانات، بلا paywall، فقط المجتمع.',
    'البثوث من أطراف ثالثة وقد تعرض إعلانات. استخدم Brave و Adblock للبقاء آمنًا.',
    'اربط حساب GitHub في قائمتي لمزامنة مكتبتك عبر الأجهزة.',
    'اضغط / للبحث من أي مكان.',
    'إذا لم يعمل الخادم، يمكنك تغييره بسهولة داخل المشغل.'
  ],
  bn: [
    'হাই, আমি Yuki। একটি কার্ড বেছে নিন, play চাপুন এবং আমি মনে রাখব কোথায় থেমেছিলেন।',
    'Anime Loft অ-লাভজনক ও ওপেন সোর্স — কোনো বিজ্ঞাপন নেই, কোনো paywall নেই, শুধু সম্প্রদায়।',
    'স্ট্রিম তৃতীয় পক্ষ থেকে আসে এবং বিজ্ঞাপন দেখাতে পারে। নিরাপদ থাকতে Brave ও Adblock ব্যবহার করুন।',
    'ডিভাইস জুড়ে আপনার লাইব্রেরি সিঙ্ক করতে আমার তালিকায় GitHub সংযুক্ত করুন।',
    'যেকোনো জায়গা থেকে খুঁজতে / চাপুন।',
    'ভিডিও লোড না হলে প্লেয়ার থেকেই সার্ভার পরিবর্তন করতে পারেন।'
  ]
};

export function Mascot() {
  const locale = useLocale();
  const t = useTranslations('mascot');
  const pathname = usePathname();
  const router = useRouter();
  const [min, setMin] = useState(true);
  const [idx, setIdx] = useState(0);
  const [loading, setLoading] = useState(false);
  const [imgOk, setImgOk] = useState(true);

  useEffect(() => {
    const dev = localStorage.getItem('loft_device');
    const defaultMin = window.innerWidth < 768 || dev === 'tv';
    const saved = localStorage.getItem('loft_mascot_min');
    setMin(saved !== null ? saved === '1' : defaultMin);
    const timer = setInterval(() => {
      if (!document.querySelector('.mascot-bubble')) return;
      setIdx((i) => i + 1);
    }, 18000);
    return () => clearInterval(timer);
  }, []);

  if (pathname.startsWith('/watch')) return null;

  const lines = LINES[locale] || LINES.en;

  function renderLine(text: string) {
    if (!/brave|adblock/i.test(text)) return text;
    const parts = text.split(/(brave|adblock)/i);
    return parts.map((p, i) => {
      if (/^brave$/i.test(p))
        return (
          <a key={i} href="https://brave.com/download/" target="_blank" rel="noopener noreferrer" className="font-semibold text-accent-hi underline underline-offset-2">
            Brave
          </a>
        );
      if (/^adblock$/i.test(p))
        return (
          <a key={i} href="https://getadblock.com/" target="_blank" rel="noopener noreferrer" className="font-semibold text-accent-hi underline underline-offset-2">
            Adblock
          </a>
        );
      return p;
    });
  }

  function toggle() {
    const next = !min;
    setMin(next);
    localStorage.setItem('loft_mascot_min', next ? '1' : '0');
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
    <aside className="fixed bottom-[calc(var(--tab-h,0px)+16px+env(safe-area-inset-bottom))] end-4 z-40 flex max-w-[min(320px,calc(100vw-32px))] flex-col items-end gap-2">
      {!min && (
        <div className="mascot-bubble relative flex flex-col gap-2 rounded-2xl border border-line/25 bg-surface/92 p-4 text-text shadow-2xl backdrop-blur-xl">
          <button
            type="button"
            onClick={toggle}
            className="absolute top-2 end-2 grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-raised hover:text-text"
            aria-label={t('minimize')}
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <strong className="text-sm">Yuki Nagato</strong>
          <p className="text-sm text-muted">{renderLine(lines[idx % lines.length])}</p>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={recommend}
              disabled={loading}
              className="min-h-[36px] rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white hover:bg-accent-hi disabled:opacity-50"
            >
              {loading ? '…' : t('recommend')}
            </button>
            <a href="https://discord.gg/3qeKkseWSs" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[36px] items-center rounded-lg bg-raised px-3 py-1.5 text-xs font-semibold hover:bg-card">
              Discord
            </a>
            <a href="https://github.com/iam0din6-art/AnimeLoft" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[36px] items-center rounded-lg bg-raised px-3 py-1.5 text-xs font-semibold hover:bg-card">
              GitHub
            </a>
          </div>
        </div>
      )}
      <button
        type="button"
        onClick={toggle}
        aria-label="Yuki"
        aria-expanded={!min}
        className="relative grid h-14 w-14 place-items-center overflow-hidden rounded-full border-2 border-accent-hi bg-accent text-white shadow-[0_8px_24px_rgba(1,147,233,0.45)] transition-transform hover:scale-105"
      >
        {!imgOk && <BookOpen className="pointer-events-none absolute h-6 w-6" aria-hidden="true" />}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/yuki.png"
          alt="Yuki"
          className="h-full w-full object-cover"
          onError={() => setImgOk(false)}
        />
      </button>
    </aside>
  );
}