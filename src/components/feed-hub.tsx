'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, Heart, Play, Radio, Rss, Send } from 'lucide-react';
import { useLocale } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useAuth } from './auth-provider';
import { CoverImage } from './cover-image';
import { openJukeboxWithQuery } from './jukebox-player';

interface FeedItem {
  id: number;
  mediaId: number;
  title: string;
  episode: number;
  airingAt: number;
  airingIso: string;
  link: string;
  cover: string;
  format: string | null;
  score: number | null;
}

export function FeedHub({ initialItems }: { initialItems: FeedItem[] }) {
  const locale = useLocale();
  const isPt = locale.startsWith('pt');
  const isEs = locale.startsWith('es');
  const { favs, continueMap, localStatuses } = useAuth();

  const [myListOnly, setMyListOnly] = useState(false);
  const [origin, setOrigin] = useState('');
  const [copiedRss, setCopiedRss] = useState(false);
  const [copiedDiscord, setCopiedDiscord] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [webhookMsg, setWebhookMsg] = useState('');
  const [sendingWebhook, setSendingWebhook] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') setOrigin(window.location.origin);
  }, []);

  const myIds = useMemo(() => {
    const s = new Set<number>();
    for (const f of favs) if (f?.id) s.add(f.id);
    for (const c of Object.values(continueMap)) if (c?.id) s.add(c.id);
    for (const st of Object.values(localStatuses)) if (st?.mediaId) s.add(st.mediaId);
    return Array.from(s);
  }, [favs, continueMap, localStatuses]);

  const myIdSet = useMemo(() => new Set(myIds), [myIds]);

  const visibleItems = useMemo(() => {
    const base = myListOnly ? initialItems.filter((it) => myIdSet.has(it.mediaId)) : initialItems;
    return base.slice(0, 48);
  }, [initialItems, myListOnly, myIdSet]);

  const rssPath =
    myListOnly && myIds.length > 0
      ? `/api/v1/feed?ids=${myIds.slice(0, 100).join(',')}`
      : '/api/v1/feed';
  const rssFullUrl = origin ? `${origin}${rssPath}` : rssPath;

  const discordPayload = useMemo(() => {
    const sample = visibleItems.slice(0, 5);
    return {
      username: 'Anime Loft Feed',
      embeds: [
        {
          title: isPt ? 'Próximos episódios no Anime Loft' : 'Upcoming episodes on Anime Loft',
          color: 14753096,
          fields: sample.map((it) => ({
            name: `${it.title} — EP ${it.episode}`,
            value: `<t:${it.airingAt}:R> · [Assistir](${origin ? `${origin}/watch/${it.mediaId}?ep=${it.episode}` : `/watch/${it.mediaId}?ep=${it.episode}`})`,
            inline: false
          }))
        }
      ]
    };
  }, [visibleItems, isPt, origin]);

  function copyText(text: string, which: 'rss' | 'discord') {
    navigator.clipboard
      ?.writeText(text)
      .then(() => {
        if (which === 'rss') {
          setCopiedRss(true);
          setTimeout(() => setCopiedRss(false), 1800);
        } else {
          setCopiedDiscord(true);
          setTimeout(() => setCopiedDiscord(false), 1800);
        }
      })
      .catch(() => {});
  }

  async function sendDiscordTest(e: React.FormEvent) {
    e.preventDefault();
    const url = webhookUrl.trim();
    if (!url.startsWith('https://discord.com/api/webhooks/') && !url.startsWith('https://discordapp.com/api/webhooks/')) {
      setWebhookMsg(
        isPt
          ? 'Cole uma URL válida de webhook do Discord (https://discord.com/api/webhooks/...).'
          : 'Enter a valid Discord webhook URL.'
      );
      return;
    }
    setSendingWebhook(true);
    setWebhookMsg('');
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(discordPayload)
      });
      if (res.ok || res.status === 204) {
        setWebhookMsg(isPt ? 'Alerta enviado para o seu canal do Discord!' : 'Sent to your Discord channel!');
      } else {
        setWebhookMsg(isPt ? `Discord retornou erro (${res.status}).` : `Discord returned ${res.status}.`);
      }
    } catch {
      setWebhookMsg(isPt ? 'Não foi possível enviar diretamente (tente copiar o JSON).' : 'Could not send directly (try copying the JSON).');
    } finally {
      setSendingWebhook(false);
    }
  }

  return (
    <div className="wrap space-y-8 py-8 md:py-12">
      <div className="flex flex-col gap-4 border-b border-line/15 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-hi">
            <Rss className="h-4 w-4" aria-hidden="true" />
            <span>RSS & Discord Feed</span>
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-text sm:text-4xl">
            {isPt ? 'Feed de Lançamentos' : isEs ? 'Feed de Estrenos' : 'Release Feed'}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted md:text-base">
            {isPt
              ? 'Acompanhe os próximos episódios ao vivo, assine via leitor RSS ou envie alertas direto para o seu servidor no Discord.'
              : 'Follow upcoming episodes live, subscribe with any RSS reader, or push alerts straight to your Discord server.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => openJukeboxWithQuery()}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border border-line/20 bg-surface px-4 text-xs font-semibold text-text transition-colors hover:border-accent-hi/50 hover:text-accent-hi focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
        >
          <Radio className="h-4 w-4 text-accent-hi" aria-hidden="true" />
          <span>{isPt ? 'Abrir Jukebox' : 'Open Jukebox'}</span>
        </button>
      </div>

      {/* RSS & Discord Controls */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="space-y-3 rounded-2xl border border-line/15 bg-surface/85 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-text">
              {isPt ? 'Link RSS 2.0 (XML)' : 'RSS 2.0 Feed URL'}
            </h2>
            <button
              type="button"
              onClick={() => setMyListOnly((v) => !v)}
              aria-pressed={myListOnly}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi ${
                myListOnly
                  ? 'border-accent-hi bg-accent text-white'
                  : 'border-line/20 bg-card text-muted hover:text-text'
              }`}
            >
              <Heart className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isPt ? 'Só Minha Lista' : 'My List Only'}</span>
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              readOnly
              value={rssFullUrl}
              aria-label="RSS URL"
              className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-line/20 bg-card px-3 font-mono text-xs text-text outline-none"
            />
            <button
              type="button"
              onClick={() => copyText(rssFullUrl, 'rss')}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-semibold text-white hover:bg-accent-hi focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
            >
              {copiedRss ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              <span>{copiedRss ? (isPt ? 'Copiado' : 'Copied') : (isPt ? 'Copiar' : 'Copy')}</span>
            </button>
            <a
              href={rssPath}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl border border-line/20 bg-card px-3 text-xs font-semibold text-text hover:border-accent-hi/50"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>XML</span>
            </a>
          </div>
        </section>

        <section className="space-y-3 rounded-2xl border border-line/15 bg-surface/85 p-5">
          <h2 className="font-display text-base font-bold text-text">
            {isPt ? 'Enviar alerta para Discord Webhook' : 'Discord Webhook Alert'}
          </h2>
          <form onSubmit={sendDiscordTest} className="flex flex-wrap gap-2">
            <input
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://discord.com/api/webhooks/..."
              className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-line/20 bg-card px-3 font-mono text-xs text-text outline-none focus:border-accent-hi"
            />
            <button
              type="submit"
              disabled={sendingWebhook || !webhookUrl.trim()}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-semibold text-white hover:bg-accent-hi disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isPt ? 'Enviar' : 'Send'}</span>
            </button>
            <button
              type="button"
              onClick={() => copyText(JSON.stringify(discordPayload, null, 2), 'discord')}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-line/20 bg-card px-3 text-xs font-semibold text-text hover:border-accent-hi/50"
            >
              {copiedDiscord ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              <span>JSON</span>
            </button>
          </form>
          {webhookMsg && <p className="text-xs font-medium text-accent-hi">{webhookMsg}</p>}
        </section>
      </div>

      {/* Live Feed List */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between border-b border-line/10 pb-2.5">
          <h2 className="font-display text-xl font-bold text-text">
            {isPt ? 'Lançamentos nesta semana' : 'This week’s releases'}
          </h2>
          <span className="font-mono text-xs tabular-nums text-muted">{visibleItems.length}</span>
        </div>

        {visibleItems.length === 0 ? (
          <p className="rounded-2xl border border-line/15 bg-surface/75 p-8 text-center text-sm text-muted">
            {myListOnly
              ? isPt
                ? 'Nenhum anime da sua lista tem episódio previsto nesta semana.'
                : 'None of your saved titles have an episode airing this week.'
              : isPt
                ? 'Sem itens no feed no momento.'
                : 'No feed items available right now.'}
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleItems.map((item) => {
              const dt = new Date(item.airingAt * 1000).toLocaleString(locale, {
                weekday: 'short',
                day: '2-digit',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit'
              });
              return (
                <Link
                  key={`${item.id}-${item.episode}`}
                  href={`/watch/${item.mediaId}?ep=${item.episode}`}
                  className="group flex min-h-[84px] items-center gap-3.5 rounded-2xl border border-line/15 bg-surface/85 p-3 transition-all hover:border-accent-hi/55 hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
                >
                  <div className="h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-card">
                    <CoverImage
                      src={item.cover}
                      animeId={item.mediaId}
                      alt={item.title}
                      fallbackTitle={item.title}
                      loading="eager"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="truncate font-display text-sm font-bold text-text group-hover:text-accent-hi">
                      {item.title}
                    </p>
                    <p className="font-mono text-xs font-semibold text-accent-hi">
                      EP {item.episode}
                      {item.score ? ` · ★ ${(item.score / 10).toFixed(1)}` : ''}
                    </p>
                    <p className="truncate text-[11px] text-muted">{dt}</p>
                  </div>
                  <Play className="h-4 w-4 shrink-0 fill-current text-muted transition-colors group-hover:text-accent-hi" aria-hidden="true" />
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
