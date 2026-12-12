'use client';

import { useEffect, useState } from 'react';
import { Check, Copy, ImageIcon, LayoutGrid, Play, RotateCcw, Sliders, Sparkles, Type, Upload } from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  ACCENT_PRESETS,
  type CardStyle,
  DEFAULT_PERSONALIZATION,
  type FontStyle,
  type GridDensity,
  type ParticlesLevel,
  type RadiusPreset,
  type UserPersonalization,
  applyPersonalization,
  decodeVisualPreset,
  encodeVisualPreset,
  loadPersonalization,
  sanitizeWallpaperUrl
} from '@/lib/personalization';

const MOOD_PRESETS: {
  id: string;
  label: string;
  swatch: string;
  patch: Partial<UserPersonalization>;
}[] = [
  {
    id: 'cyber',
    label: 'Cyber Loft',
    swatch: '#06b6d4',
    patch: { accentHex: '#06b6d4', radius: 'sharp', density: 'compact', cardStyle: 'framed', fontStyle: 'tech', particles: 'subtle' }
  },
  {
    id: 'editorial',
    label: 'Editorial',
    swatch: '#0193e9',
    patch: { accentHex: '', radius: 'rounded', density: 'balanced', cardStyle: 'minimal', fontStyle: 'editorial', particles: 'normal' }
  },
  {
    id: 'velvet',
    label: 'Midnight Velvet',
    swatch: '#8b5cf6',
    patch: { accentHex: '#8b5cf6', radius: 'soft', density: 'cozy', cardStyle: 'framed', fontStyle: 'modern', particles: 'normal' }
  },
  {
    id: 'sakura',
    label: 'Sakura Cozy',
    swatch: '#ec4899',
    patch: { accentHex: '#ec4899', radius: 'soft', density: 'cozy', cardStyle: 'glass', fontStyle: 'editorial', particles: 'rich' }
  }
];

