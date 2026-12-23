'use client';

import { useEffect, useState } from 'react';
import { Check, Palette, Plus, RotateCcw, Trash2, Users } from 'lucide-react';
import { useLocale } from 'next-intl';

interface LocalProfileSnapshot {
  id: string;
  name: string;
  updatedAt: number;
  data: Record<string, string>;
}

const PROFILES_KEY = 'loft_local_profiles_v1';
const ACTIVE_PROFILE_KEY = 'loft_active_profile_v1';
const CUSTOM_ACCENT_KEY = 'loft_custom_accent_rgb_v1';

const PROFILE_KEYS = [
  'loft_favs',
  'loft_manga_favs',
  'loft_continue',
  'loft_manga_progress',
  'loft_theme',
  'loft_local_statuses_v1',
  'loft_local_manga_statuses_v1'
];

const ACCENT_PRESETS = [
  { label: 'Default', hex: '', rgb: '' },
  { label: 'Crimson', hex: '#e11d48', rgb: '225 29 72' },
  { label: 'Sky', hex: '#0284c7', rgb: '2 132 199' },
  { label: 'Violet', hex: '#7c3aed', rgb: '124 58 237' },
  { label: 'Emerald', hex: '#059669', rgb: '5 150 105' },
  { label: 'Amber', hex: '#d97706', rgb: '217 119 6' },
  { label: 'Rose', hex: '#ec4899', rgb: '236 72 153' }
];

function snapshotCurrentData(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of PROFILE_KEYS) {
    try {
      const v = localStorage.getItem(k);
      if (v !== null) out[k] = v;
    } catch {
      // ignore
    }
  }
  return out;
}

function applyAccentOverride(rgb: string) {
  if (typeof document === 'undefined') return;
  if (!rgb) {
    document.documentElement.style.removeProperty('--c-accent');
    document.documentElement.style.removeProperty('--c-accent-hi');
  } else {
    document.documentElement.style.setProperty('--c-accent', rgb);
    document.documentElement.style.setProperty('--c-accent-hi', rgb);
  }
}

