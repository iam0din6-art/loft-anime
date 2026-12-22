'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Clock,
  Copy,
  Download,
  Flame,
  Heart,
  ImageDown,
  Smartphone,
  Tv,
  Upload,
  Users
} from 'lucide-react';
import { useLocale } from 'next-intl';
import { Link } from '@/i18n/navigation';
import {
  type ActivityEntry,
  getTopGenresFromHistory,
  loadActivityLog
} from '@/lib/activity-log';
import {
  applyPersonalization,
  loadPersonalization,
  normalizePersonalization,
  PERSONALIZATION_STORAGE_KEY
} from '@/lib/personalization';
import { useAuth } from './auth-provider';
import { CoverImage } from './cover-image';
import { StatsExtras } from './stats-extras';
import { FounderBadgeCard } from './founder-badge-card';
import { computeCompletedStats } from '@/lib/ranks-and-badges';

interface TransferPayload {
  v: 1;
  at: number;
  favs: unknown[];
  mangaFavs: unknown[];
  continueWatching: Record<string, unknown>;
  mangaProgress: Record<string, unknown>;
  personalization: Record<string, unknown>;
}

function computeStreakDays(entries: ActivityEntry[]): number {
  if (!entries.length) return 0;
  const days = new Set<string>();
  for (const e of entries) {
    const d = new Date(e.at);
    if (!Number.isNaN(d.getTime())) {
      days.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
    }
  }
  if (!days.size) return 0;
  let streak = 0;
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);

  const keyFor = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  if (!days.has(keyFor(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (days.has(keyFor(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function WatchStatsHub() {
  const locale = useLocale();
  const isPt = locale.startsWith('pt');
  const isEs = locale.startsWith('es');
  const { favs, mangaFavs, continueMap, localStatuses, localMangaStatuses, anilistLists, anilistMangaLists, importLibrary } =
    useAuth();

  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [topGenres, setTopGenres] = useState<{ genre: string; count: number }[]>([]);
  const [mangaProgressCount, setMangaProgressCount] = useState(0);
  const [mangaBreakdown, setMangaBreakdown] = useState<{
    titles: number;
    chapters: number;
    pages: number;
    byOrigin: { key: string; label: string; count: number }[];
  }>({ titles: 0, chapters: 0, pages: 0, byOrigin: [] });
  const [nickname, setNickname] = useState('');
  const [transferCode, setTransferCode] = useState('');
  const [importInput, setImportInput] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const sync = () => {
      setActivity(loadActivityLog());
      setTopGenres(getTopGenresFromHistory(6));
      setNickname(loadPersonalization().nickname || '');
      try {
        const raw = localStorage.getItem('loft_manga_progress');
        const parsed = raw
          ? (JSON.parse(raw) as Record<
              string,
              {
                chapterNum?: string | number;
                page?: number;
                countryOfOrigin?: string | null;
                format?: string | null;
              }
            >)
          : {};
        const entries = Object.values(parsed || {}).filter(Boolean);
        setMangaProgressCount(entries.length);
        let chapters = 0;
        let pages = 0;
        const originCounts: Record<string, number> = {
          manga: 0,
          manhwa: 0,
          manhua: 0,
          novel: 0
        };
        for (const item of entries) {
          const ch = Number.parseFloat(String(item.chapterNum ?? '0'));
          if (Number.isFinite(ch) && ch > 0) chapters += Math.floor(ch);
          if (typeof item.page === 'number' && Number.isFinite(item.page) && item.page > 0) {
            pages += item.page;
          }
          const fmt = String(item.format || '').toUpperCase();
          const origin = String(item.countryOfOrigin || '').toUpperCase();
          if (fmt === 'NOVEL' || fmt === 'LIGHT_NOVEL') originCounts.novel += 1;
          else if (origin === 'KR') originCounts.manhwa += 1;
          else if (origin === 'CN' || origin === 'TW') originCounts.manhua += 1;
          else originCounts.manga += 1;
        }
        const labelMap: Record<string, string> = {
          manga: isPt ? 'Mangá (JP)' : isEs ? 'Manga (JP)' : 'Manga (JP)',
          manhwa: 'Manhwa (KR)',
          manhua: 'Manhua (CN)',
          novel: 'Novel'
        };
        const byOrigin = Object.entries(originCounts)
          .filter(([, count]) => count > 0)
          .map(([key, count]) => ({ key, label: labelMap[key] || key, count }))
          .sort((a, b) => b.count - a.count);
        setMangaBreakdown({ titles: entries.length, chapters, pages, byOrigin });
      } catch {
        setMangaProgressCount(0);
        setMangaBreakdown({ titles: 0, chapters: 0, pages: 0, byOrigin: [] });
      }
    };
    sync();
    window.addEventListener('loft:activity-updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('loft:activity-updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, [isPt, isEs]);

  const stats = useMemo(() => {
    const completed = computeCompletedStats({
      anilistCompletedAnime: anilistLists.COMPLETED,
      localAnimeStatuses: localStatuses,
      anilistCompletedManga: anilistMangaLists.COMPLETED,
      localMangaStatuses: localMangaStatuses
    });

    const totalFavorites = favs.length + mangaFavs.length;
    const streakDays = computeStreakDays(activity);

    // Deduplicate media IDs across AniList and local statuses so completed/watching counts are accurate.
    const animeStatusById = new Map<number, string>();
    for (const [st, arr] of Object.entries(anilistLists)) {
      const norm = st === 'REPEATING' ? 'CURRENT' : st;
      for (const e of arr) animeStatusById.set(e.mediaId, norm);
    }
    for (const entry of Object.values(localStatuses)) {
      const norm = entry.status === 'REPEATING' ? 'CURRENT' : entry.status;
      animeStatusById.set(entry.mediaId, norm);
    }

    const mangaStatusById = new Map<number, string>();
    for (const [st, arr] of Object.entries(anilistMangaLists)) {
      const norm = st === 'REPEATING' ? 'CURRENT' : st;
      for (const e of arr) mangaStatusById.set(e.mediaId, norm);
    }
    for (const entry of Object.values(localMangaStatuses)) {
      const norm = entry.status === 'REPEATING' ? 'CURRENT' : entry.status;
      mangaStatusById.set(entry.mediaId, norm);
    }

    const statusCounts: Record<string, number> = {
      CURRENT: 0,
      COMPLETED: 0,
      PLANNING: 0,
      PAUSED: 0,
      DROPPED: 0
    };
    animeStatusById.forEach((norm) => {
      statusCounts[norm] = (statusCounts[norm] || 0) + 1;
    });
    mangaStatusById.forEach((norm) => {
      statusCounts[norm] = (statusCounts[norm] || 0) + 1;
    });

    return {
      completedAnimes: completed.completedAnimes,
      animeEpisodes: completed.completedEpisodes,
      mangaChapters: completed.completedChapters,
      estimatedHours: completed.estimatedHours,
      totalFavorites,
      streakDays,
      statusCounts
    };
  }, [activity, anilistLists, anilistMangaLists, favs.length, localMangaStatuses, localStatuses, mangaFavs.length]);

  const copy = useMemo(() => {
    if (isPt) {
      return {
        eyebrow: 'Animes & Mangás Concluídos (AniList + Site)',
        title: 'Estatísticas & Transferência',
        subtitle:
          'Nível e estatísticas contam apenas obras concluídas no AniList e no site. Favoritos ficam separados e nunca são somados como episódios.',
        shareCard: 'Baixar Card PNG',
        kpis: {
          eps: 'EPs concluídos',
          hours: 'Horas concluídas',
          chapters: 'Caps. concluídos',
          favs: 'Favoritos (separado)',
          streak: 'Sequência (dias)'
        },
        genresTitle: 'Gêneros mais acessados',
        genresEmpty: 'Assista alguns episódios ou leia capítulos para ver seus gêneros favoritos aqui.',
        statusTitle: 'Resumo da sua biblioteca',
        statuses: {
          CURRENT: 'Assistindo / Lendo',
          COMPLETED: 'Concluídos',
          PLANNING: 'Planejados',
          PAUSED: 'Pausados',
          DROPPED: 'Abandonados'
        },
        recentTitle: 'Atividade recente',
        recentEmpty: 'Nenhuma atividade registrada ainda.',
        transferTitle: 'Transferir entre Celular, TV e PC',
        transferDesc:
          'Gere um código curto ou arquivo de backup com favoritos, histórico de episódios, progresso de mangás e tema visual (nenhuma senha ou token é incluído).',
        genCode: 'Gerar código de transferência',
        copyCode: 'Copiar código',
        copied: 'Copiado',
        exportJson: 'Exportar JSON',
        importJson: 'Importar JSON',
        pastePlaceholder: 'Cole aqui o código LOFT1:... gerado no outro aparelho',
        applyCode: 'Restaurar código',
        importOk: 'Dados restaurados com sucesso neste aparelho!',
        importErr: 'Código ou arquivo inválido. Confira e tente novamente.'
      };
    }
    if (isEs) {
      return {
        eyebrow: 'Datos reales de tu dispositivo',
        title: 'Estadísticas y Transferencia',
        subtitle: 'Revisa tus horas vistas, capítulos leídos, racha diaria y mueve tu lista entre móvil, TV y PC.',
        shareCard: 'Descargar Tarjeta PNG',
        kpis: {
          eps: 'Episodios vistos',
          hours: 'Horas estimadas',
          chapters: 'Capítulos leídos',
          favs: 'Favoritos',
          streak: 'Racha (días)'
        },
        genresTitle: 'Géneros más vistos',
        genresEmpty: 'Mira episodios o lee capítulos para desbloquear tus géneros.',
        statusTitle: 'Resumen de biblioteca',
        statuses: {
          CURRENT: 'Viendo / Leyendo',
          COMPLETED: 'Completados',
          PLANNING: 'Planeados',
          PAUSED: 'En pausa',
          DROPPED: 'Abandonados'
        },
        recentTitle: 'Actividad reciente',
        recentEmpty: 'Aún no hay actividad registrada.',
        transferTitle: 'Transferir entre Móvil, TV y PC',
        transferDesc: 'Genera un código o archivo JSON con tus favoritos, historial y ajustes visuales.',
        genCode: 'Generar código',
        copyCode: 'Copiar código',
        copied: 'Copiado',
        exportJson: 'Exportar JSON',
        importJson: 'Importar JSON',
        pastePlaceholder: 'Pega aquí el código LOFT1:...',
        applyCode: 'Restaurar código',
        importOk: 'Datos restaurados correctamente.',
        importErr: 'Código o archivo inválido.'
      };
    }
    return {
      eyebrow: 'Real Device Activity',
      title: 'Stats & Device Transfer',
      subtitle:
        'Track your watched episodes, estimated hours, chapters read, daily streak, and move your library between phone, TV, and PC without needing an account.',
      shareCard: 'Download PNG Card',
      kpis: {
        eps: 'Episodes watched',
        hours: 'Estimated hours',
        chapters: 'Chapters read',
        favs: 'Favorites',
        streak: 'Daily streak'
      },
      genresTitle: 'Top genres',
      genresEmpty: 'Watch episodes or read chapters to build your genre breakdown.',
      statusTitle: 'Library breakdown',
      statuses: {
        CURRENT: 'Watching / Reading',
        COMPLETED: 'Completed',
        PLANNING: 'Planning',
        PAUSED: 'Paused',
        DROPPED: 'Dropped'
      },
      recentTitle: 'Recent activity',
      recentEmpty: 'No recent activity recorded yet.',
      transferTitle: 'Transfer between Phone, TV & PC',
      transferDesc:
        'Generate a portable code or JSON backup containing favorites, watch progress, manga progress, and visual preferences (no tokens or secrets included).',
      genCode: 'Generate transfer code',
      copyCode: 'Copy code',
      copied: 'Copied',
      exportJson: 'Export JSON',
      importJson: 'Import JSON',
      pastePlaceholder: 'Paste a LOFT1:... code from your other device',
      applyCode: 'Restore code',
      importOk: 'Library and preferences restored on this device!',
      importErr: 'Invalid code or backup file.'
    };
  }, [isPt, isEs]);

  function buildPayload(): TransferPayload {
    let mangaProgress: Record<string, unknown> = {};
    try {
      const raw = localStorage.getItem('loft_manga_progress');
      if (raw) mangaProgress = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      mangaProgress = {};
    }
    return {
      v: 1,
      at: Date.now(),
      favs,
      mangaFavs,
      continueWatching: continueMap,
      mangaProgress,
      personalization: loadPersonalization() as unknown as Record<string, unknown>
    };
  }

  function generateCode() {
    const json = JSON.stringify(buildPayload());
    const encoded = btoa(unescape(encodeURIComponent(json)));
    setTransferCode(`LOFT1:${encoded}`);
    setFeedback(null);
  }

  function exportJsonFile() {
    const blob = new Blob([JSON.stringify(buildPayload(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `animeloft-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function applyPayloadObject(data: Partial<TransferPayload>) {
    if (!data || typeof data !== 'object') throw new Error('invalid');
    importLibrary({
      favs: Array.isArray(data.favs) ? data.favs : undefined,
      continueWatching:
        data.continueWatching && typeof data.continueWatching === 'object' ? data.continueWatching : undefined
    });
    if (data.mangaProgress && typeof data.mangaProgress === 'object') {
      try {
        localStorage.setItem('loft_manga_progress', JSON.stringify(data.mangaProgress));
      } catch {
        // ignore quota error
      }
    }
    if (Array.isArray(data.mangaFavs) && data.mangaFavs.length) {
      try {
        localStorage.setItem('loft_manga_favs', JSON.stringify(data.mangaFavs));
      } catch {
        // ignore
      }
    }
    if (data.personalization && typeof data.personalization === 'object') {
      try {
        const cleanPref = normalizePersonalization(data.personalization);
        localStorage.setItem(PERSONALIZATION_STORAGE_KEY, JSON.stringify(cleanPref));
        applyPersonalization(cleanPref, true);
      } catch {
        // ignore
      }
    }
    window.dispatchEvent(new Event('storage'));
    setFeedback({ kind: 'ok', text: copy.importOk });
  }

  function handleRestoreCode() {
    try {
      const cleaned = importInput.trim();
      const raw = cleaned.startsWith('LOFT1:') ? cleaned.slice(6) : cleaned;
      const json = decodeURIComponent(escape(atob(raw)));
      applyPayloadObject(JSON.parse(json) as Partial<TransferPayload>);
      setImportInput('');
    } catch {
      setFeedback({ kind: 'err', text: copy.importErr });
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    file
      .text()
      .then((text) => {
        applyPayloadObject(JSON.parse(text) as Partial<TransferPayload>);
      })
      .catch(() => {
        setFeedback({ kind: 'err', text: copy.importErr });
      })
      .finally(() => {
        e.target.value = '';
      });
  }

  function downloadShareCard() {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 1200, 630);
    grad.addColorStop(0, '#070b14');
    grad.addColorStop(0.55, '#0f1b33');
    grad.addColorStop(1, '#091224');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1200, 630);

    const glow = ctx.createRadialGradient(920, 140, 20, 920, 140, 420);
    glow.addColorStop(0, 'rgba(56, 189, 248, 0.28)');
    glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 1200, 630);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('ANIME LOFT', 72, 86);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.fillText(nickname || (isPt ? 'Meu Perfil' : 'My Profile'), 72, 160);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '24px system-ui, sans-serif';
    ctx.fillText(new Date().toLocaleDateString(locale), 72, 202);

    const cards = [
      { label: copy.kpis.eps, value: String(stats.animeEpisodes) },
      { label: copy.kpis.hours, value: `${stats.estimatedHours}h` },
      { label: copy.kpis.chapters, value: String(stats.mangaChapters) },
      { label: copy.kpis.streak, value: `${stats.streakDays}d` }
    ];
    cards.forEach((c, idx) => {
      const x = 72 + idx * 270;
      const y = 260;
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.strokeStyle = 'rgba(148,163,184,0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x, y, 248, 160, 22);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 56px system-ui, sans-serif';
      ctx.fillText(c.value, x + 28, y + 84);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillText(c.label, x + 28, y + 126);
    });

    if (topGenres.length) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText(copy.genresTitle.toUpperCase(), 72, 492);
      ctx.fillStyle = '#f1f5f9';
      ctx.font = '600 28px system-ui, sans-serif';
      ctx.fillText(topGenres.slice(0, 4).map((g) => g.genre).join('  ·  '), 72, 536);
    }

    const link = document.createElement('a');
    link.download = `animeloft-stats-${new Date().toISOString().slice(0, 10)}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  const maxGenreCount = topGenres[0]?.count || 1;
  const statusTotal = Math.max(
    1,
    Object.values(stats.statusCounts).reduce((a, b) => a + b, 0)
  );

  const weeklyActivity = useMemo(() => {
    const out: { key: string; label: string; anime: number; manga: number; total: number }[] = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const fmt = new Intl.DateTimeFormat(locale, { weekday: 'short' });
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      out.push({
        key,
        label: fmt.format(d).replace('.', ''),
        anime: 0,
        manga: 0,
        total: 0
      });
    }
    const indexByKey = new Map(out.map((item, idx) => [item.key, idx]));
    for (const entry of activity) {
      const d = new Date(entry.at);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const idx = indexByKey.get(key);
      if (idx === undefined) continue;
      if (entry.mediaType === 'manga') out[idx].manga += 1;
      else out[idx].anime += 1;
      out[idx].total += 1;
    }
    return out;
  }, [activity, locale]);

  const maxWeekly = Math.max(1, ...weeklyActivity.map((d) => d.total));
  const weeklyTotal = weeklyActivity.reduce((sum, d) => sum + d.total, 0);
  const weeklyTitle = isPt ? 'Atividade nos últimos 7 dias' : isEs ? 'Actividad últimos 7 días' : 'Last 7 days activity';

  return (
    <div className="wrap space-y-8 py-8 md:py-12">
      <div className="flex flex-col gap-5 border-b border-line/15 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <p className="text-xs font-semibold tracking-wide text-accent-hi">{copy.eyebrow}</p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-text sm:text-4xl">{copy.title}</h1>
          <p className="max-w-2xl text-sm text-muted md:text-base">{copy.subtitle}</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2.5">
          <Link href="/profile" className="loft-btn loft-btn-secondary">
            <Users className="h-4 w-4" aria-hidden="true" />
            <span>{isPt ? 'Perfil & Colegas' : isEs ? 'Perfil y Amigos' : 'Profile & Friends'}</span>
          </Link>
          <button type="button" onClick={downloadShareCard} className="loft-btn loft-btn-primary">
            <ImageDown className="h-4 w-4" aria-hidden="true" />
            <span>{copy.shareCard}</span>
          </button>
        </div>
      </div>

      <section className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: copy.kpis.eps, value: stats.animeEpisodes, Icon: Tv },
          { label: copy.kpis.hours, value: `${stats.estimatedHours}h`, Icon: Clock },
          { label: copy.kpis.chapters, value: stats.mangaChapters, Icon: BookOpen },
          { label: copy.kpis.favs, value: stats.totalFavorites, Icon: Heart },
          { label: copy.kpis.streak, value: `${stats.streakDays}d`, Icon: Flame }
        ].map(({ label, value, Icon }) => (
          <div key={label} className="rounded-xl border border-line/15 bg-card/85 p-5 transition-colors hover:border-accent-hi/40">
            <div className="flex items-center justify-between text-muted">
              <span className="text-xs font-medium">{label}</span>
              <Icon className="h-4 w-4 text-accent-hi" aria-hidden="true" />
            </div>
            <p className="mt-3 font-display text-3xl font-bold tabular-nums text-text">{value}</p>
          </div>
        ))}
      </section>

      <section className="mt-6 rounded-2xl border border-line/15 bg-surface/80 p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold text-text">{weeklyTitle}</h2>
          <span className="font-mono text-xs tabular-nums text-muted">
            {weeklyTotal} {isPt ? 'registros' : isEs ? 'registros' : 'entries'}
          </span>
        </div>
        <div className="mt-5 grid grid-cols-7 items-end gap-2 sm:gap-3" role="img" aria-label={weeklyTitle}>
          {weeklyActivity.map((day) => {
            const pct = day.total > 0 ? Math.max(12, Math.round((day.total / maxWeekly) * 100)) : 4;
            return (
              <div key={day.key} className="flex flex-col items-center gap-2">
                <span className="font-mono text-[11px] font-semibold tabular-nums text-muted">
                  {day.total > 0 ? day.total : '·'}
                </span>
                <div className="flex h-24 w-full max-w-[44px] items-end overflow-hidden rounded-lg bg-raised/70 p-0.5">
                  <div
                    className={`w-full rounded-md transition-all duration-300 ${
                      day.total > 0 ? 'bg-gradient-to-t from-accent to-accent-hi' : 'bg-line/15'
                    }`}
                    style={{ height: `${pct}%` }}
                    title={`${day.label}: ${day.anime} anime · ${day.manga} manga`}
                  />
                </div>
                <span className="text-[11px] font-medium capitalize text-muted">{day.label}</span>
              </div>
            );
          })}
        </div>
      </section>

      {mangaBreakdown.titles > 0 && (
        <section className="mt-6 rounded-2xl border border-line/15 bg-surface/80 p-5 sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-text">
              <BookOpen className="h-5 w-5 text-accent-hi" aria-hidden="true" />
              <span>{isPt ? 'Leitura (Mangá, Manhwa & Novel)' : isEs ? 'Lectura (Manga y Manhwa)' : 'Reading Breakdown'}</span>
            </h2>
            <span className="font-mono text-xs tabular-nums text-muted">
              {mangaBreakdown.titles} {isPt ? 'obras' : isEs ? 'títulos' : 'titles'} · {mangaBreakdown.chapters} {isPt ? 'caps.' : 'ch.'}
              {mangaBreakdown.pages > 0 ? ` · ${mangaBreakdown.pages} ${isPt ? 'págs.' : 'pp.'}` : ''}
            </span>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {mangaBreakdown.byOrigin.map((item) => {
              const pct = Math.max(8, Math.round((item.count / Math.max(1, mangaBreakdown.titles)) * 100));
              return (
                <div key={item.key} className="space-y-2 rounded-xl border border-line/15 bg-card/75 p-3.5">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-text">{item.label}</span>
                    <span className="font-mono tabular-nums text-accent-hi">{item.count}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-raised">
                    <div className="h-full rounded-full bg-accent-hi" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="mt-8 grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-line/20 bg-surface/80 p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-text">{copy.genresTitle}</h2>
          {topGenres.length ? (
            <div className="mt-5 space-y-3.5">
              {topGenres.map((g) => (
                <div key={g.genre} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span className="text-text">{g.genre}</span>
                    <span className="tabular-nums text-muted">{g.count}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-raised">
                    <div
                      className="h-full rounded-full bg-accent-hi transition-all"
                      style={{ width: `${Math.max(8, Math.round((g.count / maxGenreCount) * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-sm text-muted">{copy.genresEmpty}</p>
          )}
        </div>

        <div className="rounded-2xl border border-line/20 bg-surface/80 p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-text">{copy.statusTitle}</h2>
          <div className="mt-5 space-y-3.5">
            {(['CURRENT', 'COMPLETED', 'PLANNING', 'PAUSED', 'DROPPED'] as const).map((key) => {
              const count = stats.statusCounts[key] || 0;
              return (
                <div key={key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span className="text-text">{copy.statuses[key]}</span>
                    <span className="tabular-nums text-muted">{count}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-raised">
                    <div
                      className="h-full rounded-full bg-accent transition-all"
                      style={{ width: `${count > 0 ? Math.max(6, Math.round((count / statusTotal) * 100)) : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="mt-8 grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <div className="rounded-2xl border border-line/20 bg-surface/80 p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-text">
            <Smartphone className="h-5 w-5 text-accent-hi" aria-hidden="true" />
            <span>{copy.transferTitle}</span>
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">{copy.transferDesc}</p>

          <div className="mt-4 flex flex-wrap gap-2.5">
            <button type="button" onClick={generateCode} className="loft-btn loft-btn-primary loft-btn-sm">
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{copy.genCode}</span>
            </button>
            <button type="button" onClick={exportJsonFile} className="loft-btn loft-btn-secondary loft-btn-sm">
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{copy.exportJson}</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="loft-btn loft-btn-secondary loft-btn-sm"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{copy.importJson}</span>
            </button>
            <input ref={fileInputRef} type="file" accept="application/json" onChange={handleFileChange} className="hidden" />
          </div>

          {transferCode && (
            <div className="mt-4 space-y-2 rounded-xl border border-line/20 bg-card p-3">
              <textarea
                readOnly
                value={transferCode}
                rows={3}
                className="w-full resize-none bg-transparent font-mono text-[11px] text-text outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(transferCode).then(() => {
                    setCopiedCode(true);
                    setTimeout(() => setCopiedCode(false), 1800);
                  });
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 text-xs font-semibold text-accent-hi"
              >
                {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedCode ? copy.copied : copy.copyCode}</span>
              </button>
            </div>
          )}

          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={importInput}
              onChange={(e) => setImportInput(e.target.value)}
              placeholder={copy.pastePlaceholder}
              className="min-w-0 flex-1 rounded-xl border border-line/25 bg-card px-3.5 py-2.5 font-mono text-xs text-text placeholder:text-muted outline-none focus:border-accent-hi"
            />
            <button
              type="button"
              onClick={handleRestoreCode}
              disabled={!importInput.trim()}
              className="loft-btn loft-btn-secondary loft-btn-sm shrink-0"
            >
              {copy.applyCode}
            </button>
          </div>

          {feedback && (
            <p
              className={`mt-3 text-xs font-medium ${
                feedback.kind === 'ok' ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {feedback.text}
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-line/20 bg-surface/80 p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-text">{copy.recentTitle}</h2>
          {activity.length ? (
            <div className="mt-4 space-y-2.5">
              {activity.slice(0, 6).map((item) => (
                <Link
                  key={item.id}
                  href={item.mediaType === 'manga' ? `/manga/${item.mediaId}` : `/anime/${item.mediaId}`}
                  className="flex items-center gap-3 rounded-xl border border-line/15 bg-card/70 p-2 transition-colors hover:border-accent-hi/40 hover:bg-card"
                >
                  <div className="h-12 w-8 shrink-0 overflow-hidden rounded-md bg-raised">
                    <CoverImage
                      src={item.cover}
                      animeId={item.mediaId}
                      mediaType={item.mediaType}
                      alt={item.title}
                      fallbackTitle={item.title}
                      loading="eager"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-text">{item.title}</p>
                    <p className="text-xs text-muted">{item.progressLabel}</p>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-sm text-muted">{copy.recentEmpty}</p>
          )}
        </div>
      </section>

      <FounderBadgeCard
        nickname={nickname}
        completedAnimes={stats.completedAnimes}
        episodes={stats.animeEpisodes}
        chapters={stats.mangaChapters}
        favorites={stats.totalFavorites}
        streak={stats.streakDays}
      />

      <StatsExtras activity={activity} stats={stats} />
    </div>
  );
}
