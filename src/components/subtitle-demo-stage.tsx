'use client';

import { useEffect, useState } from 'react';
import { AudioLines, Captions, Dices, Palette, Play, Shuffle } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import type { SubSize } from './hls-player';

type SubStyle = 'outline' | 'soft' | 'opaque';

const DEMO_ANIME_POOL = [
  { id: 154587, title: 'Frieren: Beyond Journey’s End', ep: 1 },
  { id: 151807, title: 'Solo Leveling', ep: 1 },
  { id: 113415, title: 'Jujutsu Kaisen', ep: 1 },
  { id: 21, title: 'One Piece', ep: 1 },
  { id: 16498, title: 'Attack on Titan', ep: 1 },
  { id: 11757, title: 'Sword Art Online', ep: 1 }
];

const DEMO_SCRIPTS: Record<string, string[]> = {
  pt: [
    '“Você finalmente dominou a técnica do fluxo limpo, sem legendas presas na tela.”',
    '“Áudio limpo, VTT sincronizado em tempo real e troca instantânea entre HLS 1–4.”'
  ],
  en: [
    '“Clean Japanese raw audio—zero burned-in captions overlapping your player.”',
    '“Switch freely between HLS 1–4 presets, verified English/Portuguese dubs, or pure raw mode.”'
  ],
  es: [
    '“Audio japonés limpio sin subtítulos incrustados en el vídeo.”',
    '“Cambia libremente entre HLS 1–4 o activa subtítulos externos VTT al instante.”'
  ],
  ja: [
    '「映像に字幕が焼き付けられていない、高画質なクリーンストリームです。」',
    '「HLS 1〜4 プリセットやVTT外部字幕をワンクリックで切り替えられます。」'
  ]
};

const SUB_SIZE_CLASS: Record<SubSize, string> = {
  sm: 'text-xs sm:text-sm',
  md: 'text-sm sm:text-base',
  lg: 'text-base sm:text-lg',
  xl: 'text-lg sm:text-xl'
};