export function LocalProfilesPanel() {
  const locale = useLocale();
  const isPt = locale.startsWith('pt');
  const [profiles, setProfiles] = useState<LocalProfileSnapshot[]>([]);
  const [activeId, setActiveId] = useState('');
  const [newName, setNewName] = useState('');
  const [accentRgb, setAccentRgb] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    try {
      const raw = localStorage.getItem(PROFILES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as LocalProfileSnapshot[];
        if (Array.isArray(parsed)) setProfiles(parsed);
      }
      setActiveId(localStorage.getItem(ACTIVE_PROFILE_KEY) || '');
      const savedAccent = localStorage.getItem(CUSTOM_ACCENT_KEY) || '';
      setAccentRgb(savedAccent);
      if (savedAccent) applyAccentOverride(savedAccent);
    } catch {
      // ignore
    }
  }, []);

  function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    const clean = newName.trim().slice(0, 24);
    if (!clean) return;
    const snap: LocalProfileSnapshot = {
      id: `p_${Date.now().toString(36)}`,
      name: clean,
      updatedAt: Date.now(),
      data: snapshotCurrentData()
    };
    const next = [...profiles, snap];
    setProfiles(next);
    setActiveId(snap.id);
    setNewName('');
    try {
      localStorage.setItem(PROFILES_KEY, JSON.stringify(next));
      localStorage.setItem(ACTIVE_PROFILE_KEY, snap.id);
    } catch {
      // ignore
    }
    setMsg(isPt ? `Perfil "${clean}" salvo neste aparelho!` : `Profile "${clean}" saved!`);
  }

  function loadProfile(profile: LocalProfileSnapshot) {
    // Save current active profile first if any
    const updated = profiles.map((p) =>
      p.id === activeId ? { ...p, updatedAt: Date.now(), data: snapshotCurrentData() } : p
    );
    try {
      localStorage.setItem(PROFILES_KEY, JSON.stringify(updated));
      localStorage.setItem(ACTIVE_PROFILE_KEY, profile.id);
      for (const k of PROFILE_KEYS) {
        if (profile.data[k] !== undefined) localStorage.setItem(k, profile.data[k]);
        else localStorage.removeItem(k);
      }
      window.location.reload();
    } catch {
      // ignore
    }
  }

  function removeProfile(id: string) {
    const next = profiles.filter((p) => p.id !== id);
    setProfiles(next);
    try {
      localStorage.setItem(PROFILES_KEY, JSON.stringify(next));
      if (activeId === id) {
        localStorage.removeItem(ACTIVE_PROFILE_KEY);
        setActiveId('');
      }
    } catch {
      // ignore
    }
  }

  function pickAccent(rgb: string) {
    setAccentRgb(rgb);
    applyAccentOverride(rgb);
    try {
      if (rgb) localStorage.setItem(CUSTOM_ACCENT_KEY, rgb);
      else localStorage.removeItem(CUSTOM_ACCENT_KEY);
    } catch {
      // ignore
    }
  }

  return (
    <div className="mt-10 grid gap-6 border-t border-line/15 pt-8 lg:grid-cols-2">
      {/* Local Profiles */}
      <section className="space-y-4 rounded-2xl border border-line/15 bg-surface/85 p-5 backdrop-blur-sm sm:p-6">
        <div>
          <h2 className="flex items-center gap-2 font-display text-lg font-bold tracking-tight text-text">
            <Users className="h-5 w-5 text-accent-hi" aria-hidden="true" />
            <span>{isPt ? 'Perfis locais neste aparelho' : 'Local device profiles'}</span>
          </h2>
          <p className="mt-1 text-xs text-muted">
            {isPt
              ? 'Ideal para TV ou PC compartilhado: salve e alterne históricos, favoritos e tema sem criar conta.'
              : 'Great for shared TVs or PCs: save and swap history, favorites, and themes locally.'}
          </p>
        </div>

        <form onSubmit={saveProfile} className="flex gap-2">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={isPt ? 'Ex.: Sala / TV, João, Convidado...' : 'e.g. Living Room TV, Alex...'}
            className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-line/20 bg-card px-3 text-sm text-text outline-none transition-colors focus:border-accent-hi focus:ring-2 focus:ring-accent-hi/20"
          />
          <button
            type="submit"
            disabled={!newName.trim()}
            className="loft-btn loft-btn-primary loft-btn-sm shrink-0 disabled:opacity-45"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isPt ? 'Salvar' : 'Save'}</span>
          </button>
        </form>

        {profiles.length > 0 && (
          <div className="space-y-2">
            {profiles.map((p) => {
              const isActive = p.id === activeId;
              return (
                <div
                  key={p.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 transition-colors ${
                    isActive ? 'border-accent-hi bg-accent/10' : 'border-line/15 bg-card/80 hover:border-line/35'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => loadProfile(p)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-start text-sm font-semibold text-text hover:text-accent-hi"
                  >
                    {isActive && <Check className="h-4 w-4 shrink-0 text-accent-hi" aria-hidden="true" />}
                    <span className="truncate">{p.name}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeProfile(p.id)}
                    aria-label="Delete"
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
        {msg && <p className="text-xs font-medium text-emerald-400">{msg}</p>}
      </section>

      {/* Custom Accent Color Override */}
      <section className="space-y-4 rounded-2xl border border-line/15 bg-surface/85 p-5 backdrop-blur-sm sm:p-6">
        <div>
          <h2 className="flex items-center gap-2 font-display text-lg font-bold tracking-tight text-text">
            <Palette className="h-5 w-5 text-accent-hi" aria-hidden="true" />
            <span>{isPt ? 'Cor de destaque personalizada' : 'Custom accent color'}</span>
          </h2>
          <p className="mt-1 text-xs text-muted">
            {isPt
              ? 'Combine qualquer um dos 11 temas prontos com a sua cor de destaque favorita.'
              : 'Override the accent highlight color on top of any of the 11 themes.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {ACCENT_PRESETS.map((preset) => {
            const active = accentRgb === preset.rgb;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => pickAccent(preset.rgb)}
                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-accent-hi bg-accent/15 text-text'
                    : 'border-line/15 bg-card/80 text-muted hover:border-line/35 hover:text-text'
                }`}
              >
                {preset.hex ? (
                  <span className="h-3 w-3 rounded-full" style={{ backgroundColor: preset.hex }} aria-hidden="true" />
                ) : (
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                )}
                <span>{preset.label}</span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
