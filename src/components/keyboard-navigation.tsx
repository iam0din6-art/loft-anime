'use client';

import { useEffect } from 'react';
import { usePathname } from '@/i18n/navigation';

const CARD_SELECTOR = '[data-nav-card="true"]';

function isEditableElement(el: Element | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

function getVisibleCards(): HTMLElement[] {
  const nodes = Array.from(document.querySelectorAll<HTMLElement>(CARD_SELECTOR));
  return nodes.filter((el) => {
    if (el.offsetParent === null) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 4 && rect.height > 4;
  });
}

function moveFocusSpatially(key: string) {
  const cards = getVisibleCards();
  if (!cards.length) return;

  const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const currentCard = active?.closest<HTMLElement>(CARD_SELECTOR) ?? null;

  // Enter the grid from body/document root on first arrow press
  if (!currentCard) {
    if (active && active !== document.body && active !== document.documentElement) {
      return;
    }
    const target = cards[0];
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    return;
  }

  const curRect = currentCard.getBoundingClientRect();
  const cx = curRect.left + curRect.width / 2;
  const cy = curRect.top + curRect.height / 2;

  let bestEl: HTMLElement | null = null;
  let bestScore = Infinity;

  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    const dir = key === 'ArrowRight' ? 1 : -1;
    let bestSameRowEl: HTMLElement | null = null;
    let bestSameRowScore = Infinity;

    for (const el of cards) {
      if (el === currentCard) continue;
      const r = el.getBoundingClientRect();
      const dx = r.left + r.width / 2 - cx;
      if (dir * dx <= 10) continue;
      const dy = Math.abs(r.top + r.height / 2 - cy);
      const sameRow = dy < Math.max(curRect.height, r.height) * 0.65;
      const score = Math.abs(dx) + dy * 3.2;

      if (sameRow && score < bestSameRowScore) {
        bestSameRowScore = score;
        bestSameRowEl = el;
      } else if (score < bestScore) {
        bestScore = score;
        bestEl = el;
      }
    }

    const winner = bestSameRowEl ?? bestEl;
    if (winner) {
      winner.focus({ preventScroll: true });
      winner.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    }
    return;
  }

  const dir = key === 'ArrowDown' ? 1 : -1;
  for (const el of cards) {
    if (el === currentCard) continue;
    const r = el.getBoundingClientRect();
    const dy = r.top + r.height / 2 - cy;
    if (dir * dy <= 10) continue;
    const dx = Math.abs(r.left + r.width / 2 - cx);
    const score = Math.abs(dy) + dx * 2.2;
    if (score < bestScore) {
      bestScore = score;
      bestEl = el;
    }
  }

  if (bestEl) {
    bestEl.focus({ preventScroll: true });
    bestEl.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }
}

export function KeyboardNavigation() {
  const pathname = usePathname();

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.defaultPrevented) return;

      if (e.key === 'Escape') {
        window.dispatchEvent(new CustomEvent('loft:escape'));
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (pathname.startsWith('/watch')) return;
      if (isEditableElement(document.activeElement)) return;
      if (document.querySelector('[data-loft-modal="true"]')) return;

      const lower = e.key.toLowerCase();
      if (lower === 's' || e.key === '/') {
        const searchInput = document.querySelector<HTMLInputElement>('[data-loft-search="true"]');
        if (searchInput) {
          e.preventDefault();
          searchInput.focus();
          searchInput.select();
        }
        return;
      }

      if (lower === 'k' || lower === 'y') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('loft:toggle-mascot'));
        return;
      }

      if (
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight'
      ) {
        const active = document.activeElement;
        const onCard = active instanceof HTMLElement && Boolean(active.closest(CARD_SELECTOR));
        const onBody = active === document.body || active === document.documentElement;
        if (!onCard && !onBody) return;

        e.preventDefault();
        moveFocusSpatially(e.key);
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pathname]);

  return null;
}
