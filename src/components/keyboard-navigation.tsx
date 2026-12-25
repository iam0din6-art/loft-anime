'use client';

import { useEffect } from 'react';
import { usePathname } from '@/i18n/navigation';

const CARD_SELECTOR = '[data-nav-card="true"]';
const TV_FOCUS_SELECTOR =
  '[data-nav-card="true"], header a[href], header button:not(:disabled), main a[href], main button:not(:disabled), main select:not(:disabled), main [role="tab"]:not(:disabled), footer a[href]';

function isEditableElement(el: Element | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

function isTvMode(): boolean {
  return typeof document !== 'undefined' && document.documentElement.getAttribute('data-device') === 'tv';
}

function getFocusableTargets(selector: string): HTMLElement[] {
  const nodes = Array.from(document.querySelectorAll<HTMLElement>(selector));
  return nodes.filter((el) => {
    if (el.offsetParent === null) return false;
    if (el.tabIndex < 0) return false;
    if (el.getAttribute('aria-hidden') === 'true') return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 6 && rect.height > 6;
  });
}

function getVisibleCards(): HTMLElement[] {
  return getFocusableTargets(CARD_SELECTOR);
}

function moveFocusSpatially(key: string) {
  const tv = isTvMode();
  const selector = tv ? TV_FOCUS_SELECTOR : CARD_SELECTOR;
  const targets = getFocusableTargets(selector);
  if (!targets.length) return;

  const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const current = tv
    ? active && targets.includes(active)
      ? active
      : active?.closest<HTMLElement>(selector) ?? null
    : active?.closest<HTMLElement>(CARD_SELECTOR) ?? null;

  // Enter navigation from body/document root on first arrow press
  if (!current) {
    if (active && active !== document.body && active !== document.documentElement) {
      return;
    }
    const target = getVisibleCards()[0] ?? targets[0];
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    return;
  }

  const curRect = current.getBoundingClientRect();
  const cx = curRect.left + curRect.width / 2;
  const cy = curRect.top + curRect.height / 2;

  let bestEl: HTMLElement | null = null;
  let bestScore = Infinity;

  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    const dir = key === 'ArrowRight' ? 1 : -1;
    let bestSameRowEl: HTMLElement | null = null;
    let bestSameRowScore = Infinity;

    for (const el of targets) {
      if (el === current || el.contains(current) || current.contains(el)) continue;
      const r = el.getBoundingClientRect();
      const dx = r.left + r.width / 2 - cx;
      if (dir * dx <= 8) continue;
      const dy = Math.abs(r.top + r.height / 2 - cy);
      const sameRow = dy < Math.max(curRect.height, r.height) * 0.72;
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
  for (const el of targets) {
    if (el === current || el.contains(current) || current.contains(el)) continue;
    const r = el.getBoundingClientRect();
    const dy = r.top + r.height / 2 - cy;
    if (dir * dy <= 8) continue;
    const dx = Math.abs(r.left + r.width / 2 - cx);
    const score = Math.abs(dy) + dx * 2.1;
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
        const tv = isTvMode();
        const onCard = active instanceof HTMLElement && Boolean(active.closest(CARD_SELECTOR));
        const onControl =
          tv &&
          active instanceof HTMLElement &&
          (active.tagName === 'BUTTON' || active.tagName === 'A' || active.getAttribute('role') === 'tab');
        const onBody = active === document.body || active === document.documentElement;
        if (!onCard && !onControl && !onBody) return;

        e.preventDefault();
        moveFocusSpatially(e.key);
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pathname]);

  // Gamepad API support (only polls while at least one controller is connected)
  useEffect(() => {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;

    let rafId: number | null = null;
    let lastNavTs = 0;
    const prevButtons = new Map<number, boolean[]>();

    function hasConnectedPad(): boolean {
      const pads = navigator.getGamepads();
      for (let i = 0; i < pads.length; i++) {
        if (pads[i]?.connected) return true;
      }
      return false;
    }

    function handlePadButton(btnIdx: number) {
      const isWatch = pathname.startsWith('/watch');
      if (btnIdx === 0) {
        if (isWatch) {
          const vid = document.querySelector('video');
          if (vid) {
            if (vid.paused) vid.play().catch(() => {});
            else vid.pause();
            return;
          }
        }
        const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        if (active && active !== document.body && active !== document.documentElement) {
          active.click();
        } else {
          const first = getVisibleCards()[0];
          if (first) {
            first.focus({ preventScroll: true });
            first.click();
          }
        }
        return;
      }

      if (btnIdx === 1) {
        window.dispatchEvent(new CustomEvent('loft:escape'));
        return;
      }

      if (btnIdx === 4 && isWatch) {
        window.dispatchEvent(new CustomEvent('loft:gamepad-ep', { detail: -1 }));
        return;
      }

      if (btnIdx === 5 && isWatch) {
        window.dispatchEvent(new CustomEvent('loft:gamepad-ep', { detail: 1 }));
        return;
      }

      if (btnIdx >= 12 && btnIdx <= 15) {
        if (isWatch) {
          if (btnIdx === 14) window.dispatchEvent(new CustomEvent('loft:hls-seek-delta', { detail: -15 }));
          else if (btnIdx === 15) window.dispatchEvent(new CustomEvent('loft:hls-seek-delta', { detail: 15 }));
          return;
        }
        const keyMap: Record<number, string> = {
          12: 'ArrowUp',
          13: 'ArrowDown',
          14: 'ArrowLeft',
          15: 'ArrowRight'
        };
        const dirKey = keyMap[btnIdx];
        if (dirKey) moveFocusSpatially(dirKey);
      }
    }

    function poll(now: number) {
      const pads = navigator.getGamepads();
      let anyConnected = false;

      for (let i = 0; i < pads.length; i++) {
        const pad = pads[i];
        if (!pad || !pad.connected) continue;
        anyConnected = true;

        const prev = prevButtons.get(i) || [];
        const next: boolean[] = [];

        for (let b = 0; b < pad.buttons.length; b++) {
          const pressed = Boolean(pad.buttons[b]?.pressed);
          next[b] = pressed;
          if (pressed && !prev[b]) {
            handlePadButton(b);
          }
        }
        prevButtons.set(i, next);

        const axX = pad.axes[0] ?? 0;
        const axY = pad.axes[1] ?? 0;
        if (now - lastNavTs > 220 && (Math.abs(axX) > 0.65 || Math.abs(axY) > 0.65)) {
          lastNavTs = now;
          if (pathname.startsWith('/watch')) {
            if (Math.abs(axX) > Math.abs(axY)) {
              window.dispatchEvent(
                new CustomEvent('loft:hls-seek-delta', { detail: axX > 0 ? 15 : -15 })
              );
            }
          } else {
            if (Math.abs(axX) >= Math.abs(axY)) {
              moveFocusSpatially(axX > 0 ? 'ArrowRight' : 'ArrowLeft');
            } else {
              moveFocusSpatially(axY > 0 ? 'ArrowDown' : 'ArrowUp');
            }
          }
        }
      }

      if (anyConnected) {
        rafId = window.requestAnimationFrame(poll);
      } else {
        rafId = null;
      }
    }

    function startPollingIfNeeded() {
      if (rafId === null && hasConnectedPad()) {
        rafId = window.requestAnimationFrame(poll);
      }
    }

    startPollingIfNeeded();
    window.addEventListener('gamepadconnected', startPollingIfNeeded);
    window.addEventListener('gamepaddisconnected', startPollingIfNeeded);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('gamepadconnected', startPollingIfNeeded);
      window.removeEventListener('gamepaddisconnected', startPollingIfNeeded);
    };
  }, [pathname]);

  return null;
}
