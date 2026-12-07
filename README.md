<div align="center">

<img src="./public/assets/showcase/home-en.jpg" alt="Anime Loft — Cozy Winter Home Showcase" width="840" />

# ☕🌸 Anime Loft

**Every season, every story. A quiet, personal loft to watch and read.**

[![License: MIT](https://img.shields.io/badge/License-MIT-0193e9.svg)](./LICENSE)
[![Next.js 14](https://img.shields.io/badge/Next.js-14-000000.svg)](https://nextjs.org/)
[![Languages](https://img.shields.io/badge/Languages-12%20Locales-6366f1.svg)](./docs/ARCHITECTURE.md)
[![24/7 Site Monitor](https://img.shields.io/badge/Loft%20Guardian-24%2F7%20Monitor-10b981.svg)](./.github/workflows/site-monitor.yml)
[![Non-Hosting Notice](https://img.shields.io/badge/Policy-Zero%20Media%20Hosting-10b981.svg)](./DMCA.md)

</div>

---

## Welcome to Anime Loft

Anime Loft is a private, ad-free, non-profit home for discovering, watching anime, and reading manga at your own pace. Built to feel calm and personal across **PC, Mobile, and TV**, it adapts softly to the seasons of the year, remembers where you paused, and lets every user make every corner feel like their own.

---

## ✨ What Makes It Cozy & Personal

- **Personal Visual Studio**: Customize every corner — pick any hex accent color, corner roundness, card style, grid density, font mood, floating chibi mascot & accessories, nickname greeting, custom background wallpaper, and shareable style preset codes.
- **Living Seasons & Café Atmosphere**: Choose from **11 curated themes** (including *Cozy Café* with gentle rain) and **Winter / Spring / Summer / Autumn** particles, snow-capped posters, and smooth non-blocking seasonal entrance animations.
- **Clean HLS Player & 12-Language Subtitles**: Responsive touch/TV/desktop player with clean raw & dub stream presets, synced WebVTT subtitles, AniSkip, and ephemeral Watch Party rooms.
- **Manga & Manhwa Reader (`/manga`)**: Multi-source chapter indexing, language filters, brightness dimmer, sticky reading progress, and offline chapter vault.
- **Two-Way Sync & Privacy First**: Connect **AniList**, **MyAnimeList**, **Kitsu**, **Simkl**, or **Discord Rich Presence**—zero ads, zero tracking databases, all personal preferences stay on your device.
- **Loft Guardian Supervisor**: Built-in live diagnostics, self-repair tools, and automated GitHub Actions health checks.

---

## 🖼️ Preview

<div align="center">
<img src="./public/assets/og.png" alt="Anime Loft Brand Card" width="760" />
</div>

---

## 🚀 Quick Start

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open **[http://localhost:3000](http://localhost:3000)** to explore locally.

For production OAuth & Environment Variable instructions (AniList, Discord, Simkl, Vercel, GitHub Actions), check **[`docs/ENV_SETUP.md`](./docs/ENV_SETUP.md)**.

---

## 📂 Project Map

```text
├── .github/            # Automated health monitor & APK release workflows
├── docs/               # ENV_SETUP.md (OAuth/Env guide) & ARCHITECTURE.md
├── public/assets/      # App icons, showcase captures & chibi companion sprites
├── scripts/            # 12-locale i18n parity check & Capacitor Android/TV prep
└── src/
    ├── app/            # Next.js 14 App Router pages & /api/v1 endpoints
    ├── components/     # Modular UI (Player, Personal Studio, Mascots, Guardian)
    ├── i18n/ & messages/ # 12 synced languages (including RTL Arabic)
    └── lib/            # Seasonal engine, personalization store & metadata clients
```

---

## ⚖️ Open Source & Non-Hosting Notice

Released under the **[MIT License](./LICENSE)**. Anime Loft hosts **zero** video, audio, or manga files—metadata is fetched from public APIs (AniList, MangaDex, Jikan, Kitsu) and external streams come from independent third-party providers. Read [`DMCA.md`](./DMCA.md) and [`PRIVACY.md`](./PRIVACY.md) for details.