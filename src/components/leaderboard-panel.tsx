'use client';

import { useCallback, useEffect, useState } from 'react';
import { Trophy } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useAuth } from './auth-provider';

type LeaderboardRow = { nickname: string; points: number };
type LeaderboardData = {
  board: LeaderboardRow[];
  participant: { joined: boolean; nickname?: string; points?: number };
};

async function postLeaderboard(body: Record<string, string | number>) {
  const response = await fetch('/api/v1/leaderboard', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const result = (await response.json()) as { error?: string; awarded?: boolean; reason?: string };
  return { response, result };
}

export function LeaderboardPanel() {
  const locale = useLocale();
  const t = useTranslations('leaderboard');
  const { discordUser } = useAuth();
  const [data, setData] = useState<LeaderboardData | null>(null);
  const [nickname, setNickname] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [confirmingLeave, setConfirmingLeave] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/v1/leaderboard', { cache: 'no-store' });
      if (response.status === 503) {
        setData(null);
        setMessage(t('unavailable'));
        return;
      }
      if (!response.ok) throw new Error(`Leaderboard request failed (${response.status})`);
      const result = (await response.json()) as LeaderboardData;
      setData(result);
      if (result.participant.joined && result.participant.nickname) {
        setNickname(result.participant.nickname);
      }
    } catch {
      setMessage(t('unavailable'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load, discordUser?.id]);

  const save = async (action: 'join' | 'leave') => {
    setSaving(true);
    setMessage('');
    try {
      const { response, result } = await postLeaderboard(
        action === 'join' ? { action, nickname } : { action }
      );
      if (!response.ok) {
        setMessage(
          result.error === 'nickname_taken'
            ? t('nicknameTaken')
            : result.error === 'invalid_nickname'
              ? t('invalidNickname')
              : t('unavailable')
        );
        return;
      }
      setMessage(action === 'join' ? t('saved') : t('left'));
      await load();
    } catch (error) {
      console.error('Could not update leaderboard participation', error);
      setMessage(t('unavailable'));
    } finally {
      setSaving(false);
    }
  };

  const leave = () => {
    if (!confirmingLeave) {
      setConfirmingLeave(true);
      return;
    }
    setConfirmingLeave(false);
    void save('leave');
  };

  const joined = Boolean(data?.participant.joined);

  return (
    <section className="rounded-2xl border border-line/15 bg-surface/80 p-5 backdrop-blur-md">
      <h2 className="mb-2 flex items-center gap-2 text-sm font-bold text-text">
        <Trophy className="h-4 w-4 text-amber-400" aria-hidden="true" />
        {t('title')}
      </h2>
      <p className="mb-3 text-xs leading-relaxed text-muted">{t('description')}</p>
      <p className="mb-4 rounded-xl border border-line/15 bg-raised/40 p-3 text-xs leading-relaxed text-text/85">
        {t('privacy')}
      </p>

      {loading ? (
        <p className="text-sm text-muted">{t('loading')}</p>
      ) : (
        <div className="space-y-4">
          {discordUser ? (
            <>
              <div className="flex flex-col gap-2 sm:flex-row">
                <label className="sr-only" htmlFor="leaderboard-nickname">
                  {t('nickname')}
                </label>
                <input
                  id="leaderboard-nickname"
                  value={nickname}
                  onChange={(event) => setNickname(event.target.value)}
                  maxLength={24}
                  placeholder={t('nicknamePlaceholder')}
                  className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-line/20 bg-surface px-3 py-2 text-sm text-text outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
                />
                <button
                  type="button"
                  onClick={() => void save('join')}
                  disabled={saving}
                  className="min-h-[42px] rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hi disabled:opacity-50"
                >
                  {joined ? t('updateNickname') : t('join')}
                </button>
              </div>

              {joined && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-raised/50 p-3">
                  <p className="text-sm font-semibold text-text">
                    {t('yourPoints', { count: data?.participant.points ?? 0 })}
                  </p>
                  <div className="flex items-center gap-1.5">
                    {confirmingLeave && (
                      <button
                        type="button"
                        onClick={() => setConfirmingLeave(false)}
                        disabled={saving}
                        className="min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted hover:bg-raised disabled:opacity-50"
                      >
                        {locale.startsWith('pt') || locale.startsWith('es') ? 'Cancelar' : 'Cancel'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={leave}
                      disabled={saving}
                      className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50 ${
                        confirmingLeave
                          ? 'bg-red-500/20 text-red-300 hover:bg-red-500/30'
                          : 'text-red-400 hover:bg-red-500/10'
                      }`}
                    >
                      {confirmingLeave ? t('confirmLeave') : t('leave')}
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <p className="rounded-xl bg-raised/50 p-3 text-sm text-muted">{t('signInRequired')}</p>
          )}

          {message && <p role="status" className="text-xs text-amber-400">{message}</p>}

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">{t('topPlayers')}</h3>
            {data?.board.length ? (
              <ol className="space-y-1">
                {data.board.map((entry, index) => (
                  <li
                    key={entry.nickname}
                    className="flex items-center justify-between gap-3 rounded-lg bg-raised/35 px-3 py-2 text-sm"
                  >
                    <span className="min-w-0 truncate text-text">
                      <span className="me-2 font-mono text-xs text-muted">#{index + 1}</span>
                      {entry.nickname}
                    </span>
                    <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-accent-hi">
                      {entry.points}
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="rounded-xl bg-raised/35 p-3 text-sm text-muted">{t('empty')}</p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export function LeaderboardClaimButton({
  mediaType,
  mediaId,
  unitKey
}: {
  mediaType: 'anime' | 'manga';
  mediaId: number;
  unitKey: string;
}) {
  const t = useTranslations('leaderboard');
  const [joined, setJoined] = useState(false);
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/v1/leaderboard', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) return null;
        return (await response.json()) as LeaderboardData;
      })
      .then((result) => {
        if (!active) return;
        if (!result) {
          setStatus('unavailable');
          return;
        }
        setJoined(result.participant.joined);
        setStatus('ready');
      })
      .catch(() => {
        if (active) setStatus('unavailable');
      });
    return () => {
      active = false;
    };
  }, []);

  const claim = async () => {
    setSaving(true);
    setMessage('');
    try {
      const { response, result } = await postLeaderboard({ action: 'claim', mediaType, mediaId, unitKey });
      if (response.ok && result.awarded) {
        setMessage(t('claimed'));
      } else if (result.reason === 'already_counted') {
        setMessage(t('alreadyClaimed'));
      } else if (result.error === 'daily_limit_reached') {
        setMessage(t('dailyLimit'));
      } else if (result.error === 'leaderboard_join_required') {
        setJoined(false);
        setMessage(t('joinRequired'));
      } else {
        setMessage(t('unavailable'));
      }
    } catch (error) {
      console.error('Could not submit leaderboard completion', error);
      setMessage(t('unavailable'));
    } finally {
      setSaving(false);
    }
  };

  if (status === 'loading' || status === 'unavailable') return null;
  if (!joined) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => void claim()}
        disabled={saving}
        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-accent-hi hover:bg-raised disabled:opacity-50"
      >
        <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{mediaType === 'anime' ? t('markEpisodeComplete') : t('markChapterComplete')}</span>
      </button>
      {message && (
        <span role="status" className="px-2.5 text-[11px] text-amber-400">
          {message}
        </span>
      )}
    </div>
  );
}
