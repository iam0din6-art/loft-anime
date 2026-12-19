<div align="center">

<img src="./public/assets/og.png" alt="Anime Loft — Watch Anime, Read Manga & Watch Party" width="880" />

# ☕🌸 Anime Loft

**Every season, every story. A quiet, personal loft to watch anime, read manga, and share Watch Parties.**

[![Live Site](https://img.shields.io/badge/Live-Cloudflare%20Workers-0193e9.svg)](https://loft-anime.iam0din6.workers.dev)
[![License: MIT](https://img.shields.io/badge/License-MIT-0193e9.svg)](./LICENSE)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-000000.svg)](https://nextjs.org/)
[![Languages](https://img.shields.io/badge/Languages-12%20Locales-0193e9.svg)](./docs/ARCHITECTURE.md)
[![Universal APK](https://img.shields.io/badge/Android%20%26%20TV-Universal%20APK-10b981.svg)](./.github/workflows/build-shells.yml)
[![24/7 Site Monitor](https://img.shields.io/badge/Loft%20Guardian-24%2F7%20Supervisor-10b981.svg)](./.github/workflows/site-monitor.yml)
[![Non-Hosting Notice](https://img.shields.io/badge/Policy-Zero%20Media%20Hosting-10b981.svg)](./DMCA.md)

</div>

---

## Welcome to Anime Loft

Anime Loft is a private, ad-free, open-source platform for watching anime, reading complete manga/manhwa chapters, and synchronizing Watch Parties with friends across **Desktop, Mobile, and Smart TV / Android TV**. Every surface adapts to your taste, season, and device.

---

## ✨ Key Features

- **Multi-Language Dubs & Sub/Dub Discovery**: Filter Browse by **All / Subbed / Dubbed**, inspect exact **available dub language badges** (`PT`, `EN`, `ES`, `FR`, `DE`, `JP`, `KO`, `ZH`, `HI`, `AR`, `RU`, `BN`) on anime detail pages and inside the player, and set your **Preferred Dub Language** in Settings.
- **Synchronized Watch Party + Live Chat**: Host or join shared playback rooms (`/api/v1/party/[room]`) with real-time play/pause/timestamp sync, custom nicknames, active participant count, invite links, and live room chat.
- **Optional Community Ranking**: Opt in with a public nickname and earn capped points by explicitly marking finished anime episodes or manga chapters; opening a title never awards points, and leaving removes your ranking data.
- **Theater HLS Player & Dynamic Subtitles**: Clean Japanese raw streams alongside multi-language dub sources, WebVTT subtitles across 12 locales, **adjustable subtitle size (`sm` / `md` / `lg` / `xl`)**, top/bottom placement, AniSkip intro/outro detection, and custom `.srt/.vtt` uploads.
- **Complete Multi-Source Manga & Manhwa Reader (`/manga`)**: Full chapter pagination without early truncation across MangaDex, WeebCentral, and MangaPill, language filtering, Webtoon/Paged modes, brightness control, and offline chapter caching.
- **11 Themes (`Coffee & Cozy`) & Living Seasons**: Switch between **Dark, Light, OLED, Coffee & Cozy, Sakura, Midnight, Sunset, Emerald, Crimson, Anilili, and Animeflix**. Enjoy crisp seasonal particle effects (**Winter blizzard & snowflakes, Spring notched sakura petals, Summer glow bokeh, Autumn maple leaves**), winter-sweater mascot welcome stage, and dynamic commemorative quotes & decorations across **9 holidays**.
- **Personal Visual Studio & Companions**: Customize accent colors, corner radius, grid density, typography mood, custom wallpaper, Nagisa Kubo / Sora / Ren / Mochi outfits (high-res winter sweater sprites), and portable style codes.
- **24/7 Loft Guardian & Self-Repair**: Hourly GitHub Actions supervisor + in-app diagnostic modal probing AniList, HLS mirrors, WebVTT subtitles, MangaDex, AniSkip, OAuth, and Watch Party sync—with **1-click API cache flush** and client recovery.
- **Universal Android/TV APK & PC Desktop Installers**: Automated GitHub Actions workflow building signed universal Android/TV APKs (`LEANBACK_LAUNCHER`) alongside native **Windows (`.exe`), macOS (`.dmg`), and Linux (`.AppImage` / `.deb`)** desktop packages.

---

## 📦 Download Builds (Android APK & PC Windows / macOS / Linux)

Every push to `main` or manual run of **Actions → Build & Package Shells** compiles ready-to-install packages and publishes stable **Latest Release** links:

- **Android Mobile & Android TV**: `AnimeLoft-Universal-Mobile-TV.apk` (`AnimeLoft-v2.7.0-Mobile-TV.apk`)
- **Windows PC**: `AnimeLoft-Windows-Setup.exe` (installer) & `AnimeLoft-Windows-Portable.exe`
- **Linux**: `AnimeLoft-Linux.AppImage` & `AnimeLoft-Linux.deb`
- **macOS**: `AnimeLoft-macOS.dmg`

**Automatic GitHub Releases & Direct Downloads:**
1. Every push to `main`, manual run of **Actions → Build & Package Shells**, or `v*` tag build compiles all packages and automatically publishes/updates the latest public **GitHub Release** under **Releases** (plus workflow **Artifacts**).
2. Download directly from **Settings → Apps & Devices** inside the app or from the repository's **Releases** page — no local Android SDK or Electron toolchain required.

---

## 🚀 Quick Start

```bash
npm install --legacy-peer-deps
cp .env.example .env.local
npm run dev
```

Open **[http://localhost:3000](http://localhost:3000)** locally, or visit **[Anime Loft on Cloudflare Workers](https://loft-anime.iam0din6.workers.dev)**.

### Cloudflare Workers

The app uses OpenNext to build for Cloudflare Workers. With Node.js 22.19 or newer, copy `.dev.vars.example` to `.dev.vars` for local preview, then run:

```bash
npm ci --legacy-peer-deps
npm run cf:preview
```

To deploy, authenticate Wrangler with the Cloudflare account that owns the `loft-anime` Worker, configure production variables/secrets, then run `npm run cf:deploy`.

### Verification Commands

```bash
npm run check:i18n   # Verify key parity across all 12 locale files
npm run typecheck    # Strict TypeScript check
npm run lint         # ESLint / Next.js audit
npm run build        # Production Next.js bundle
```

For OAuth, production environment variables, and Android keystore secrets, see **[`docs/ENV_SETUP.md`](./docs/ENV_SETUP.md)**.

---

## 📂 Project Architecture

```text
├── .github/workflows/
│   ├── build-shells.yml       # Typecheck/Build gate + Universal APK & PC Desktop builders
│   └── site-monitor.yml       # 24/7 hourly live route & API supervisor
├── docs/                      # ARCHITECTURE.md & ENV_SETUP.md
├── public/assets/             # OG banner (og.png), icons & high-res companion sprites
├── scripts/
│   ├── prepare-android-shell.mjs  # Capacitor + Android TV Leanback patcher
│   ├── prepare-desktop-shell.mjs  # Electron desktop wrapper (Windows/macOS/Linux)
│   └── verify-i18n.mjs            # 12-locale parity guard
└── src/
    ├── app/
    │   ├── [locale]/          # Home, Browse, Anime Detail, Watch Player, Manga, Schedule, List, Settings
    │   └── api/v1/            # Health/Cache Flush, Stream, Subtitles, Manga, Watch Party, OAuth
    ├── components/            # AmbientBackdrop, DeviceOnboarding, HLSPlayer, WatchParty, Guardian, Studio
    ├── i18n/ & messages/      # 12 synchronized locales (ar, bn, de, en, es, fr, hi, ja, ko, pt, ru, zh)
    └── lib/                   # Seasonal & holiday quote engines, stream/manga aggregators, personalization store
```

---

## ⚖️ Open Source & Non-Hosting Notice

Released under the **[MIT License](./LICENSE)**. Anime Loft hosts **zero** video, audio, or manga image files—metadata comes from public community APIs (AniList, MangaDex, Jikan, Kitsu) and external streams come from independent third-party providers. See [`DMCA.md`](./DMCA.md), [`PRIVACY.md`](./PRIVACY.md), and [`SECURITY.md`](./SECURITY.md).