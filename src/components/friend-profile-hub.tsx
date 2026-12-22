'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Eye,
  EyeOff,
  Globe,
  Link2,
  Lock,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users
} from 'lucide-react';
import { useLocale } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { getTopGenresFromHistory, loadActivityLog } from '@/lib/activity-log';
import { loadPersonalization } from '@/lib/personalization';
import {
  buildUserSeals,
  computeCompletedStats,
  computeUserXp,
  getRankForXp,
  getRankLabel,
  MEMBER_RANK_TIERS,
  RANK_TIERS
} from '@/lib/ranks-and-badges';
import {
  decodeSharedProfile,
  DEFAULT_PROFILE_PRIVACY,
  encodeSharedProfile,
  loadProfilePrivacy,
  loadStoredCreatorProof,
  type ProfilePrivacySettings,
  saveProfilePrivacy,
  type SharedMediaItem,
  type SharedProfilePayload
} from '@/lib/profile-share';
import { useAuth } from './auth-provider';
import { CoverImage } from './cover-image';

export function FriendProfileHub() {
  const locale = useLocale();
  const isPt = locale.startsWith('pt');
  const isEs = locale.startsWith('es');
  const {
    viewer,
    discordUser,
    favs,
    mangaFavs,
    continueMap,
    localStatuses,
    localMangaStatuses,
    anilistLists,
    anilistMangaLists
  } = useAuth();

  const [tab, setTab] = useState<'my' | 'friend'>('my');
  const [privacy, setPrivacy] = useState<ProfilePrivacySettings>({ ...DEFAULT_PROFILE_PRIVACY });
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [friendInput, setFriendInput] = useState('');
  const [friendProfile, setFriendProfile] = useState<SharedProfilePayload | null>(null);
  const [friendCreatorVerified, setFriendCreatorVerified] = useState(false);
  const [friendError, setFriendError] = useState('');
  const [selfCreatorVerified, setSelfCreatorVerified] = useState(false);
  const [selfCreatorToken, setSelfCreatorToken] = useState('');
  const [opBest, setOpBest] = useState(0);
  const [dailyWins, setDailyWins] = useState(0);
  const [streakDays, setStreakDays] = useState(0);
  const [topGenres, setTopGenres] = useState<string[]>([]);
  const [mangaProgressCount, setMangaProgressCount] = useState(0);
  const [adultIdBlocklist, setAdultIdBlocklist] = useState<Set<number>>(new Set());

  const inspectFriendToken = useCallback(
    async (raw: string) => {
      setFriendError('');
      setFriendCreatorVerified(false);
      const decoded = decodeSharedProfile(raw);
      if (!decoded) {
        setFriendProfile(null);
        setFriendError(
          isPt
            ? 'Link ou código de perfil inválido. Peça para seu colega gerar um novo.'
            : isEs
              ? 'Enlace o código de perfil inválido.'
              : 'Invalid profile link or code. Ask your friend to generate a new one.'
        );
        return;
      }
      setFriendProfile(decoded);
      setTab('friend');
      if (decoded.creatorToken) {
        try {
          const res = await fetch(`/api/v1/creator-seal?verify=${encodeURIComponent(decoded.creatorToken)}`);
          const json = (await res.json()) as { valid?: boolean };
          if (json.valid) setFriendCreatorVerified(true);
        } catch {
          setFriendCreatorVerified(false);
        }
      }
    },
    [isEs, isPt]
  );

  useEffect(() => {
    const loaded = loadProfilePrivacy();
    const pName = loadPersonalization().nickname || discordUser?.global_name || discordUser?.username || viewer?.name || '';
    if (!loaded.displayName && pName) {
      loaded.displayName = pName.slice(0, 40);
    }
    setPrivacy(loaded);

    try {
      const opRaw = localStorage.getItem('loft_op_quiz_v1');
      if (opRaw) setOpBest(Number((JSON.parse(opRaw) as { best?: number }).best) || 0);
    } catch {
      /* ignore */
    }
    try {
      const dRaw = localStorage.getItem('loft_daily_anime_v1');
      if (dRaw) setDailyWins(Number((JSON.parse(dRaw) as { wins?: number }).wins) || 0);
    } catch {
      /* ignore */
    }
    try {
      const mRaw = localStorage.getItem('loft_manga_progress');
      if (mRaw) setMangaProgressCount(Object.keys(JSON.parse(mRaw) || {}).length);
    } catch {
      /* ignore */
    }

    const log = loadActivityLog();
    const days = new Set<string>();
    for (const e of log) {
      const d = new Date(e.at);
      if (!Number.isNaN(d.getTime())) {
        days.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
      }
    }
    let s = 0;
    const cur = new Date();
    cur.setHours(0, 0, 0, 0);
    const keyOf = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (!days.has(keyOf(cur))) cur.setDate(cur.getDate() - 1);
    while (days.has(keyOf(cur))) {
      s += 1;
      cur.setDate(cur.getDate() - 1);
    }
    setStreakDays(s);
    setTopGenres(
      getTopGenresFromHistory(8)
        .map((g) => g.genre)
        .filter((g) => g.toLowerCase() !== 'hentai')
        .slice(0, 6)
    );

    // Build known adult ID set from AniList synced lists so +18 NEVER leaks even if also in local favs/status
    const blocked = new Set<number>();
    for (const arr of [...Object.values(anilistLists), ...Object.values(anilistMangaLists)]) {
      for (const e of arr) {
        if (e.isAdult) blocked.add(e.mediaId);
      }
    }
    setAdultIdBlocklist(blocked);

    const proof = loadStoredCreatorProof();
    if (proof) {
      fetch(`/api/v1/creator-seal?verify=${encodeURIComponent(proof.token)}`)
        .then((r) => r.json())
        .then((d: { valid?: boolean }) => {
          if (d.valid) {
            setSelfCreatorVerified(true);
            setSelfCreatorToken(proof.token);
          }
        })
        .catch(() => {
          /* ignore */
        });
    }

    // Auto-open friend profile if link contains #p=... or ?p=...
    const hash = window.location.hash || '';
    const search = window.location.search || '';
    const candidate = hash.includes('p=') ? hash : search.includes('p=') ? search : '';
    if (candidate) {
      void inspectFriendToken(candidate);
    }
  }, [anilistLists, anilistMangaLists, discordUser?.global_name, discordUser?.username, inspectFriendToken, viewer?.name]);

  const updatePrivacy = useCallback((patch: Partial<ProfilePrivacySettings>) => {
    setPrivacy((prev) => {
      const next = { ...prev, ...patch };
      saveProfilePrivacy(next);
      return next;
    });
  }, []);

  const toggleHidden = useCallback((kind: 'anime' | 'manga', id: number) => {
    setPrivacy((prev) => {
      const key = kind === 'anime' ? 'hiddenAnimeIds' : 'hiddenMangaIds';
      const set = new Set(prev[key]);
      if (set.has(id)) set.delete(id);
      else set.add(id);
      const next = { ...prev, [key]: Array.from(set) };
      saveProfilePrivacy(next);
      return next;
    });
  }, []);

  const myStats = useMemo(() => {
    const completed = computeCompletedStats({
      anilistCompletedAnime: anilistLists.COMPLETED,
      localAnimeStatuses: localStatuses,
      anilistCompletedManga: anilistMangaLists.COMPLETED,
      localMangaStatuses: localMangaStatuses
    });
    const episodes = completed.completedEpisodes;
    const chapters = completed.completedChapters;
    const hours = completed.estimatedHours;
    const favorites = favs.length + mangaFavs.length;
    const xp = computeUserXp({ completedAnimes: completed.completedAnimes, episodes });
    const rank = getRankForXp(xp, selfCreatorVerified);
    const seals = buildUserSeals({
      episodes,
      chapters,
      favorites,
      opBest,
      dailyWins,
      streak: streakDays,
      isCreator: selfCreatorVerified
    });
    return { completedAnimes: completed.completedAnimes, episodes, chapters, hours, favorites, xp, rank, seals };
  }, [anilistLists.COMPLETED, anilistMangaLists.COMPLETED, dailyWins, favs.length, localMangaStatuses, localStatuses, mangaFavs.length, opBest, selfCreatorVerified, streakDays]);

  // All safe (non-adult) titles available for per-title visibility control
  const controllableTitles = useMemo(() => {
    const seen = new Set<string>();
    const out: SharedMediaItem[] = [];
    const push = (item: SharedMediaItem) => {
      if (adultIdBlocklist.has(item.id)) return;
      const k = `${item.kind}:${item.id}`;
      if (seen.has(k)) return;
      seen.add(k);
      out.push(item);
    };
    for (const f of favs) push({ id: f.id, title: f.title, cover: f.cover, kind: 'anime' });
    for (const f of mangaFavs) push({ id: f.id, title: f.title, cover: f.cover, kind: 'manga' });
    for (const s of Object.values(localStatuses)) {
      if (s.status === 'CURRENT' || s.status === 'COMPLETED' || s.status === 'REPEATING') {
        push({ id: s.mediaId, title: s.title, cover: s.cover, kind: 'anime', ep: s.ep });
      }
    }
    for (const s of Object.values(localMangaStatuses)) {
      if (s.status === 'CURRENT' || s.status === 'COMPLETED' || s.status === 'REPEATING') {
        push({ id: s.mediaId, title: s.title, cover: s.cover, kind: 'manga', ep: s.ep });
      }
    }
    for (const c of Object.values(continueMap)) {
      push({ id: c.id, title: c.title, cover: c.cover, kind: 'anime', ep: c.ep });
    }
    return out.slice(0, 60);
  }, [adultIdBlocklist, continueMap, favs, localMangaStatuses, localStatuses, mangaFavs]);

  const builtPayload = useMemo((): SharedProfilePayload => {
    const hiddenAnime = new Set(privacy.hiddenAnimeIds);
    const hiddenManga = new Set(privacy.hiddenMangaIds);
    const allowItem = (kind: 'anime' | 'manga', id: number) =>
      !adultIdBlocklist.has(id) && !(kind === 'anime' ? hiddenAnime.has(id) : hiddenManga.has(id));

    const safeFavs: SharedMediaItem[] = [
      ...favs
        .filter((f) => allowItem('anime', f.id))
        .map((f) => ({ id: f.id, title: f.title, cover: f.cover, kind: 'anime' as const })),
      ...mangaFavs
        .filter((f) => allowItem('manga', f.id))
        .map((f) => ({ id: f.id, title: f.title, cover: f.cover, kind: 'manga' as const }))
    ].slice(0, 18);

    const safeWatching: SharedMediaItem[] = Object.values(localStatuses)
      .filter((s) => (s.status === 'CURRENT' || s.status === 'REPEATING') && allowItem('anime', s.mediaId))
      .map((s) => ({ id: s.mediaId, title: s.title, cover: s.cover, kind: 'anime' as const, ep: s.ep }))
      .slice(0, 12);

    const completedMap = new Map<number, SharedMediaItem>();
    for (const e of anilistLists.COMPLETED) {
      if (!e.isAdult && allowItem('anime', e.mediaId)) {
        completedMap.set(e.mediaId, {
          id: e.mediaId,
          title: e.title,
          cover: e.cover,
          kind: 'anime',
          ep: e.progress || e.episodes || undefined
        });
      }
    }
    for (const s of Object.values(localStatuses)) {
      if (s.status === 'COMPLETED' && allowItem('anime', s.mediaId)) {
        completedMap.set(s.mediaId, {
          id: s.mediaId,
          title: s.title,
          cover: s.cover,
          kind: 'anime',
          ep: s.ep || s.totalEpisodes || undefined
        });
      }
    }
    const safeCompleted: SharedMediaItem[] = Array.from(completedMap.values()).slice(0, 12);

    const sectionsHidden: string[] = [];
    if (!privacy.showStats) sectionsHidden.push('stats');
    if (!privacy.showRank) sectionsHidden.push('rank');
    if (!privacy.showGenres) sectionsHidden.push('genres');
    if (!privacy.showFavorites) sectionsHidden.push('favorites');
    if (!privacy.showWatching) sectionsHidden.push('watching');
    if (!privacy.showCompleted) sectionsHidden.push('completed');

    return {
      v: 1,
      updatedAt: Date.now(),
      name: (privacy.displayName || (isPt ? 'Otaku do Loft' : 'Loft Viewer')).trim(),
      bio: privacy.bio.trim() || undefined,
      avatar: discordUser?.avatar_url || viewer?.avatar?.medium || undefined,
      ...(privacy.showRank
        ? {
            xp: myStats.xp,
            level: myStats.rank.level,
            rankId: selfCreatorVerified ? 'member' : myStats.rank.current.id,
            seals: myStats.seals.filter((s) => s.unlocked && s.id !== 'creator').map((s) => s.id),
            ...(selfCreatorVerified && selfCreatorToken ? { creatorToken: selfCreatorToken } : {})
          }
        : {}),
      ...(privacy.showStats
        ? {
            stats: {
              episodes: myStats.episodes,
              hours: myStats.hours,
              chapters: myStats.chapters,
              favorites: safeFavs.length,
              streak: streakDays
            }
          }
        : {}),
      ...(privacy.showGenres ? { topGenres } : {}),
      ...(privacy.showFavorites ? { favorites: safeFavs } : {}),
      ...(privacy.showWatching ? { watching: safeWatching } : {}),
      ...(privacy.showCompleted ? { completed: safeCompleted } : {}),
      adultExcluded: true,
      sectionsHidden
    };
  }, [
    adultIdBlocklist,
    anilistLists.COMPLETED,
    discordUser?.avatar_url,
    favs,
    isPt,
    localStatuses,
    mangaFavs,
    myStats,
    privacy,
    selfCreatorToken,
    selfCreatorVerified,
    streakDays,
    topGenres,
    viewer?.avatar?.medium
  ]);

  const shareCode = useMemo(() => (privacy.isPublic ? encodeSharedProfile(builtPayload) : ''), [builtPayload, privacy.isPublic]);
  const shareUrl = useMemo(() => {
    if (!shareCode || typeof window === 'undefined') return '';
    return `${window.location.origin}/${locale}/profile#p=${shareCode}`;
  }, [locale, shareCode]);

  async function copyText(text: string, which: 'link' | 'code') {
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'link') {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2200);
      } else {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2200);
      }
    } catch {
      /* ignore */
    }
  }

  const friendRank = useMemo(() => {
    if (!friendProfile) return null;
    if (friendCreatorVerified) return RANK_TIERS.find((t) => t.id === 'creator')!;
    const fromId = MEMBER_RANK_TIERS.find((t) => t.id === friendProfile.rankId);
    if (fromId) return fromId;
    return getRankForXp(friendProfile.xp || 0, false).current;
  }, [friendCreatorVerified, friendProfile]);

  return (
    <div className="wrap space-y-6 py-8 md:py-12">
      <div className="flex flex-col gap-4 border-b border-line/15 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-accent-hi">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isPt ? 'Perfil Compartilhável & Privacidade' : isEs ? 'Perfil y Privacidad' : 'Shareable Profile & Privacy'}</span>
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-text sm:text-4xl">
            {isPt ? 'Perfil & Colegas' : isEs ? 'Perfil y Amigos' : 'Profile & Friends'}
          </h1>
          <p className="max-w-2xl text-sm text-muted">
            {isPt
              ? 'Você decide o que mostrar e quais animes ocultar. Conteúdo +18 nunca é incluído em links compartilhados.'
              : 'You choose what to share and which titles to hide. Adult +18 titles are never included in shared links.'}
          </p>
        </div>

        <div className="loft-seg self-start sm:self-auto">
          <button type="button" data-active={tab === 'my'} onClick={() => setTab('my')} className="loft-seg-item">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isPt ? 'Meu Perfil' : 'My Profile'}</span>
          </button>
          <button type="button" data-active={tab === 'friend'} onClick={() => setTab('friend')} className="loft-seg-item">
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isPt ? 'Ver Colega' : 'View Friend'}</span>
          </button>
        </div>
      </div>

      {tab === 'my' ? (
        <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
          {/* Privacy Settings & Controls */}
          <div className="space-y-5">
            <section className="space-y-4 rounded-2xl border border-line/15 bg-surface/85 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-semibold text-text">
                    {privacy.isPublic ? (
                      <Globe className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Lock className="h-4 w-4 text-amber-400" aria-hidden="true" />
                    )}
                    <span>{privacy.isPublic ? (isPt ? 'Perfil Compartilhável Ativo' : 'Shareable Profile On') : isPt ? 'Perfil Privado' : 'Private Profile'}</span>
                  </h2>
                  <p className="mt-0.5 text-xs text-muted">
                    {privacy.isPublic
                      ? isPt
                        ? 'Apenas quem receber seu link vê as seções marcadas abaixo.'
                        : 'Only people with your link see the sections enabled below.'
                      : isPt
                        ? 'Ative para gerar um link seguro para mandar aos seus colegas.'
                        : 'Enable to generate a safe link to share with friends.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => updatePrivacy({ isPublic: !privacy.isPublic })}
                  className={privacy.isPublic ? 'loft-btn loft-btn-secondary loft-btn-sm' : 'loft-btn loft-btn-primary loft-btn-sm'}
                >
                  {privacy.isPublic ? (isPt ? 'Tornar privado' : 'Make private') : isPt ? 'Ativar compartilhamento' : 'Enable sharing'}
                </button>
              </div>

              <div className="flex items-start gap-2.5 rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                <span>
                  {isPt
                    ? 'Proteção +18 sempre ativa: títulos adultos e Hentai são removidos automaticamente e nunca aparecem para colegas.'
                    : 'Always-on +18 protection: adult & Hentai titles are automatically stripped and never shown to friends.'}
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-muted">{isPt ? 'Apelido exibido' : 'Display name'}</span>
                  <input
                    type="text"
                    maxLength={40}
                    value={privacy.displayName}
                    onChange={(e) => updatePrivacy({ displayName: e.target.value })}
                    placeholder={isPt ? 'Seu nick no Loft' : 'Your Loft nickname'}
                    className="min-h-[40px] w-full rounded-xl border border-line/20 bg-card px-3 text-xs text-text outline-none focus:border-accent-hi"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-muted">{isPt ? 'Bio curta (opcional)' : 'Short bio (optional)'}</span>
                  <input
                    type="text"
                    maxLength={140}
                    value={privacy.bio}
                    onChange={(e) => updatePrivacy({ bio: e.target.value })}
                    placeholder={isPt ? 'Ex.: fã de seinen e aberturas' : 'e.g. Seinen & OP fan'}
                    className="min-h-[40px] w-full rounded-xl border border-line/20 bg-card px-3 text-xs text-text outline-none focus:border-accent-hi"
                  />
                </label>
              </div>

              {/* Granular Section Toggles */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-text">{isPt ? 'O que mostrar no link' : 'Sections visible on link'}</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(
                    [
                      ['showRank', isPt ? 'Ranking & Selos' : 'Rank & Seals'],
                      ['showStats', isPt ? 'Estatísticas' : 'Statistics'],
                      ['showGenres', isPt ? 'Gêneros favoritos' : 'Top genres'],
                      ['showFavorites', isPt ? 'Lista de favoritos' : 'Favorites list'],
                      ['showWatching', isPt ? 'Assistindo agora' : 'Currently watching'],
                      ['showCompleted', isPt ? 'Concluídos' : 'Completed']
                    ] as const
                  ).map(([key, label]) => {
                    const on = privacy[key];
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => updatePrivacy({ [key]: !on })}
                        className={`flex min-h-[40px] items-center justify-between rounded-xl border px-3 text-xs font-medium transition-colors ${
                          on
                            ? 'border-accent-hi/45 bg-accent/12 text-text'
                            : 'border-line/15 bg-card/50 text-muted hover:text-text'
                        }`}
                      >
                        <span>{label}</span>
                        <span className={on ? 'text-accent-hi' : 'text-muted/60'}>
                          {on ? (isPt ? 'Visível' : 'Shown') : isPt ? 'Oculto' : 'Hidden'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Hide Specific Anime / Manga */}
            <section className="space-y-3 rounded-2xl border border-line/15 bg-surface/85 p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-text">
                  {isPt ? 'Ocultar títulos específicos' : 'Hide specific titles'}
                </h2>
                <span className="font-mono text-xs text-muted">
                  {privacy.hiddenAnimeIds.length + privacy.hiddenMangaIds.length} {isPt ? 'ocultos' : 'hidden'}
                </span>
              </div>
              {controllableTitles.length ? (
                <div className="max-h-72 space-y-1.5 overflow-y-auto pe-1">
                  {controllableTitles.map((item) => {
                    const isHidden =
                      item.kind === 'anime'
                        ? privacy.hiddenAnimeIds.includes(item.id)
                        : privacy.hiddenMangaIds.includes(item.id);
                    return (
                      <button
                        key={`${item.kind}:${item.id}`}
                        type="button"
                        onClick={() => toggleHidden(item.kind, item.id)}
                        className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl border px-3 py-1.5 text-start text-xs transition-colors ${
                          isHidden
                            ? 'border-red-400/25 bg-red-500/5 text-muted line-through'
                            : 'border-line/15 bg-card/75 text-text hover:border-accent-hi/40'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold">{item.title}</p>
                          <p className="text-[10px] text-muted">{item.kind === 'manga' ? 'Mangá' : 'Anime'}</p>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 font-medium">
                          {isHidden ? (
                            <>
                              <EyeOff className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
                              <span className="text-red-300">{isPt ? 'Oculto' : 'Hidden'}</span>
                            </>
                          ) : (
                            <>
                              <Eye className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                              <span className="text-emerald-300">{isPt ? 'Visível' : 'Shown'}</span>
                            </>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-muted">
                  {isPt
                    ? 'Salve favoritos ou comece a assistir algum anime para escolher o que ocultar.'
                    : 'Add favorites or watch titles to manage per-title visibility.'}
                </p>
              )}
            </section>
          </div>

          {/* Share Box & Preview */}
          <div className="space-y-5">
            <section className="space-y-4 rounded-2xl border border-line/15 bg-surface/85 p-5">
              <h2 className="flex items-center gap-2 text-base font-semibold text-text">
                <Link2 className="h-4 w-4 text-accent-hi" aria-hidden="true" />
                <span>{isPt ? 'Compartilhar meu link' : 'Share my link'}</span>
              </h2>
              {privacy.isPublic ? (
                <>
                  <p className="text-xs text-muted">
                    {isPt
                      ? 'Seu perfil vai codificado no fragmento (#p=) do link — nenhum dado é gravado no servidor.'
                      : 'Your snapshot stays in the URL fragment (#p=) — nothing is stored on our server.'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void copyText(shareUrl, 'link')}
                      className="loft-btn loft-btn-primary"
                    >
                      {copiedLink ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
                      <span>{copiedLink ? (isPt ? 'Link copiado!' : 'Link copied!') : isPt ? 'Copiar link' : 'Copy link'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyText(shareCode, 'code')}
                      className="loft-btn loft-btn-secondary"
                    >
                      {copiedCode ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                      <span>{copiedCode ? (isPt ? 'Código copiado!' : 'Copied!') : isPt ? 'Copiar código' : 'Copy code'}</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => void inspectFriendToken(shareCode)}
                    className="loft-btn loft-btn-ghost loft-btn-sm"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isPt ? 'Pré-visualizar como colega vê' : 'Preview as friend sees it'}</span>
                  </button>
                </>
              ) : (
                <div className="rounded-xl border border-line/15 bg-card/60 p-4 text-xs text-muted">
                  {isPt
                    ? 'Seu perfil está privado agora. Clique em "Ativar compartilhamento" ao lado para liberar seu link.'
                    : 'Your profile is private. Click "Enable sharing" to generate your share link.'}
                </div>
              )}
            </section>

            {/* Quick Summary Card */}
            <section className={`rounded-2xl border bg-surface/85 p-5 ${myStats.rank.current.ringClass}`}>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
                {selfCreatorVerified && <Crown className="h-4 w-4 text-amber-300" aria-hidden="true" />}
                <span className={myStats.rank.current.badgeClass}>{getRankLabel(myStats.rank.current, locale)}</span>
              </div>
              <p className="mt-2 font-display text-xl font-bold text-text">
                {privacy.displayName || (isPt ? 'Otaku do Loft' : 'Loft Viewer')}
              </p>
              {privacy.bio && <p className="mt-1 text-xs text-muted">{privacy.bio}</p>}
              <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                <span>{builtPayload.favorites?.length ?? 0} favs</span>
                <span>·</span>
                <span>{builtPayload.watching?.length ?? 0} {isPt ? 'assistindo' : 'watching'}</span>
                <span>·</span>
                <span>{myStats.xp} XP</span>
              </div>
            </section>
          </div>
        </div>
      ) : (
        /* Friend Profile Viewer Tab */
        <div className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void inspectFriendToken(friendInput);
            }}
            className="flex flex-col gap-2.5 rounded-2xl border border-line/15 bg-surface/85 p-5 sm:flex-row"
          >
            <input
              type="text"
              value={friendInput}
              onChange={(e) => setFriendInput(e.target.value)}
              placeholder={
                isPt
                  ? 'Cole aqui o link compartilhado ou código LOFTP1:... do colega'
                  : 'Paste a shared profile link or LOFTP1:... code'
              }
              className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-line/20 bg-card px-3.5 text-xs text-text outline-none focus:border-accent-hi"
            />
            <button type="submit" className="loft-btn loft-btn-primary">
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>{isPt ? 'Abrir perfil' : 'Open profile'}</span>
            </button>
          </form>

          {friendError && <p className="text-sm font-medium text-amber-400">{friendError}</p>}

          {friendProfile ? (
            <div className="space-y-6">
              <section
                className={`rounded-2xl border bg-gradient-to-br from-surface via-card/90 to-surface p-6 ${
                  friendRank?.ringClass || 'border-line/20'
                }`}
              >
                <div className="flex flex-wrap items-center gap-4">
                  {friendProfile.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={friendProfile.avatar}
                      alt={friendProfile.name}
                      className="h-16 w-16 rounded-2xl object-cover ring-2 ring-line/25"
                    />
                  ) : (
                    <span className="grid h-16 w-16 place-items-center rounded-2xl bg-accent/20 text-accent-hi">
                      <Sparkles className="h-7 w-7" aria-hidden="true" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    {friendRank && (
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider">
                        {friendCreatorVerified && <Crown className="h-4 w-4 text-amber-300" aria-hidden="true" />}
                        <span className={friendRank.badgeClass}>{getRankLabel(friendRank, locale)}</span>
                        {friendProfile.level && (
                          <>
                            <span aria-hidden="true" className="text-line/40">·</span>
                            <span className="font-mono text-muted">Lv. {friendProfile.level}</span>
                          </>
                        )}
                      </div>
                    )}
                    <h2 className="mt-1 font-display text-2xl font-bold text-text">{friendProfile.name}</h2>
                    {friendProfile.bio && <p className="mt-0.5 text-sm text-muted">{friendProfile.bio}</p>}
                  </div>
                </div>

                {friendProfile.stats && (
                  <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
                    {[
                      [isPt ? 'Episódios' : 'Episodes', friendProfile.stats.episodes],
                      [isPt ? 'Horas' : 'Hours', `${friendProfile.stats.hours}h`],
                      [isPt ? 'Capítulos' : 'Chapters', friendProfile.stats.chapters],
                      [isPt ? 'Favoritos' : 'Favorites', friendProfile.stats.favorites],
                      [isPt ? 'Sequência' : 'Streak', `${friendProfile.stats.streak}d`]
                    ].map(([lbl, val]) => (
                      <div key={String(lbl)} className="rounded-xl border border-line/15 bg-card/75 p-3">
                        <p className="text-[11px] text-muted">{lbl}</p>
                        <p className="mt-1 font-display text-xl font-bold text-text tabular-nums">{val}</p>
                      </div>
                    ))}
                  </div>
                )}

                {friendProfile.topGenres?.length ? (
                  <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted">
                    <span className="font-semibold text-text">{isPt ? 'Gêneros:' : 'Genres:'}</span>
                    {friendProfile.topGenres.map((g, idx) => (
                      <span key={g}>
                        {idx > 0 && <span className="me-2 text-line/40">·</span>}
                        {g}
                      </span>
                    ))}
                  </div>
                ) : null}

                <p className="mt-4 flex items-center gap-1.5 text-[11px] text-emerald-300/90">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {isPt
                      ? 'Perfil filtrado com privacidade · conteúdo +18 sempre ocultado'
                      : 'Privacy-filtered profile · +18 content always excluded'}
                  </span>
                </p>
              </section>

              {(
                [
                  [isPt ? 'Favoritos' : 'Favorites', friendProfile.favorites],
                  [isPt ? 'Assistindo agora' : 'Watching now', friendProfile.watching],
                  [isPt ? 'Concluídos' : 'Completed', friendProfile.completed]
                ] as Array<[string, SharedMediaItem[] | undefined]>
              ).map(([title, list]) => {
                if (!list || !list.length) return null;
                return (
                  <section key={title} className="space-y-3">
                    <h3 className="text-lg font-semibold text-text">{title}</h3>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                      {list.map((item) => (
                        <Link
                          key={`${title}:${item.kind}:${item.id}`}
                          href={item.kind === 'manga' ? `/manga/${item.id}` : `/anime/${item.id}`}
                          className="group overflow-hidden rounded-xl border border-line/15 bg-card transition-colors hover:border-accent-hi/55"
                        >
                          <div className="aspect-[2/3] w-full overflow-hidden bg-raised">
                            <CoverImage
                              src={item.cover}
                              animeId={item.id}
                              mediaType={item.kind}
                              alt={item.title}
                              fallbackTitle={item.title}
                              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                          </div>
                          <p className="truncate px-2.5 py-2 text-xs font-semibold text-text group-hover:text-accent-hi">
                            {item.title}
                          </p>
                        </Link>
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-line/20 bg-surface/50 p-10 text-center text-sm text-muted">
              {isPt
                ? 'Cole acima o link ou código de um colega para ver o perfil público dele com segurança.'
                : 'Paste a friend’s link or code above to view their public profile safely.'}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
