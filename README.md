<div align="center">

<img src="./public/assets/showcase/home-en.jpg" alt="Anime Loft — Real English Home Showcase" width="880" />

# ☕🌸 Anime Loft

**Every season, every story. A quiet, personal loft to watch anime and read manga.**

[![Live Site](https://img.shields.io/badge/Live-loft--anime.vercel.app-0193e9.svg)](https://loft-anime.vercel.app)
[![License: MIT](https://img.shields.io/badge/License-MIT-0193e9.svg)](./LICENSE)
[![Next.js 14](https://img.shields.io/badge/Next.js-14-000000.svg)](https://nextjs.org/)
[![Languages](https://img.shields.io/badge/Languages-12%20Locales-6366f1.svg)](./docs/ARCHITECTURE.md)
[![24/7 Site Monitor](https://img.shields.io/badge/Loft%20Guardian-1h%20Monitor-10b981.svg)](./.github/workflows/site-monitor.yml)
[![Non-Hosting Notice](https://img.shields.io/badge/Policy-Zero%20Media%20Hosting-10b981.svg)](./DMCA.md)

</div>

---

## Welcome to Anime Loft

Anime Loft is a private, ad-free, non-profit home for discovering, watching anime, and reading manga at your own pace. Designed for **PC, Mobile, and Android TV**, it gently shifts with the seasons, remembers your progress locally, and lets you customize every corner of your space.

---

## ✨ What Makes It Cozy & Personal

- **Personal Visual Studio**: Pick any hex accent color, corner roundness, card style, grid density, typography mood, custom background wallpaper, floating chibi companion & accessories, nickname greeting, and shareable visual preset codes.
- **Living Seasons, Coffee & Cozy, & Commemorative Dates**: Choose from **11 themes** (including **Coffee & Cozy** with soft rain) plus **Winter, Spring, Summer & Autumn** atmospheres, non-blocking entrance animations, Christmas Eve lights & sleigh, New Year fireworks & motivational quotes, Festa Junina, Carnival, Dia dos Namorados, Tanabata, Halloween, Children's Day, and Lunar New Year.
- **Clean HLS Player & 12-Language Subtitles**: Responsive PC/touch/TV theater player with clean raw & dub stream presets, synced WebVTT subtitles across 12 languages, AniSkip, and ephemeral Watch Party rooms.
- **Multi-Source Manga & Manhwa Reader (`/manga`)**: Complete chapter indexing across MangaDex, WeebCentral, and MangaPill with language filters, brightness dimmer, sticky progress, and offline vault.
- **Two-Way Sync & Privacy First**: Optional sign-in & sync with **AniList**, **MyAnimeList**, **Kitsu**, **Simkl**, and **Discord Rich Presence**—zero ads, zero tracking databases.
- **Loft Guardian Supervisor**: Automated hourly site & API health audits plus in-app diagnostics and 1-click self-repair.

---

## 🚀 Quick Start

```bash
npm install --legacy-peer-deps
cp .env.example .env.local
npm run dev
```

Open **[http://localhost:3000](http://localhost:3000)** locally, or visit **[loft-anime.vercel.app](https://loft-anime.vercel.app)**.

For production OAuth, Vercel, and GitHub Actions setup (AniList, Discord, Simkl, Android APK signing), read **[`docs/ENV_SETUP.md`](./docs/ENV_SETUP.md)**.

---

## 📂 Project Map

```text
├── .github/            # Hourly 24/7 health monitor & Universal Android/TV APK builder
├── docs/               # ENV_SETUP.md (OAuth/Env guide) & ARCHITECTURE.md
├── public/assets/      # App icons, showcase screenshots & chibi companion sprites
├── scripts/            # 12-locale i18n parity check & Capacitor Android/TV packaging
└── src/
    ├── app/            # Next.js 14 App Router pages & /api/v1 endpoints
    ├── components/     # Modular UI (Player, Personal Studio, Mascots, Guardian)
    ├── i18n/ & messages/ # 12 synced languages (including RTL Arabic)
    └── lib/            # Seasonal/holiday engines, personalization store & catalog clients
```

---

## ⚖️ Open Source & Non-Hosting Notice

Released under the **[MIT License](./LICENSE)**. Anime Loft hosts **zero** video, audio, or manga files—metadata comes from public APIs (AniList, MangaDex, Jikan, Kitsu) and external streams come from independent third-party providers. See [`DMCA.md`](./DMCA.md), [`PRIVACY.md`](./PRIVACY.md), and [`SECURITY.md`](./SECURITY.md).