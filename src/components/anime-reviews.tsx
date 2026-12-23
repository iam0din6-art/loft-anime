'use client';

import { useEffect, useState } from 'react';
import { MessageSquarePlus, Star, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useAuth } from './auth-provider';

interface ReviewItem {
  id: string;
  author: string;
  rating: number;
  text: string;
  createdAt: number;
}

export function AnimeReviews({ animeId, embedded = false }: { animeId: number; embedded?: boolean }) {
  const t = useTranslations('detail');
  const { viewer, discordUser } = useAuth();

  const storageKey = `loft_reviews_${animeId}`;
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [rating, setRating] = useState<number>(0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [text, setText] = useState('');

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as ReviewItem[];
        if (Array.isArray(parsed)) setReviews(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, [storageKey]);

  function persist(next: ReviewItem[]) {
    setReviews(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }

  function submitReview(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = text.trim();
    if (!rating || !cleaned) return;

    const authorName =
      viewer?.name ||
      discordUser?.global_name ||
      discordUser?.username ||
      t('guestReviewer');

    const item: ReviewItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      author: authorName,
      rating,
      text: cleaned.slice(0, 600),
      createdAt: Date.now()
    };

    persist([item, ...reviews]);
    setRating(0);
    setText('');
  }

  function deleteReview(id: string) {
    persist(reviews.filter((r) => r.id !== id));
  }

  const avg = reviews.length
    ? (reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length).toFixed(1)
    : null;

  return (
    <section className={`${embedded ? 'mt-0' : 'mt-10'} space-y-4`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-text">{t('reviewsTitle')}</h2>
        {avg && (
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 px-2.5 py-1 font-mono text-xs font-bold text-amber-300">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
            <span>{avg}</span>
            <span className="text-muted">({reviews.length})</span>
          </span>
        )}
      </div>

      {/* Review Composer */}
      <form
        onSubmit={submitReview}
        className="space-y-3 rounded-2xl border border-line/70 bg-surface/80 p-4"
      >
        <div className="flex items-center gap-1.5">
          {[1, 2, 3, 4, 5].map((star) => {
            const filled = (hoverRating || rating) >= star;
            return (
              <button
                key={star}
                type="button"
                onMouseEnter={() => setHoverRating(star)}
                onMouseLeave={() => setHoverRating(0)}
                onClick={() => setRating(star)}
                aria-label={`${star} stars`}
                className="p-0.5 transition-transform hover:scale-110"
              >
                <Star
                  className={`h-5 w-5 ${
                    filled ? 'fill-amber-400 text-amber-400' : 'text-muted/60'
                  }`}
                />
              </button>
            );
          })}
        </div>

        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          maxLength={600}
          placeholder={t('reviewPlaceholder')}
          className="w-full resize-none rounded-xl border border-line bg-bg/70 p-3 text-sm text-text outline-none transition-colors focus-visible:border-accent-hi"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-muted">{t('reviewDeviceHint')}</span>
          <button
            type="submit"
            disabled={!rating || !text.trim()}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-accent px-4 text-xs font-bold text-white transition-colors hover:bg-accent-hi disabled:opacity-40"
          >
            <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
            <span>{t('postReview')}</span>
          </button>
        </div>
      </form>

      {/* Review List */}
      {reviews.length === 0 ? (
        <p className="text-xs text-muted">{t('noReviewsYet')}</p>
      ) : (
        <div className="space-y-3">
          {reviews.map((rev) => (
            <article
              key={rev.id}
              className="rounded-xl border border-line/70 bg-surface/65 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-bold text-text">{rev.author}</span>
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`h-3 w-3 ${
                          rev.rating >= s ? 'fill-amber-400 text-amber-400' : 'text-muted/40'
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => deleteReview(rev.id)}
                  aria-label="Delete review"
                  className="grid h-7 w-7 place-items-center rounded-lg text-muted transition-colors hover:bg-red-500/15 hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-text/90">
                {rev.text}
              </p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
