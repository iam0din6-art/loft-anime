<div align="center">

# 🌸 Anime Loft

**Every season, every story. A quiet loft to watch it all.**

A calm, minimalist, ad-free anime streaming application with a responsive multi-device layout, a built-in zero-cost serverless API (`/api/v1`), offline episode vault & batch downloads, real AniList two-way sync, Discord Rich Presence, and an interactive **Nagisa Kubo** companion.

</div>

---

## ✨ Features

- **Minimalist & Quiet Theater**: Clean `16:9` player with **Lights-off Cinema Mode (`L`)**, quick audio toggle (`Sub`/`Dub`), unified single-surface episode sidebar (thumbnails, duration & offline markers), keyboard shortcuts, and automatic/manual server failover.
- **Native HLS Theater & Offline Vault**: Built-in `hls.js` engine supporting quality selection (highest available by default), playback speed (`0.5x`–`2x`), PiP, **Up Next** interactive countdown, **85% watched auto-sync to AniList**, automatic multi-language `.vtt` subtitle sync matching your UI language, and **Offline Episode Downloads (Single & Multi-Episode Batch Queue)** powered by IndexedDB + PWA Service Worker (`loft-v7`).
- **Built-in Serverless REST API (`/api/v1`)**: Free zero-server API running natively inside the app (`search`, `anime`, `episodes` via AniList + AniZip + Kitsu fallback, unified `stream` + multi-language WebVTT subtitles + AniSkip OP/ED timestamps, weekly `schedule`, and hardened HTTPS media fetcher).
- **Ad-Free Privacy Recommendation**: Built-in tip box recommending **Brave Browser** or **uBlock Origin** so third-party embed mirrors stay completely free of pop-ups and ads.
- **AniList Two-Way Library Sync**: Client-side OAuth login syncs your live AniList categories (*Watching, Repeating, Planning, Paused, Dropped, Completed*), episode progress, and two-way favorites.
- **Discord OAuth & Live Rich Presence**: Connect your Discord account and broadcast your currently watched anime and episode or browsing activity.
- **Interactive Nagisa Kubo Companion**: Friendly floating chibi companion (`Nagisa Kubo`) with 7 pixel-locked customizable accessories (*Classic, Scarf, Cat Ears, Cyber Visor, Headphones, Beret, Crown*), random recommendations, and multi-device adaptation (*PC, Mobile, TV*).
- **12 Languages with Full Parity**: Localized interface highlighting **Português BR (`pt`)**, **English (`en`)**, **বাংলা (`bn`)**, and **हिन्दी (`hi`)**, alongside **Español, Français, Deutsch, 日本語, 한국어, Русский, 中文, العربية (RTL)**.

---

## 🗺️ Roadmap

### ✅ Completed
- [x] **Multi-Device Core & Themes**: PC, Mobile (bottom dock + touch gestures), and TV focus layouts; `Dark`, `Light`, `OLED`, `Sakura`, `Anilili`, and `Animeflix` themes.
- [x] **12-Locale Internationalization**: `pt`, `en`, `bn`, `hi`, `es`, `fr`, `de`, `ja`, `ko`, `ru`, `zh`, `ar` with strict key parity.
- [x] **AniList & Discord Integrations**: Two-way AniList OAuth library + auto progress sync at 85% watched; Discord OAuth + live Rich Presence.
- [x] **Interactive Nagisa Kubo Mascot**: Clean transparent sprite, 7 pixel-aligned accessories, recommendation drawer, and mobile viewport comfort fixes.
- [x] **Native HLS Theater**: Real quality switcher (highest default), playback speed, volume/mute memory, floating Prev/Next arrows, interactive OP/ED Skip button, **Up Next** countdown card, and custom `.srt`/`.vtt` upload.
- [x] **Auto Language-Synced Subtitles & AniZip + Kitsu Fallback**: Automatic subtitle fetching from AniZip/OpenSubtitles/Kitsu proxied cleanly to WebVTT and matched to your active UI locale.
- [x] **Zero-Cost Serverless REST API (`/api/v1`)**: `/api/v1`, `/api/v1/search`, `/api/v1/anime/[id]`, `/api/v1/anime/[id]/episodes`, `/api/v1/stream/[id]/[ep]`, `/api/v1/schedule`, and `/api/v1/offline-media`.
- [x] **Offline Episodes Vault & Batch Queue**: Single-episode and batch episode range downloads (`.m3u8` multi-segment bundling, `.mp4`/`.webm` streaming, offline multi-language `.vtt` subtitle packs, local video import, `.ts`/`.mp4` device export) + **Downloads Offline** management tab in **My List** and offline-capable PWA shell (`sw.js`).
- [x] **Ad-Free Privacy Callout**: Brave & uBlock Origin protection card on embeds and settings.