export function PersonalStudioCard() {
  const t = useTranslations('settings.studio');
  const [pref, setPref] = useState<UserPersonalization>(DEFAULT_PERSONALIZATION);
  const [wallpaperDraft, setWallpaperDraft] = useState('');
  const [shareCodeInput, setShareCodeInput] = useState('');
  const [copiedPreset, setCopiedPreset] = useState(false);
  const [importFeedback, setImportFeedback] = useState<'ok' | 'err' | null>(null);

  useEffect(() => {
    const loaded = loadPersonalization();
    setPref(loaded);
    setWallpaperDraft(loaded.wallpaperUrl);
  }, []);

  function update(patch: Partial<UserPersonalization>) {
    const next = applyPersonalization({ ...pref, ...patch }, true);
    setPref(next);
  }

  function resetAll() {
    const reset = applyPersonalization(DEFAULT_PERSONALIZATION, true);
    setPref(reset);
    setWallpaperDraft('');
    setShareCodeInput('');
  }

  async function copyVisualPreset() {
    try {
      await navigator.clipboard.writeText(encodeVisualPreset(pref));
      setCopiedPreset(true);
      setTimeout(() => setCopiedPreset(false), 2500);
    } catch {
      /* ignore */
    }
  }

  function importVisualPreset() {
    const decoded = decodeVisualPreset(shareCodeInput);
    if (!decoded) {
      setImportFeedback('err');
      setTimeout(() => setImportFeedback(null), 2500);
      return;
    }
    const applied = applyPersonalization(decoded, true);
    setPref(applied);
    setWallpaperDraft(applied.wallpaperUrl);
    setShareCodeInput('');
    setImportFeedback('ok');
    setTimeout(() => setImportFeedback(null), 2500);
  }

  function replayEntrance() {
    window.dispatchEvent(new CustomEvent('loft:replay-entrance'));
  }

  const switchCls =
    'relative h-6 w-10 shrink-0 cursor-pointer appearance-none rounded-full border border-line/25 bg-raised transition-colors checked:border-accent checked:bg-accent before:absolute before:left-0.5 before:top-0.5 before:h-4 before:w-4 before:rounded-full before:bg-white before:shadow before:transition-transform checked:before:translate-x-4';

  return (
    <section className="rounded-2xl border border-line/15 bg-surface/80 p-5 backdrop-blur-md">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
            <Sliders className="h-4 w-4 text-accent-hi" aria-hidden="true" />
            {t('title')}
          </h2>
          <p className="mt-1 text-xs text-muted">{t('desc')}</p>
        </div>
        <button
          type="button"
          onClick={resetAll}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-line/20 bg-raised/70 px-3 py-1.5 text-xs font-semibold text-muted transition-colors hover:border-accent-hi/50 hover:text-text"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t('reset')}</span>
        </button>
      </div>

      <div className="flex flex-col gap-4">
        {/* 1-Click Mood Presets */}
        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted">{t('moodPresets')}</span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {MOOD_PRESETS.map((preset) => {
              const isMatch =
                pref.accentHex === (preset.patch.accentHex ?? '') &&
                pref.radius === preset.patch.radius &&
                pref.density === preset.patch.density &&
                pref.cardStyle === preset.patch.cardStyle &&
                pref.fontStyle === preset.patch.fontStyle;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => update(preset.patch)}
                  className={`inline-flex min-h-[38px] items-center justify-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                    isMatch
                      ? 'border-accent-hi bg-raised text-text ring-1 ring-accent-hi'
                      : 'border-line/20 bg-card/70 text-muted hover:border-line/40 hover:text-text'
                  }`}
                >
                  <span
                    className="h-3 w-3 shrink-0 rounded-full border border-white/30"
                    style={{ backgroundColor: preset.swatch }}
                  />
                  <span className="truncate">{preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Visual Preview Stage */}
        <div className="flex flex-wrap items-center gap-4 rounded-xl border border-line/15 bg-bg/65 p-3.5">
          <div className="card-grid w-[92px] shrink-0">
            <div className="group flex flex-col gap-1.5">
              <div className="loft-card-cap relative aspect-[2/3] overflow-hidden rounded-xl border border-line/20 bg-gradient-to-br from-accent/65 via-surface to-raised p-2">
                <span className="text-[10px] font-bold text-white/90">TV · 2026</span>
                <span className="absolute bottom-2 end-2 rounded bg-accent px-1.5 py-0.5 text-[9px] font-bold text-white">
                  ★ 8.9
                </span>
              </div>
              <h3 className="truncate text-[11px] font-semibold text-text">
                {pref.nickname.trim() ? `${pref.nickname.trim()} Loft` : 'Anime Loft'}
              </h3>
            </div>
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-xs font-semibold text-text">
              {t('livePreviewTitle')}
            </p>
            <p className="text-[11px] leading-relaxed text-muted">
              {t(`cardStyleOpts.${pref.cardStyle}`)} · {t(`radiusOpts.${pref.radius}`)} · {t(`densityOpts.${pref.density}`)} · {t(`fontStyleOpts.${pref.fontStyle}`)}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex min-h-[28px] items-center rounded-lg bg-accent px-2.5 text-[11px] font-semibold text-white">
                {t('applyPresetBtn')}
              </span>
              <span className="inline-flex min-h-[28px] items-center rounded-lg border border-accent-hi/40 bg-raised px-2.5 text-[11px] font-semibold text-accent-hi">
                {pref.accentHex || t('accentThemeDefault')}
              </span>
            </div>
          </div>
        </div>

        {/* Nickname */}
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-text">{t('nicknameLabel')}</span>
          <input
            type="text"
            maxLength={28}
            value={pref.nickname}
            onChange={(e) => update({ nickname: e.target.value })}
            placeholder={t('nicknamePlaceholder')}
            className="min-h-[42px] w-full rounded-xl border border-line/20 bg-card px-3 py-2 text-sm text-text outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
          />
        </label>

        {/* Custom Accent Color */}
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium text-text">{t('accentLabel')}</span>
          <div className="flex flex-wrap items-center gap-2">
            {ACCENT_PRESETS.map((preset) => {
              const active = pref.accentHex === preset.hex;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => update({ accentHex: preset.hex })}
                  aria-label={preset.id}
                  title={preset.id === 'theme' ? t('accentThemeDefault') : preset.hex}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-all ${
                    active
                      ? 'border-accent-hi bg-raised text-text ring-1 ring-accent-hi'
                      : 'border-line/20 bg-card/70 text-muted hover:text-text'
                  }`}
                >
                  {preset.hex ? (
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-white/30"
                      style={{ backgroundColor: preset.hex }}
                    />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                  )}
                  <span>{preset.hex ? preset.id : t('accentThemeDefault')}</span>
                </button>
              );
            })}

            <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-line/20 bg-card/70 px-3 text-xs font-semibold text-muted hover:text-text">
              <input
                type="color"
                value={pref.accentHex || '#0193e9'}
                onChange={(e) => update({ accentHex: e.target.value })}
                className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
                aria-label={t('accentCustomPicker')}
              />
              <span>{t('accentCustomPicker')}</span>
            </label>
          </div>
        </div>

        {/* Corner Radius + Grid Density */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">{t('radiusLabel')}</span>
            <div className="grid grid-cols-3 gap-1.5">
              {(['sharp', 'rounded', 'soft'] as RadiusPreset[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => update({ radius: r })}
                  className={`min-h-[38px] rounded-xl border px-2 py-1.5 text-xs font-semibold transition-colors ${
                    pref.radius === r
                      ? 'border-accent-hi bg-accent text-white'
                      : 'border-line/20 bg-card/70 text-muted hover:text-text'
                  }`}
                >
                  {t(`radiusOpts.${r}`)}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
              <LayoutGrid className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
              {t('densityLabel')}
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(['cozy', 'balanced', 'compact'] as GridDensity[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => update({ density: d })}
                  className={`min-h-[38px] rounded-xl border px-2 py-1.5 text-xs font-semibold transition-colors ${
                    pref.density === d
                      ? 'border-accent-hi bg-accent text-white'
                      : 'border-line/20 bg-card/70 text-muted hover:text-text'
                  }`}
                >
                  {t(`densityOpts.${d}`)}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Card Style + Typography */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">{t('cardStyleLabel')}</span>
            <div className="grid grid-cols-3 gap-1.5">
              {(['glass', 'minimal', 'framed'] as CardStyle[]).map((cs) => (
                <button
                  key={cs}
                  type="button"
                  onClick={() => update({ cardStyle: cs })}
                  className={`min-h-[38px] rounded-xl border px-2 py-1.5 text-xs font-semibold transition-colors ${
                    pref.cardStyle === cs
                      ? 'border-accent-hi bg-accent text-white'
                      : 'border-line/20 bg-card/70 text-muted hover:text-text'
                  }`}
                >
                  {t(`cardStyleOpts.${cs}`)}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
              <Type className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
              {t('fontStyleLabel')}
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(['modern', 'editorial', 'tech'] as FontStyle[]).map((fs) => (
                <button
                  key={fs}
                  type="button"
                  onClick={() => update({ fontStyle: fs })}
                  className={`min-h-[38px] rounded-xl border px-2 py-1.5 text-xs font-semibold transition-colors ${
                    pref.fontStyle === fs
                      ? 'border-accent-hi bg-accent text-white'
                      : 'border-line/20 bg-card/70 text-muted hover:text-text'
                  }`}
                >
                  {t(`fontStyleOpts.${fs}`)}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Particle Intensity */}
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted">{t('particlesLabel')}</span>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {(['off', 'subtle', 'normal', 'rich'] as ParticlesLevel[]).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => update({ particles: lvl })}
                className={`min-h-[38px] rounded-xl border px-2 py-1.5 text-xs font-semibold transition-colors ${
                  pref.particles === lvl
                    ? 'border-accent-hi bg-accent text-white'
                    : 'border-line/20 bg-card/70 text-muted hover:text-text'
                }`}
              >
                {t(`particlesOpts.${lvl}`)}
              </button>
            ))}
          </div>
        </div>

        {/* Toggles */}
        <div className="grid gap-2.5 border-t border-line/15 pt-3">
          <label className="flex cursor-pointer items-center justify-between gap-3">
            <span className="text-sm text-text">{t('seasonalDecorToggle')}</span>
            <input
              type="checkbox"
              checked={pref.seasonalDecor}
              onChange={(e) => update({ seasonalDecor: e.target.checked })}
              className={switchCls}
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between gap-3">
            <span className="text-sm text-text">{t('mascotVisibleToggle')}</span>
            <input
              type="checkbox"
              checked={pref.mascotVisible}
              onChange={(e) => update({ mascotVisible: e.target.checked })}
              className={switchCls}
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between gap-3">
            <span className="text-sm text-text">{t('compactHeaderToggle')}</span>
            <input
              type="checkbox"
              checked={pref.compactHeader}
              onChange={(e) => update({ compactHeader: e.target.checked })}
              className={switchCls}
            />
          </label>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex flex-1 cursor-pointer items-center justify-between gap-3">
              <span className="text-sm text-text">{t('entranceEffectToggle')}</span>
              <input
                type="checkbox"
                checked={pref.entranceEffect}
                onChange={(e) => update({ entranceEffect: e.target.checked })}
                className={switchCls}
              />
            </label>
            <button
              type="button"
              onClick={replayEntrance}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-line/20 bg-card px-2.5 py-1 text-xs font-semibold text-accent-hi transition-colors hover:border-accent-hi/50"
            >
              <Play className="h-3 w-3" aria-hidden="true" />
              <span>{t('replayEntranceBtn')}</span>
            </button>
          </div>
        </div>

        {/* Custom Wallpaper URL */}
        <div className="flex flex-col gap-2 border-t border-line/15 pt-3">
          <span className="flex items-center gap-1.5 text-sm font-medium text-text">
            <ImageIcon className="h-4 w-4 text-accent-hi" aria-hidden="true" />
            {t('wallpaperLabel')}
          </span>
          <div className="flex flex-wrap gap-2">
            <input
              type="url"
              value={wallpaperDraft}
              onChange={(e) => {
                const raw = e.target.value;
                setWallpaperDraft(raw);
                const clean = sanitizeWallpaperUrl(raw);
                if (!raw.trim() || clean) {
                  update({ wallpaperUrl: clean });
                }
              }}
              placeholder="https://images.unsplash.com/..."
              className="min-h-[42px] min-w-[200px] flex-1 rounded-xl border border-line/20 bg-card px-3 py-2 text-sm text-text outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
            />
            {pref.wallpaperUrl && (
              <button
                type="button"
                onClick={() => {
                  setWallpaperDraft('');
                  update({ wallpaperUrl: '' });
                }}
                className="min-h-[42px] rounded-xl border border-line/20 bg-raised px-3 text-xs font-semibold text-muted hover:text-text"
              >
                {t('wallpaperClear')}
              </button>
            )}
          </div>
          {pref.wallpaperUrl && (
            <label className="flex items-center justify-between gap-3 text-xs text-muted">
              <span>{t('wallpaperOpacity')} ({pref.wallpaperOpacity}%)</span>
              <input
                type="range"
                min={8}
                max={45}
                value={pref.wallpaperOpacity}
                onChange={(e) => update({ wallpaperOpacity: Number(e.target.value) })}
                className="w-40 accent-[rgb(var(--c-accent))]"
              />
            </label>
          )}
        </div>

        {/* Shareable Visual Preset Code */}
        <div className="flex flex-col gap-2 border-t border-line/15 pt-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted">{t('sharePresetLabel')}</span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={copyVisualPreset}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line/20 bg-raised px-3 text-xs font-semibold text-text transition-colors hover:border-accent-hi/50"
            >
              {copiedPreset ? <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />}
              <span>{copiedPreset ? t('presetCopied') : t('copyPresetBtn')}</span>
            </button>
            <input
              type="text"
              value={shareCodeInput}
              onChange={(e) => setShareCodeInput(e.target.value)}
              placeholder={t('pastePresetPlaceholder')}
              className="min-h-[38px] min-w-[160px] flex-1 rounded-xl border border-line/20 bg-card px-3 text-xs text-text outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
            />
            <button
              type="button"
              onClick={importVisualPreset}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-accent px-3 text-xs font-semibold text-white transition-colors hover:bg-accent-hi"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('applyPresetBtn')}</span>
            </button>
          </div>
          {importFeedback && (
            <p className={`text-xs font-medium ${importFeedback === 'ok' ? 'text-emerald-400' : 'text-rose-400'}`}>
              {importFeedback === 'ok' ? t('presetApplied') : t('presetInvalid')}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
