<div align="center">

<img src="./public/assets/og.png" alt="Anime Loft Banner" width="760" />

# 🌸 Anime Loft

**Every season, every story. A quiet loft to watch it all.**

A calm, minimalist, ad-free anime streaming, **Manga & Manhwa reading**, and discovery web app with responsive multi-device layouts (`PC`, `Mobile`, `TV`), a dynamic ambient particle backdrop, **10 curated visual themes**, a built-in serverless API (`/api/v1`), **HLS 1 / 2 / 3** stream tiering, Watch Party sync rooms + live chat, offline episode & manga vault, local + two-way AniList / MyAnimeList / Kitsu / Simkl tracking, automatic Discord Rich Presence (+ desktop IPC bridge), discrete parental gate, universal **Android Mobile & TV APK** builds, and selectable interactive chibi companions.

[![License: MIT](https://img.shields.io/badge/License-MIT-0193e9.svg)](./LICENSE)
[![Next.js 14](https://img.shields.io/badge/Next.js-14-000000.svg)](https://nextjs.org/)
[![Android & TV APK](https://img.shields.io/badge/Android%20%26%20TV-Universal%20APK-3DDC84.svg)](./.github/workflows/build-shells.yml)
[![Languages](https://img.shields.io/badge/Languages-12%20Locales-6366f1.svg)](#%EF%B8%8F-tech-stack)
[![Non-Hosting Notice](https://img.shields.io/badge/Policy-DMCA%20Safe%20Harbor-10b981.svg)](./DMCA.md)

</div>

---

## 📱 Supported Platforms

| Platform | Delivery | Highlights |
| :--- | :--- | :--- |
| **PC (Windows · macOS · Linux)** | Web / Installable PWA | Windowed desktop mode, keyboard shortcuts, Discord IPC bridge, offline vault |
| **Mobile (Android · iOS)** | PWA + Universal `.apk` | Mobile transport controls, touch scrubbing, IndexedDB offline episodes & manga |
| **TV (Android TV · Google TV · Fire TV)** | TV Web Mode + Universal `.apk` | `LEANBACK_LAUNCHER` home banner, D-pad remote focus, overscan-safe cinema UI |

---

## ✨ Highlights & New in v2.6.1

- **Daily `#1`–`#6` Auto-Rotating Spotlights + Inline Trailers**: Luminous daily spotlight banners (`getDailySpotlight`) with `#1`–`#6` ranking badges, desktop thumbnail switcher, and an inline YouTube trailer modal right on the home carousel.
- **10 Themes + Living Ambient Particle Backdrop**: `Dark`, `Anilili`, `Animeflix`, `OLED`, `Sakura`, `Emerald`, `Sunset`, `Midnight`, `Crimson`, and `Light` paired with a subtle GPU-composited particle & aurora backdrop (`prefers-reduced-motion` aware) and an animated multi-device onboarding stage.
- **Overhauled Theater Player (`HLS 1 · EN` / `HLS 2 · DUB` / `HLS 3 · {LOCALE}`)**: Pure black `#000000` startup (zero stretched cover flash), clean subtitle label normalization, automatic opaque hardsub-masking band for non-English subtitles, **±15s** keyboard arrows (`N`/`P` for episodes), YouTube-style CORS-proxied **live frame-by-frame hover scrubber**, reliable continuity progress saving, and clean mobile transport dock.
- **Full MangaDex Chapter Pagination & Upgraded Reader (`/manga`)**: Paginated `/api/v1/manga/[id]` indexer up to 2,000 chapters with multi-candidate probing (e.g., *Solo Leveling* full 200+ chapters), clean Cover + Title + Year cards, Year & Publication Status filters, sticky top reading progress bar, and a persisted Page Brightness dimmer (`60%`–`110%`).
- **Anime Status Tracking + 3-Dot Episode Menus**: Local + AniList two-way status selector (`Assistindo`, `Planejando`, `Pausado`, `Reassistindo`, `Completado`, `Dropado`) directly on `/anime/[id]`, `/watch/[id]`, and `My List`, plus `⋮` quick-action menus on every episode card.
- **Discrete `+18` Parental Gate**: Adult catalog filters are hidden by default for family safety and unlocked exclusively via a discrete 5-tap gesture on the Settings version footer.
- **Watch Party Rooms + Live Ephemeral Chat (`?party=CODE`)**: Toggle Watch Party availability in settings, share room links, sync playback state in real time, and exchange ephemeral text messages & emoji reactions.
- **Multi-Companion Corner Dock (4 Characters · 10 Accessories)**: Synchronized across PC, Mobile, and TV (**Nagisa Kubo**, **Sora**, **Ren**, **Mochi**) with 10 accessories (*Classic, Scarf, Cat Ears, Cyber Visor, Headphones, Artist Beret, Crown, Glasses, Ribbon, Halo*), Discord & GitHub quick links, and `"Recomendar anime"` action CTA.
- **Discord Rich Presence & Standalone IPC Bridge**: Live tracking of watching, reading manga, and browsing, compatible with **PreMiD**, `/api/v1/presence` relay, and a **1-click zero-dependency Node.js Desktop IPC Bridge** (`animeloft-discord-rpc.mjs`).
- **Multi-Tracker Sync & Offline Vault**: AniList two-way sync + MAL, Kitsu, Simkl connectors, MAL XML import, IndexedDB offline episode + subtitle vault, Android TWA / Capacitor packaging, and **12 languages with 100% key parity**.

---

## 🗺️ Roadmap

### ✅ Completed
- [x] **10 Themes, Living Backdrop & Animated Onboarding**: `Dark`, `Anilili`, `Animeflix`, `OLED`, `Sakura`, `Emerald`, `Sunset`, `Midnight`, `Crimson`, and `Light` themes + GPU particle/aurora canvas + PC/TV/Mobile welcome stage.
- [x] **Daily `#1`–`#6` Spotlights & Inline Trailers**: Luminous daily rotating hero banners with ranking badges, thumbnail switcher, and embedded trailer player.
- [x] **Theater Player v2 (`HLS 1/2/3`, Clean Subs, Frame Scrubber)**: Pure `#000000` startup, hardsub-masking opaque band for translated subs, normalized labels, proxied frame preview scrubber, `±15s` seeking, and mobile transport refinement.
- [x] **Full-Index Manga Hub & Reader Upgrade**: Full paginated MangaDex chapter feeds (up to 2,000 chapters), multi-candidate fallback, clean Cover/Title/Year cards, Year & Status filters, sticky reading progress bar, and brightness dimmer.
- [x] **Universal Status Tracking & Episode `⋮` Menus**: Local + AniList statuses for guests and signed-in users across anime detail, player, and My List + 3-dot episode menus.
- [x] **Discrete `+18` Parental Gate & Family-Safe Defaults**: Hidden `+18` controls behind a 5-tap Settings version verification modal.
- [x] **Multi-Companion Chibi System (4 Sprites · 10 Accessories)**: Desync-free companion sprites with Glasses, Ribbon & Halo accessories, Discord SVG & GitHub links.
- [x] **Watch Party + Ephemeral Chat, Offline Vault, Multi-Tracker & Discord IPC Bridge**: Real-time Watch Party rooms, IndexedDB offline vault, MAL/Kitsu/Simkl/AniList sync, `.mjs` Discord IPC bridge, and Android TWA / Capacitor packaging.
- [x] **Open-Source Legal Suite & 12-Locale Parity**: `LICENSE` (MIT), `DMCA.md`, `PRIVACY.md`, `SECURITY.md`, `CONTRIBUTING.md`, and 100% key parity across 12 languages.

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
npm run typecheck
npm run lint
npm run build
npm start
```

---

## 🌐 Production Deployment & OAuth Checklist

Before publishing to **Vercel** (or self-hosting) and releasing on **GitHub**:

1. **Environment Variables (`.env.local` / Vercel Dashboard)**:
   - `NEXT_PUBLIC_SITE_URL` & `APP_URL`: Your public deployment origin (e.g. `https://your-domain.vercel.app`)
   - `NEXT_PUBLIC_GITHUB_URL`: Public URL of your GitHub repository
   - `NEXT_PUBLIC_ANILIST_CLIENT_ID` & `ANILIST_CLIENT_ID`: From [anilist.co/settings/developer](https://anilist.co/settings/developer)
   - `DISCORD_CLIENT_ID` & `DISCORD_CLIENT_SECRET`: From [Discord Developer Portal](https://discord.com/developers/applications)
   - `ANIWATCH_API_URL` *(optional)*: Self-hosted AniWatch/Consumet API endpoint for zero-config `.m3u8` resolution
2. **OAuth Redirect URLs**:
   - **AniList**: Add `https://your-domain.vercel.app/pt/settings` (and `/en/settings` if using English default)
   - **Discord**: Add `https://your-domain.vercel.app/api/auth/discord/callback`
3. **Android Mobile & Android TV Universal APK (GitHub Actions)**:
   - In GitHub **Settings → Secrets and variables → Actions → Variables**, add `ANIMELOFT_SITE_URL` with your production URL (e.g. `https://your-domain.vercel.app`) — or run `.github/workflows/build-shells.yml` manually via **Run workflow** with `site_url`.
   - Each run compiles and uploads **`AnimeLoft-Universal-Mobile-TV.apk`** (compatible with both Android phones/tablets and Android TV / Google TV / Fire TV `LEANBACK_LAUNCHER`), and pushes to `v*` tags attach the `.apk` directly to **GitHub Releases**.
   - *(Optional for consistent update signing across releases)*: Add GitHub Secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD`.

---

<div align="center">
Made with ♥ in Brazil · Private & Non-Profit · Open Source under MIT
</div>