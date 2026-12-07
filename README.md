<div align="center">

<img src="./public/assets/og.png" alt="Anime Loft Banner" width="760" />

# 🌸 Anime Loft

**Every season, every story. A quiet loft to watch it all.**

A calm, minimalist, ad-free anime streaming, **Manga & Manhwa reading**, and discovery web app with responsive multi-device layouts (`PC`, `Mobile`, `TV`), a dynamic ambient particle backdrop, **10 curated visual themes**, a built-in serverless API (`/api/v1`), **VidNest-style clean HLS 1–4 streams + 12-language Audio/VTT picker**, **Loft Guardian 24/7 health monitor**, Watch Party sync rooms + live chat, offline episode & manga vault, two-way AniList / MAL / Kitsu / Simkl tracking, automatic Discord Rich Presence, discrete parental gate, universal **Android Mobile & TV APK** builds, and selectable interactive chibi companions.

[![License: MIT](https://img.shields.io/badge/License-MIT-0193e9.svg)](./LICENSE)
[![Next.js 14](https://img.shields.io/badge/Next.js-14-000000.svg)](https://nextjs.org/)
[![24/7 Site Monitor](https://img.shields.io/badge/Loft%20Guardian-24%2F7%20Monitor-10b981.svg)](./.github/workflows/site-monitor.yml)
[![Android & TV APK](https://img.shields.io/badge/Android%20%26%20TV-Universal%20APK-3DDC84.svg)](./.github/workflows/build-shells.yml)
[![Languages](https://img.shields.io/badge/Languages-12%20Locales-6366f1.svg)](./docs/ARCHITECTURE.md)
[![Non-Hosting Notice](https://img.shields.io/badge/Policy-DMCA%20Safe%20Harbor-10b981.svg)](./DMCA.md)

</div>

---

## 📱 Supported Platforms

| Platform | Delivery | Highlights |
| :--- | :--- | :--- |
| **PC (Windows · macOS · Linux)** | Web / Installable PWA | Windowed desktop mode, keyboard shortcuts, Discord IPC bridge, offline vault |
| **Mobile (Android · iOS)** | PWA + Universal `.apk` | Mobile transport controls, single/double-tap gestures, IndexedDB offline episodes & manga |
| **TV (Android TV · Google TV · Fire TV)** | TV Web Mode + Universal `.apk` | `LEANBACK_LAUNCHER` home banner, D-pad remote focus, overscan-safe cinema UI |

---

## ✨ Highlights & New in v2.6.2

- **True Fullscreen Auto-Hide & Touch Gestures**: Fullscreen locks strictly onto the video theater stage (zero stuck headers or bars), auto-hides controls after `2.6s`, and supports mobile single-tap HUD toggle plus left/right/center double-tap (`±15s` / play-pause).
- **VidNest-Style Audio & 12-Language Subtitle Matrix (`HLS 1–4`)**: Clean raw Japanese and dedicated English dub streams free of burned-in caption collisions, paired with a unified in-dock Audio + 12-language WebVTT toggle across all supported languages (`pt`, `en`, `es`, `fr`, `de`, `ja`, `ko`, `ru`, `zh`, `ar`, `hi`, `bn`).
- **Loft Guardian 24/7 Monitor, Helper & Per-Tab Maintenance**: Live `/api/v1/health` diagnostics accessible from the Companion dock, Settings, and Footer, with 1-click browser self-repair (Cache/SW refresh, HLS reset, diagnostic JSON export), per-tab maintenance flags (`NEXT_PUBLIC_MAINTENANCE_SECTIONS`), and an automated 6-hour GitHub Actions watchdog.
- **Hardened Multi-Source Manga & Manhwa Indexer (`/manga`)**: Cross-matches MangaDex titles via MyAnimeList ID (`links.mal`) + fuzzy token overlap alongside resilient WeebCentral chapter parsing (up to 2,000 chapters), Year & Status filters, sticky reading progress bar, brightness dimmer (`60%`–`110%`), and offline chapter downloads.
- **10 Themes + Daily `#1`–`#6` Spotlights & Ambient Backdrop**: `Dark`, `Anilili`, `Animeflix`, `OLED`, `Sakura`, `Emerald`, `Sunset`, `Midnight`, `Crimson`, and `Light` (with cinema dark scrims preserving text contrast), daily rotating hero banners, and inline YouTube trailers.
- **Watch Party, Offline Vault, Multi-Tracker Sync & Discord RPC**: Real-time Watch Party rooms with live ephemeral chat (`?party=CODE`), IndexedDB offline vault, two-way AniList + MAL/Kitsu/Simkl sync, zero-dependency `.mjs` Discord Desktop IPC bridge, discrete 5-tap `+18` parental gate, and 4 companions with 10 accessories.

---

## 📂 Repository Organization

```text
├── .github/                  # Issue/PR templates + build-shells.yml & site-monitor.yml CI
├── docs/ARCHITECTURE.md      # Technical architecture, API v1 endpoints & pipeline guide
├── public/assets/            # PWA icons, OG banner & companion sprites (cleanly pruned)
├── scripts/                  # verify-i18n.mjs (12-locale parity) & prepare-android-shell.mjs
└── src/
    ├── app/                  # Next.js 14 App Router pages & /api/v1 serverless endpoints
    ├── components/           # Modular React components (Player, LoftGuardian, MangaReader, etc.)
    ├── i18n/ & messages/     # next-intl routing & 12 synced translation files
    └── lib/                  # AniList, MangaDex/WeebCentral, HLS/VTT resolver & health status
```

Full module & API reference: [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) · Release notes: [`CHANGELOG.md`](./CHANGELOG.md)

---

## 🛠️ Tech Stack

- **Framework**: Next.js 14 (App Router, SSR + Serverless Route Handlers)
- **Language**: TypeScript & React 18
- **Styling**: Tailwind CSS + `motion` + `lucide-react`
- **Video, Manga & Offline Storage**: `hls.js`, CORS-safe stream proxy, MangaDex At-Home proxy, IndexedDB (`loft_offline_v1`), PWA Manifest + Service Worker (`sw.js`)
- **I18n**: `next-intl` (12 locales: `pt`, `en`, `bn`, `hi`, `es`, `fr`, `de`, `ja`, `ko`, `ru`, `zh`, `ar` RTL)
- **Public Metadata APIs**: AniList GraphQL, MangaDex, Jikan / MyAnimeList, Kitsu, Simkl, AniZip, AniSkip, OpenSubtitles / Wyzie (WebVTT)

---

## ⚖️ Legal Notice, Non-Hosting Model & Safety

Anime Loft is released under the [MIT License](./LICENSE) as a private, non-profit open-source metadata & playback interface.

- **Zero Media Hosting**: This repository and its deployments contain **zero** copyrighted video, audio, or manga image files. All metadata comes from public APIs (AniList, MangaDex, Jikan, Kitsu) and all third-party embeds/streams originate from independent external hosts.
- **DMCA Safe Harbor & Exclusion Process**: See [`DMCA.md`](./DMCA.md) for takedown/exclusion instructions and official licensed platform recommendations.
- **Privacy & Ephemeral Data**: Zero commercial analytics, ad networks, or persistent user database — see [`PRIVACY.md`](./PRIVACY.md).
- **Security Hardening**: Strict HTTPS proxy allowlists, SSRF private-IP blocking, non-SVG MIME validation, discrete server-side `loft_nsfw=1` cookie gating, and ephemeral TTL-bounded rooms — see [`SECURITY.md`](./SECURITY.md).

---

## 🚀 Getting Started

### Prerequisites
- Node.js 18.18+ (or 20+ LTS) and `npm`

### Run Development Server
```bash
npm install
cp .env.example .env.local
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

### Verify & Build
```bash
npm run check:i18n
npm run typecheck
npm run lint
npm run build
npm start
```

---

## 🌐 Production Deployment, Monitoring & OAuth Checklist

Before publishing to **Vercel** (or self-hosting) and releasing on **GitHub**:

1. **Environment Variables (`.env.local` / Vercel Dashboard)**:
   - `NEXT_PUBLIC_SITE_URL` & `APP_URL`: Your public deployment origin (e.g. `https://animeloft.vercel.app`)
   - `NEXT_PUBLIC_GITHUB_URL`: Public URL of your GitHub repository
   - `NEXT_PUBLIC_ANILIST_CLIENT_ID` & `ANILIST_CLIENT_ID`: From [anilist.co/settings/developer](https://anilist.co/settings/developer)
   - `DISCORD_CLIENT_ID` & `DISCORD_CLIENT_SECRET`: From [Discord Developer Portal](https://discord.com/developers/applications)
   - `ANIWATCH_API_URL` *(optional)*: Self-hosted AniWatch/Consumet API endpoint for zero-config `.m3u8` resolution
   - `NEXT_PUBLIC_MAINTENANCE_SECTIONS` *(optional)*: Comma-separated sections (`home,browse,watch,manga,schedule,list,accounts`) to display maintenance notices per tab
2. **OAuth Redirect URLs**:
   - **AniList**: Add `https://your-domain.vercel.app/pt/settings` (and `/en/settings` if using English default)
   - **Discord**: Add `https://your-domain.vercel.app/api/auth/discord/callback`
3. **24/7 Site Monitor & Universal Android/TV APK (GitHub Actions)**:
   - In GitHub **Settings → Secrets and variables → Actions → Variables**, add `ANIMELOFT_SITE_URL` with your production URL (e.g. `https://animeloft.vercel.app`).
   - `.github/workflows/site-monitor.yml` runs every 6 hours checking core pages + `/api/v1/health` and automatically opens/closes `site-monitor` GitHub Issues on outage/recovery.
   - `.github/workflows/build-shells.yml` verifies i18n, lint, production Next.js build, typecheck, and compiles **`AnimeLoft-Universal-Mobile-TV.apk`** (`LEANBACK_LAUNCHER` + mobile) attached to **GitHub Releases** on `v*` tags.

---

<div align="center">
Made with ♥ in Brazil · Private & Non-Profit · Open Source under MIT
</div>