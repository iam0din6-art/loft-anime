'use client';

import { useState } from 'react';
import { Dices, Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';

export function SurpriseButton() {
  const t = useTranslations('actions');
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function pick() {
    setLoading(true);
    try {
      const nsfw = document.cookie.includes('loft_nsfw=1');
      const adultArg = nsfw ? '' : ',isAdult:false';
      const page = 1 + Math.floor(Math.random() * 12);
      const res = await fetch('https://graphql.anilist.co', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          query: `query($p:Int){Page(page:$p,perPage:50){media(type:ANIME,sort:POPULARITY_DESC,averageScore_greater:70${adultArg}){id}}}`,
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
    <button
      type="button"
      onClick={pick}
      disabled={loading}
      aria-label={t('surprise')}
      title={t('surprise')}
      className="grid h-10 w-10 place-items-center rounded-xl bg-raised text-text transition-colors hover:bg-accent/20 disabled:opacity-50"
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Dices className="h-4 w-4" aria-hidden="true" />}
    </button>
  );
}