'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Download,
  FileCode2,
  Gamepad2,
  Sparkles,
  Target,
  Upload
} from 'lucide-react';
import { useLocale } from 'next-intl';
import { Link } from '@/i18n/navigation';
import type { ActivityEntry } from '@/lib/activity-log';
import { useAuth } from './auth-provider';

const GOALS_KEY = 'loft_weekly_goals_v1';

interface WeeklyGoals {
  animeEps: number;
  mangaChs: number;
}

export function StatsExtras({
  activity,
  stats
}: {
  activity: ActivityEntry[];
  stats: {
    animeEpisodes: number;
    mangaChapters: number;
    estimatedHours: number;
    totalFavorites: number;
    streakDays: number;
  };
}) {
  const locale = useLocale();
  const isPt = locale.startsWith('pt');
  const isEs = locale.startsWith('es');
  const { favs, localStatuses, setAnimeStatus } = useAuth();

  const [goals, setGoals] = useState<WeeklyGoals>({ animeEps: 10, mangaChs: 5 });
  const [xmlMsg, setXmlMsg] = useState('');
  const xmlInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(GOALS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<WeeklyGoals>;
        setGoals({
          animeEps: Math.max(1, Number(parsed.animeEps) || 10),
          mangaChs: Math.max(1, Number(parsed.mangaChs) || 5)
        });
      }
    } catch {
      // ignore
    }
  }, []);

  function updateGoal(key: keyof WeeklyGoals, value: number) {
    const clean = Math.max(1, Math.min(200, Math.round(value) || 1));
    const next = { ...goals, [key]: clean };
    setGoals(next);
    try {
      localStorage.setItem(GOALS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  // Last 7 days counts
  const weekCounts = useMemo(() => {
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    let anime = 0;
    let manga = 0;
    for (const e of activity) {
      if (e.at >= cutoff) {
        if (e.mediaType === 'manga') manga += 1;
        else anime += 1;
      }
    }
    return { anime, manga };
  }, [activity]);

  // 140-day (20-week) heatmap
  const heatmapWeeks = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of activity) {
      const d = new Date(e.at);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const totalDays = 140;
    const days: { key: string; count: number; dateLabel: string }[] = [];
    for (let i = totalDays - 1; i >= 0; i -= 1) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      days.push({
        key,
        count: counts.get(key) || 0,
        dateLabel: d.toLocaleDateString(locale)
      });
    }
    const weeks: typeof days[] = [];
    for (let i = 0; i < days.length; i += 7) {
      weeks.push(days.slice(i, i + 7));
    }
    return weeks;
  }, [activity, locale]);

  function downloadWrappedStory() {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 1080, 1920);
    grad.addColorStop(0, '#090c14');
    grad.addColorStop(0.5, '#181024');
    grad.addColorStop(1, '#2a0f1f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1920);

    ctx.fillStyle = '#ff4d6d';
    ctx.font = 'bold 42px system-ui, sans-serif';
    ctx.fillText('ANIME LOFT', 90, 160);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 92px system-ui, sans-serif';
    ctx.fillText(isPt ? 'Minha' : 'My', 90, 320);
    ctx.fillText(isPt ? 'Retrospectiva' : 'Wrapped', 90, 420);

    const blocks = [
      { label: isPt ? 'EPISÓDIOS ASSISTIDOS' : 'EPISODES WATCHED', val: String(stats.animeEpisodes) },
      { label: isPt ? 'HORAS ESTIMADAS' : 'ESTIMATED HOURS', val: `${stats.estimatedHours}h` },
      { label: isPt ? 'CAPÍTULOS LIDOS' : 'CHAPTERS READ', val: String(stats.mangaChapters) },
      { label: isPt ? 'FAVORITOS SALVOS' : 'FAVORITES', val: String(stats.totalFavorites) },
      { label: isPt ? 'SEQUÊNCIA ATUAL' : 'CURRENT STREAK', val: `${stats.streakDays}d` }
    ];

    blocks.forEach((b, i) => {
      const y = 580 + i * 210;
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(90, y, 900, 170);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 28px system-ui, sans-serif';
      ctx.fillText(b.label, 140, y + 60);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 76px system-ui, sans-serif';
      ctx.fillText(b.val, 140, y + 138);
    });

    ctx.fillStyle = '#94a3b8';
    ctx.font = '28px system-ui, sans-serif';
    ctx.fillText(new Date().getFullYear().toString(), 90, 1780);

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `animeloft-wrapped-${new Date().getFullYear()}.png`;
    a.click();
  }

  function exportMalXml() {
    const statusMap: Record<string, string> = {
      CURRENT: 'Watching',
      REPEATING: 'Watching',
      COMPLETED: 'Completed',
      PLANNING: 'Plan to Watch',
      PAUSED: 'On-Hold',
      DROPPED: 'Dropped'
    };
    const esc = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const rows = Object.values(localStatuses).map((item) => {
      const malStatus = statusMap[item.status] || 'Watching';
      return `  <anime>
    <series_animedb_id>${item.mediaId}</series_animedb_id>
    <series_title><![CDATA[${item.title || ''}]]></series_title>
    <my_watched_episodes>${item.ep || 0}</my_watched_episodes>
    <my_status>${esc(malStatus)}</my_status>
    <update_on_import>1</update_on_import>
  </anime>`;
    });

    if (rows.length === 0 && favs.length > 0) {
      favs.forEach((f) => {
        rows.push(`  <anime>
    <series_animedb_id>${f.id}</series_animedb_id>
    <series_title><![CDATA[${f.title || ''}]]></series_title>
    <my_watched_episodes>0</my_watched_episodes>
    <my_status>Plan to Watch</my_status>
    <update_on_import>1</update_on_import>
  </anime>`);
      });
    }

    const xml = `<?xml version="1.0" encoding="UTF-8" ?>
<myanimelist>
  <myinfo>
    <user_export_type>1</user_export_type>
    <user_total_anime>${rows.length}</user_total_anime>
  </myinfo>
${rows.join('\n')}
</myanimelist>`;

    const blob = new Blob([xml], { type: 'application/xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'animeloft-mal-export.xml';
    a.click();
    URL.revokeObjectURL(url);
    setXmlMsg(isPt ? `Exportados ${rows.length} títulos em XML!` : `Exported ${rows.length} titles as XML!`);
  }

  async function importMalXml(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const doc = new DOMParser().parseFromString(text, 'application/xml');
      const nodes = Array.from(doc.querySelectorAll('anime'));
      const reverseStatus: Record<string, 'CURRENT' | 'COMPLETED' | 'PLANNING' | 'PAUSED' | 'DROPPED'> = {
        Watching: 'CURRENT',
        Completed: 'COMPLETED',
        'Plan to Watch': 'PLANNING',
        'On-Hold': 'PAUSED',
        Dropped: 'DROPPED'
      };
      let imported = 0;
      nodes.forEach((node) => {
        const idRaw = node.querySelector('series_animedb_id')?.textContent || '';
        const title = node.querySelector('series_title')?.textContent?.trim() || '';
        const eps = Number(node.querySelector('my_watched_episodes')?.textContent || '0') || 0;
        const stRaw = node.querySelector('my_status')?.textContent?.trim() || 'Watching';
        const id = Number(idRaw);
        if (Number.isInteger(id) && id > 0) {
          setAnimeStatus({
            mediaId: id,
            status: reverseStatus[stRaw] || 'CURRENT',
            title: title || `Anime #${id}`,
            cover: '',
            ep: eps
          });
          imported += 1;
        }
      });
      setXmlMsg(
        isPt
          ? `${imported} animes importados do arquivo XML!`
          : `Imported ${imported} anime entries from XML!`
      );
    } catch {
      setXmlMsg(isPt ? 'Arquivo XML inválido.' : 'Invalid XML file.');
    } finally {
      e.target.value = '';
    }
  }

  const animePct = Math.min(100, Math.round((weekCounts.anime / Math.max(1, goals.animeEps)) * 100));
  const mangaPct = Math.min(100, Math.round((weekCounts.manga / Math.max(1, goals.mangaChs)) * 100));

  return (
    <div className="mt-6 space-y-6">
      {/* Weekly Goals & Wrapped 9:16 */}
      <div className="grid gap-6 lg:grid-cols-[1.3fr_0.9fr]">
        <section className="space-y-4 rounded-2xl border border-line/15 bg-surface/80 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-text">
              <Target className="h-5 w-5 text-accent-hi" aria-hidden="true" />
              <span>{isPt ? 'Metas da Semana' : isEs ? 'Metas Semanales' : 'Weekly Goals'}</span>
            </h2>
            <span className="font-mono text-xs text-muted">{isPt ? 'últimos 7 dias' : 'last 7 days'}</span>
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-text">{isPt ? 'Episódios de anime' : 'Anime episodes'}</span>
                <label className="flex items-center gap-1.5 font-mono text-muted">
                  <span className="text-accent-hi">{weekCounts.anime}</span> /
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={goals.animeEps}
                    onChange={(e) => updateGoal('animeEps', Number(e.target.value))}
                    className="w-12 rounded border border-line/20 bg-card px-1.5 py-0.5 text-center text-xs text-text outline-none focus:border-accent-hi"
                  />
                </label>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-raised">
                <div className="h-full rounded-full bg-accent-hi transition-all" style={{ width: `${animePct}%` }} />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-text">{isPt ? 'Capítulos de mangá/manhwa' : 'Manga/manhwa chapters'}</span>
                <label className="flex items-center gap-1.5 font-mono text-muted">
                  <span className="text-accent-hi">{weekCounts.manga}</span> /
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={goals.mangaChs}
                    onChange={(e) => updateGoal('mangaChs', Number(e.target.value))}
                    className="w-12 rounded border border-line/20 bg-card px-1.5 py-0.5 text-center text-xs text-text outline-none focus:border-accent-hi"
                  />
                </label>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-raised">
                <div className="h-full rounded-full bg-emerald-400 transition-all" style={{ width: `${mangaPct}%` }} />
              </div>
            </div>
          </div>
        </section>

        <section className="flex flex-col justify-between gap-4 rounded-2xl border border-line/15 bg-surface/80 p-5 sm:p-6">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-text">
              <Sparkles className="h-5 w-5 text-accent-hi" aria-hidden="true" />
              <span>{isPt ? 'Retrospectiva Stories (9:16)' : 'Wrapped Story Card (9:16)'}</span>
            </h2>
            <p className="mt-1.5 text-sm text-muted">
              {isPt
                ? 'Gere uma imagem vertical pronta para postar nos Stories com seus números reais.'
                : 'Generate a vertical 1080×1920 PNG card with your real stats ready for Stories.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={downloadWrappedStory}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-accent px-4 text-xs font-semibold text-white hover:bg-accent-hi"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>{isPt ? 'Baixar Wrapped PNG' : 'Download Wrapped PNG'}</span>
            </button>
            <Link
              href="/play"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-line/20 bg-card px-4 text-xs font-semibold text-text hover:border-accent-hi/50"
            >
              <Gamepad2 className="h-4 w-4 text-accent-hi" aria-hidden="true" />
              <span>Arcade</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </div>

      {/* 20-Week Activity Heatmap */}
      <section className="space-y-3 rounded-2xl border border-line/15 bg-surface/80 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-text">
            <Calendar className="h-5 w-5 text-accent-hi" aria-hidden="true" />
            <span>{isPt ? 'Mapa de Calor (últimas 20 semanas)' : 'Activity Heatmap (20 weeks)'}</span>
          </h2>
          <div className="flex items-center gap-1 text-[10px] text-muted">
            <span>{isPt ? 'Menos' : 'Less'}</span>
            <span className="h-2.5 w-2.5 rounded-sm bg-raised" />
            <span className="h-2.5 w-2.5 rounded-sm bg-accent/35" />
            <span className="h-2.5 w-2.5 rounded-sm bg-accent/65" />
            <span className="h-2.5 w-2.5 rounded-sm bg-accent-hi" />
            <span>{isPt ? 'Mais' : 'More'}</span>
          </div>
        </div>
        <div className="overflow-x-auto pb-1">
          <div className="inline-flex gap-1">
            {heatmapWeeks.map((week, wi) => (
              <div key={wi} className="flex flex-col gap-1">
                {week.map((day) => {
                  const tone =
                    day.count === 0
                      ? 'bg-raised'
                      : day.count === 1
                        ? 'bg-accent/35'
                        : day.count <= 3
                          ? 'bg-accent/65'
                          : 'bg-accent-hi';
                  return (
                    <span
                      key={day.key}
                      title={`${day.dateLabel}: ${day.count}`}
                      className={`h-3 w-3 rounded-[3px] ${tone}`}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* MyAnimeList XML Import / Export */}
      <section className="space-y-3 rounded-2xl border border-line/15 bg-surface/80 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-text">
              <FileCode2 className="h-5 w-5 text-accent-hi" aria-hidden="true" />
              <span>{isPt ? 'MyAnimeList XML (Importar / Exportar)' : 'MyAnimeList XML (Import / Export)'}</span>
            </h2>
            <p className="mt-1 text-xs text-muted">
              {isPt
                ? 'Traga ou salve sua lista em formato XML compatível com MyAnimeList.'
                : 'Bring or back up your list in MyAnimeList-compatible XML format.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={exportMalXml}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-line/20 bg-card px-4 text-xs font-semibold text-text hover:border-accent-hi/50"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isPt ? 'Exportar XML' : 'Export XML'}</span>
            </button>
            <button
              type="button"
              onClick={() => xmlInputRef.current?.click()}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-raised px-4 text-xs font-semibold text-text hover:bg-accent hover:text-white"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isPt ? 'Importar XML' : 'Import XML'}</span>
            </button>
            <input ref={xmlInputRef} type="file" accept=".xml,application/xml,text/xml" onChange={importMalXml} className="hidden" />
          </div>
        </div>
        {xmlMsg && <p className="text-xs font-medium text-emerald-400">{xmlMsg}</p>}
      </section>
    </div>
  );
}