### 🚧 Next Up / Planned
- [ ] **Android TWA / Desktop Shell Packaging**: Ready-to-build Capacitor/TWA wrapper manifest & APK release action for Android phones and Android TV.
- [ ] **Optional Self-Hosted Extractor Presets**: One-click preset switcher for custom public/private Consumet or AniWatch `.m3u8` providers inside Settings.
- [ ] **Watch Party / Room Sync**: Lightweight peer/room timestamp sync to watch episodes together with Discord friends.

---

## 🛠️ Tech Stack

- **Framework**: Next.js 14 (App Router, SSR + Serverless Route Handlers)
- **Language**: TypeScript & React 18
- **Styling**: Tailwind CSS
- **Video & Offline Storage**: `hls.js`, IndexedDB (`loft_offline_v1`), PWA Service Worker (`loft-v7`)
- **I18n**: `next-intl` (12 locales)
- **Metadata & Subtitles**: AniList GraphQL, AniZip, Kitsu, Jikan/MAL, AniSkip, Wyzie/OpenSubtitles (proxied to VTT)

---

## 🔒 Privacy & Security Safeguards

- Server-side external fetches strictly validate `https:` origins and block private/loopback/metadata addresses.
- Offline media downloads verify upstream MIME types and enforce a per-request 64 MB ceiling.
- All third-party credentials and OAuth secrets remain strictly on the server via environment variables; local libraries stay inside your browser unless you opt into AniList/Discord sync.

---

## 🚀 Getting Started

### Prerequisites

- Node.js 18.18+ (or 20+ LTS)
- `npm`

### 1. Clone & Install

```bash
git clone https://github.com/YOUR_USERNAME/anime-loft.git
cd anime-loft
npm install
```

### 2. Environment Variables (Optional)

Copy `.env.example` to `.env.local` if you want Discord OAuth & server-configured defaults:

```env
# Optional — public server-side API URL for automated .m3u8 HLS stream extraction (Consumet/AniWatch format)
HLS_EXTRACTOR_API_URL=

# Optional — Discord OAuth (if omitted, Discord sign-in displays setup instructions)
DISCORD_CLIENT_ID=
DISCORD_CLIENT_SECRET=
```

### 3. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## ☁️ Zero-Cost Deployment (Vercel)

Because the built-in `/api/v1/*` routes and app run natively as Next.js Serverless Functions, you can deploy completely free on Vercel Hobby, Netlify, or Render:

1. Push your repository to a **private GitHub repo**.
2. Import it into Vercel (or Railway / Render).
3. Add optional env vars (`DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `HLS_EXTRACTOR_API_URL`) and click **Deploy**.

---

## 📄 Disclaimer

**Anime Loft** is a private, non-profit project built for fans. It **does not host, upload, or distribute any video files on its servers**; all external cloud video streams are provided by third-party embed services, offline saves live strictly locally in the user's own browser storage, and catalog metadata is fetched from public APIs such as AniList.

---

<div align="center">
Made with ♥ in Brazil · For fans, by fans
</div>