export function SubtitleDemoStage({ compact = false }: { compact?: boolean }) {
  const locale = useLocale();
  const router = useRouter();
  const t = useTranslations('settings');
  const tp = useTranslations('player');

  const [preset, setPreset] = useState<1 | 2 | 3 | 4>(1);
  const [subStyle, setSubStyle] = useState<SubStyle>('outline');
  const [subSize, setSubSize] = useState<SubSize>('md');
  const [subPos, setSubPos] = useState<'bottom' | 'top'>('bottom');
  const [lineIdx, setLineIdx] = useState(0);
  const [demoIdx, setDemoIdx] = useState(0);

  useEffect(() => {
    const savedStyle = localStorage.getItem('loft_sub_style');
    if (savedStyle === 'outline' || savedStyle === 'soft' || savedStyle === 'opaque') {
      setSubStyle(savedStyle);
    }
    const savedSize = localStorage.getItem('loft_sub_size');
    if (savedSize === 'sm' || savedSize === 'md' || savedSize === 'lg' || savedSize === 'xl') {
      setSubSize(savedSize);
    }
    const savedPos = localStorage.getItem('loft_sub_pos');
    if (savedPos === 'top' || savedPos === 'bottom') {
      setSubPos(savedPos);
    }
    function onSubSizeEvent(e: Event) {
      const next = (e as CustomEvent<SubSize>).detail;
      if (next === 'sm' || next === 'md' || next === 'lg' || next === 'xl') {
        setSubSize(next);
      }
    }
    window.addEventListener('loft:sub-size', onSubSizeEvent);
    const id = setInterval(() => {
      setLineIdx((n) => (n + 1) % 2);
    }, 3600);
    return () => {
      window.removeEventListener('loft:sub-size', onSubSizeEvent);
      clearInterval(id);
    };
  }, []);

  const targetLang = locale === 'en' ? 'pt' : locale.slice(0, 2);
  const activeLines =
    preset === 1 && targetLang === 'pt'
      ? DEMO_SCRIPTS.pt
      : preset === 2
        ? DEMO_SCRIPTS.en
        : DEMO_SCRIPTS[locale.slice(0, 2)] || DEMO_SCRIPTS.en;

  const subsActive = preset === 1 || preset === 3;
  const audioLabel = preset === 2 ? 'MULTI DUB' : 'JA RAW';
  const activeAnime = DEMO_ANIME_POOL[demoIdx];

  function updateStyle(next: SubStyle) {
    setSubStyle(next);
    localStorage.setItem('loft_sub_style', next);
  }

  function updateSize(next: SubSize) {
    setSubSize(next);
    localStorage.setItem('loft_sub_size', next);
    window.dispatchEvent(new CustomEvent('loft:sub-size', { detail: next }));
  }

  function togglePos() {
    const next = subPos === 'bottom' ? 'top' : 'bottom';
    setSubPos(next);
    localStorage.setItem('loft_sub_pos', next);
  }

  function launchRandomAnime() {
    const randomPick = DEMO_ANIME_POOL[Math.floor(Math.random() * DEMO_ANIME_POOL.length)];
    router.push(`/watch/${randomPick.id}?ep=${randomPick.ep}`);
  }

  return (
    <div className="space-y-3 rounded-2xl border border-line/20 bg-card/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-text">
            <Captions className="h-4 w-4 text-accent-hi" aria-hidden="true" />
            <span>{t('subPreviewTitle')}</span>
          </h3>
          <p className="mt-0.5 text-xs text-muted">{t('subPreviewDesc')}</p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDemoIdx((i) => (i + 1) % DEMO_ANIME_POOL.length)}
            title={activeAnime.title}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-line/20 bg-surface px-2.5 py-1 text-xs font-semibold text-muted transition-colors hover:text-text"
          >
            <Shuffle className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
            <span className="max-w-[140px] truncate">{activeAnime.title}</span>
          </button>
          <button
            type="button"
            onClick={launchRandomAnime}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-accent px-3 py-1 text-xs font-bold text-white transition-colors hover:bg-accent-hi"
          >
            <Dices className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('testRandomEpisode')}</span>
          </button>
        </div>
      </div>

      {/* Interactive 16:9 Cinema Stage */}
      <div
        className={`relative w-full overflow-hidden rounded-xl border border-line/25 bg-[#050814] shadow-xl ${
          compact ? 'aspect-[21/9]' : 'aspect-video'
        }`}
      >
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_25%_20%,rgba(56,189,248,0.22),transparent_55%),radial-gradient(ellipse_at_80%_75%,rgba(99,102,241,0.22),transparent_55%)]" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              'linear-gradient(to bottom, transparent 48%, rgba(255,255,255,0.03) 50%, transparent 52%)',
            backgroundSize: '100% 6px'
          }}
        />

        {/* Top Bar Status */}
        <div className="relative z-10 flex items-center justify-between gap-2 px-3.5 pt-3 text-[11px] font-bold">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-black/70 px-2.5 py-1 text-white/90 backdrop-blur-sm">
            <Play className="h-3 w-3 fill-accent-hi text-accent-hi" aria-hidden="true" />
            <span>{activeAnime.title} · EP {activeAnime.ep}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-black/70 px-2.5 py-1 text-accent-hi backdrop-blur-sm">
            <AudioLines className="h-3 w-3" aria-hidden="true" />
            <span>HLS {preset} · {audioLabel}</span>
          </span>
        </div>

        {/* Rendered Subtitle Preview or Pure Raw Indicator */}
        {subsActive ? (
          <div
            className={`pointer-events-none absolute inset-x-4 z-20 flex flex-col items-center text-center transition-all duration-200 ${
              subPos === 'top' ? 'top-12' : 'bottom-4'
            }`}
          >
            <p
              style={
                subStyle === 'outline'
                  ? {
                      textShadow:
                        '0 2px 6px rgba(0,0,0,0.98), 0 0 12px rgba(0,0,0,0.92), 1.5px 1.5px 0 #000, -1.5px -1.5px 0 #000'
                    }
                  : undefined
              }
              className={`max-w-[92%] font-sans font-bold leading-snug text-white ${SUB_SIZE_CLASS[subSize]} ${
                subStyle === 'opaque'
                  ? 'rounded-xl bg-black/95 px-4 py-2 shadow-2xl'
                  : subStyle === 'soft'
                    ? 'rounded-md bg-black/65 px-3.5 py-1 backdrop-blur-[2px]'
                    : 'px-2 py-0.5'
              }`}
            >
              {activeLines[lineIdx]}
            </p>
          </div>
        ) : (
          <div className="pointer-events-none absolute inset-x-4 bottom-4 z-20 flex justify-center">
            <span className="rounded-lg border border-white/15 bg-black/75 px-3 py-1.5 text-[11px] font-semibold text-white/80">
              {t('subPreviewOffBadge')}
            </span>
          </div>
        )}
      </div>

      {/* Controls Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
        <div className="inline-flex flex-wrap overflow-hidden rounded-xl border border-line/20 bg-surface p-0.5">
          {(
            [
              { id: 1 as const, label: `HLS 1 · JP+${locale.toUpperCase()}` },
              { id: 2 as const, label: 'HLS 2 · DUB' },
              { id: 3 as const, label: 'HLS 3 · EN' },
              { id: 4 as const, label: 'HLS 4 · RAW' }
            ]
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPreset(p.id)}
              title={
                p.id === 1
                  ? tp('hlsEnglish', { lang: locale.toUpperCase() })
                  : p.id === 2
                    ? tp('hlsLocaleDub')
                    : p.id === 3
                      ? tp('hlsLocaleSub', { lang: targetLang.toUpperCase() })
                      : tp('hlsRaw1')
              }
              className={`min-h-[30px] rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                preset === p.id ? 'bg-accent text-white' : 'text-muted hover:bg-raised hover:text-text'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['sm', 'md', 'lg', 'xl'] as const).map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => updateSize(sz)}
              className={`min-h-[30px] rounded-lg border px-2 py-1 text-[11px] font-bold uppercase transition-colors ${
                subSize === sz
                  ? 'border-accent-hi bg-accent text-white'
                  : 'border-line/20 bg-surface text-muted hover:text-text'
              }`}
            >
              {sz}
            </button>
          ))}

          {(['outline', 'soft', 'opaque'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => updateStyle(st)}
              className={`inline-flex min-h-[30px] items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold capitalize transition-colors ${
                subStyle === st
                  ? 'border-accent-hi bg-accent/15 text-accent-hi'
                  : 'border-line/20 bg-surface text-muted hover:text-text'
              }`}
            >
              <Palette className="h-3 w-3" aria-hidden="true" />
              <span>{st}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={togglePos}
            className="min-h-[30px] rounded-lg border border-line/20 bg-surface px-2.5 py-1 text-[11px] font-semibold text-text hover:bg-raised"
          >
            {subPos === 'bottom' ? tp('subPosBottom') : tp('subPosTop')}
          </button>
        </div>
      </div>
    </div>
  );
}
