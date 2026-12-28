export function clampSubOffset(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(-10, Math.min(10, Math.round(value * 2) / 2));
}

export function readAnimeSubOffset(animeId?: number | null): number {
  if (!animeId || typeof window === 'undefined') return 0;
  try {
    const raw = localStorage.getItem(`loft_anime_sub_offset_${animeId}`);
    if (!raw) return 0;
    const parsed = Number(raw);
    return clampSubOffset(parsed);
  } catch {
    return 0;
  }
}

export function writeAnimeSubOffset(animeId: number | null | undefined, offset: number): number {
  const next = clampSubOffset(offset);
  if (!animeId || typeof window === 'undefined') return next;
  try {
    if (next === 0) localStorage.removeItem(`loft_anime_sub_offset_${animeId}`);
    else localStorage.setItem(`loft_anime_sub_offset_${animeId}`, String(next));
  } catch {
    // ignore storage errors
  }
  return next;
}
