<div align="center">

# 🌸 Anime Loft

**Every season, every story. A quiet loft to watch it all.**

A calm, minimalist, ad-free anime streaming, **Manga & Manhwa reading**, and discovery web app with responsive multi-device layouts (`PC`, `Mobile`, `TV`), a built-in serverless API (`/api/v1`), Watch Party sync rooms + live chat, offline episode vault, AniList / MyAnimeList / Kitsu / Simkl tracking, automatic Discord Rich Presence (+ desktop IPC bridge), and selectable interactive chibi companions.

[![License: MIT](https://img.shields.io/badge/License-MIT-0193e9.svg)](./LICENSE)
[![Next.js 14](https://img.shields.io/badge/Next.js-14-000000.svg)](https://nextjs.org/)
[![Non-Hosting Notice](https://img.shields.io/badge/Policy-DMCA%20Safe%20Harbor-10b981.svg)](./DMCA.md)

</div>

---

## ✨ Highlights & New in v2.6

- **Daily Auto-Rotating Hero Spotlights**: Deterministic daily spotlight rotation (`getDailySpotlight`) curating top airing, trending, and seasonal titles with a localized date badge and smooth auto-advance progress bar.
- **Cinema Theater Player & Frame Preview**: Clean `16:9` player with **±15s** keyboard arrows (`N`/`P` for episodes), clickable subtitle track selector (zero accidental VTT downloads), crisp Cinema stroke typography (plus Subtle Backdrop & Dark Band modes + Top/Bottom positioning), YouTube-style **live frame-by-frame hover scrubber**, automatic UI-language sync for both **subtitles and HLS dub tracks**, **AniSkip** OP/ED jump, and **Next Episode** HUD.
- **Watch Party Rooms + Live Ephemeral Chat (`?party=CODE`)**: Toggle Watch Party availability in player/settings, share room links, sync playback state in real time, and exchange ephemeral text messages & emoji reactions.
- **Discord Rich Presence & Standalone IPC Bridge**: Automatically emits live activity for **watching anime**, **reading manga chapters**, and **browsing**, compatible with **PreMiD**, `BroadcastChannel`, `/api/v1/presence` relay, and a **1-click zero-dependency Node.js Desktop IPC Bridge** (`animeloft-discord-rpc.mjs`) downloadable right inside Settings.
- **Multi-Tracker Sync (AniList, MyAnimeList, Kitsu & Simkl)**: Full two-way AniList anime & manga sync alongside direct public library/profile sync for **MAL (Jikan + animelist)**, **Kitsu JSON:API**, **Simkl**, and **MAL `.xml` list import**, browsable in My List.
- **In-Site Downloads & Offline Vault**: Single-episode and batch multi-episode queue saved locally inside `IndexedDB` + PWA Service Worker (`sw.js`), plus multi-language `.vtt` subtitle packs and file export.
- **Manga & Manhwa Hub + Built-In Reader (`/manga`)**: High-resolution **Manga (`JP`)**, **Manhwa (`KR`)**, and **Manhua (`CN`)** catalog with strict server-gated `+18`, editorial chapter list, **Works by the same author**, Webtoon & Page-by-Page reading modes, and live AniList chapter sync.
- **Multi-Companion Corner Dock**: Switch anytime between **Nagisa Kubo**, **Sora**, **Ren**, and **Mochi** with 7 custom accessories (*Classic, Scarf, Cat Ears, Cyber Visor, Headphones, Artist Beret, Crown*), non-overlapping dock bubble, and page-aware recommendations.
- **Android TWA / Capacitor Packaging & Serverless API (`/api/v1`)**: Includes `capacitor.config.json`, `twa-manifest.json`, and GitHub Actions packaging workflow alongside serverless endpoints for `search`, `anime`, `episodes`, `stream`, `manga/*`, `party/*`, `presence`, `trackers/sync`, `schedule`, and `offline-media`.
- **12 Languages with 100% Parity**: `pt`, `en`, `bn`, `hi`, `es`, `fr`, `de`, `ja`, `ko`, `ru`, `zh`, and `ar` (RTL).

---

## 🗺️ Roadmap

### ✅ Completed
- [x] **Multi-Device Core & 6 Themes**: PC, Mobile (bottom dock + touch gestures), and TV focus layouts; `Dark`, `Anilili`, `Animeflix`, `OLED`, `Sakura`, and `Light` themes + `.loft-select` controls.
- [x] **Daily Spotlights & Smart Cards**: Daily rotating featured hero banners, crisp covers, 3-dot quick-action menus (`⋮`), and Privacy Mode toggle.
- [x] **Upgraded Theater Player & Cinema Subtitles**: Click-to-switch subtitles, crisp stroke subtitle styles, `±15s` arrow seeking, lazy HLS/MP4 frame-by-frame seek preview, automatic site-language subtitle + dub sync, AniSkip OP/ED jump, and Up Next countdown.
- [x] **Interactive Watch Party + Ephemeral Text Chat**: ON/OFF setting, real-time room sync (`/api/v1/party/[room]`), ephemeral chat messages & emoji reactions drawer.
- [x] **In-Site Offline Downloads & Batch Vault**: Single & multi-episode batch download queue, offline VTT subtitles, and PWA `manifest.json` + Service Worker (`sw.js`).
- [x] **Manga & Manhwa Hub + In-App Reader**: `/manga` catalog (`JP` / `KR` / `CN`), hardened `/api/v1/manga/*` + MangaDex proxy, editorial chapters list, same-author shelf, Webtoon & paged reader, and strict `+18` server cookie gating.
- [x] **Multi-Companion Chibi System**: 4 selectable chibi sprites (**Nagisa Kubo**, **Sora**, **Ren**, **Mochi**) with custom accessories and polished dock bubble.
- [x] **Direct Multi-Tracker Sync (AniList, MAL, Simkl, Kitsu)**: Two-way AniList OAuth sync + `/api/v1/trackers/sync` connectors, MAL XML import, and dedicated External Trackers view in My List.
- [x] **Automatic Discord Rich Presence & Desktop IPC Bridge**: Browser metadata + `/api/v1/presence` relay + 1-click `.mjs` local Discord IPC bridge for watching, reading manga, and browsing.
- [x] **Android TWA / Desktop Shell Packaging**: Ready-to-build `capacitor.config.json`, `twa-manifest.json`, and GitHub Actions workflow (`.github/workflows/build-shells.yml`) wrapping `/manifest.json` for Android & Android TV.
- [x] **Open-Source Legal & Compliance Documentation**: MIT `LICENSE`, `DMCA.md`, `PRIVACY.md`, `SECURITY.md`, `CONTRIBUTING.md`, and `CHANGELOG.md`.
- [x] **12-Locale Internationalization**: Full key parity verified across all 12 supported locales.

---

## 🛠️ Tech Stack

- **Framework**: Next.js 14 (App Router, SSR + Serverless Route Handlers)
- **Language**: TypeScript & React 18
- **Styling**: Tailwind CSS + `motion` + `lucide-react`
- **Video, Manga & Offline Storage**: `hls.js`, MangaDex At-Home proxy, IndexedDB (`loft_offline_v1`), PWA Manifest + Service Worker (`sw.js`)
- **I18n**: `next-intl` (12 locales)
- **Public Metadata APIs**: AniList GraphQL, MangaDex, Jikan / MyAnimeList, Kitsu, Simkl, AniZip, AniSkip, OpenSubtitles / Wyzie (WebVTT)

---

## ⚖️ Legal Notice, Non-Hosting Model & Safety

Anime Loft is released under the [MIT License](./LICENSE) as a private, non-profit open-source metadata & playback interface.

- **Zero Media Hosting**: This repository and its deployments contain **zero** copyrighted video, audio, or manga image files. All metadata comes from public APIs (AniList, MangaDex, Jikan, Kitsu) and all third-party embeds/streams originate from independent external hosts.
- **DMCA Safe Harbor & Exclusion Process**: See [`DMCA.md`](./DMCA.md) for takedown/exclusion instructions and official licensed platform recommendations.
- **Privacy & Ephemeral Data**: Zero commercial analytics, ad networks, or persistent user database — see [`PRIVACY.md`](./PRIVACY.md).
- **Security Hardening**: Strict HTTPS proxy allowlists, SSRF private-IP blocking, non-SVG MIME validation, server-side `loft_nsfw=1` cookie gating, and ephemeral TTL-bounded rooms — see [`SECURITY.md`](./SECURITY.md).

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
npm run typecheck
npm run lint
npm run build
npm start
```

---

<div align="center">
Made with ♥ in Brazil · Private & Non-Profit · Open Source under MIT
</div>