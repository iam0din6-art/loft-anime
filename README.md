<div align="center">

# 🌸 Anime Loft

**Every season, every story. A quiet loft to watch it all.**

A calm, minimalist, ad-free anime streaming, **Manga & Manhwa reading**, and discovery web app with responsive multi-device layouts (`PC`, `Mobile`, `TV`), a built-in zero-cost serverless API (`/api/v1`), Watch Party sync rooms, offline episode vault & in-site downloads, AniList two-way sync, Discord Rich Presence, and selectable interactive chibi companions.

</div>

---

## ✨ Highlights & New in v2

- **Quiet Theater & Smart Player**: Clean `16:9` theater with unobtrusive controls (zero overlay blocking embed menus), unified server selector + auto-failover, **Skip Intro / Outro** (`AniSkip`), **Next Episode** quick action, YouTube-style **seek-bar hover preview** (timestamp, OP/ED chapters, frame thumbnail), highest HLS quality & active UI-language subtitles selected first, and **Watch Party** room code sync (`?party=CODE`).
- **In-Site Downloads & Offline Vault**: Zero-friction single-episode and batch episode queue downloads (`IndexedDB` + PWA Service Worker `sw.js`), even from Embed mode via the built-in zero-config stream resolver (`AllAnime` + `HLS`), plus multi-language `.vtt` packs and local `.mp4`/`.ts` export.
- **Mangá & Manhwa Hub + Built-In Reader (`/manga`)**: Full catalog supporting Japanese **Mangá (`JP`)**, Korean **Manhwa (`KR`)**, and Chinese **Manhua (`CN`)** with high-resolution covers, strict server-enforced `+18 / Hentai` cookie gating (`loft_nsfw=1`), Webtoon continuous scroll & Page-by-Page reading modes, multi-language chapter selector (your active site language first), and hardened MangaDex image proxy.
- **Quick-Action Card Menus & Privacy Mode**: Clean `⋮` menu on anime cards and watch episode rows (Watch now, Continue EP, Status in list, Offline download), **Privacy Mode** hiding Continue Watching on the home screen, plus **Clear App Cache** and **Keyboard Shortcuts** modal.
- **Rich Anime Detail Pages (`/anime/[id]`)**: Studio badge, Production Staff cards, Characters & Voice Actors (`JP | EN` toggle), Next Episode countdown, Watch Order relation tree, and local Community Reviews.
- **Multi-Companion Corner Dock**: Switch anytime between **Nagisa Kubo**, **Sora**, **Ren**, and **Mochi** with 7 pixel-locked SVG accessories (*Classic, Scarf, Cat Ears, Cyber Visor, Headphones, Artist Beret, Crown*), non-overlapping opaque corner dock, and quick anime recommendations.
- **Built-in Serverless REST API (`/api/v1`)**: Zero-server routes for `search`, `anime`, `episodes`, `stream` (including built-in AllAnime `.m3u8`/`.mp4` resolver, WebVTT subtitles & AniSkip), `manga/[id]`, `manga/chapter/[chapterId]`, hardened `manga/image` proxy, `party/[room]`, `schedule`, and `offline-media`.
- **12 Languages with 100% Parity**: `pt` (Português BR), `en`, `bn` (বাংলা), `hi` (हिन्दी), `es`, `fr`, `de`, `ja`, `ko`, `ru`, `zh`, and `ar` (RTL).

---

## 🗺️ Roadmap

### ✅ Completed
- [x] **Multi-Device Core & 6 Themes**: PC, Mobile (bottom dock + touch gestures), and TV focus layouts; `Anilili`, `Animeflix`, `Dark`, `OLED`, `Sakura`, and `Light` themes + crisp `JetBrains Mono` / `Outfit` / `Plus Jakarta Sans` typography and `.loft-select` styling.
- [x] **Max-Resolution Artwork & Smart Cards**: Strict highest-res AniList cover preference (`extraLarge` -> `large`), adaptive hero typography, 3-dot quick-action context menus (`⋮`), and Privacy Mode toggle.
- [x] **Upgraded Player & Watch Party**: Unobstructed embed container, clean server picker popover + auto-failover, native HLS auto-max quality & UI-language subtitle priority, YouTube-style seek hover preview, AniSkip OP/ED jump, Up Next countdown, and ephemeral Watch Party sync rooms (`/api/v1/party/[room]`).
- [x] **In-Site Offline Downloads & Batch Vault**: Auto-resolved built-in stream downloader (works even when starting from Embed mode), single & multi-episode batch queue, offline VTT subtitles, and PWA `manifest.json` + Service Worker (`sw.js`).
- [x] **Mangá & Manhwa Hub + In-App Reader**: `/manga` discovery (`JP` / `KR` / `CN`), hardened `/api/v1/manga/*` + MangaDex At-Home high-res proxy, Webtoon vertical scroll & Page-by-Page reader, multi-language chapters, and strict `+18` filtering.
- [x] **Multi-Companion Chibi System**: 4 selectable chibi sprites (**Nagisa Kubo**, **Sora**, **Ren**, **Mochi**) with custom accessories and opaque corner dock.
- [x] **Expanded Anime Detail & Trackers**: Studio, Staff, Characters + JP/EN Voice Actors, Community Reviews, Keyboard Shortcuts modal, Clear Cache, and Trackers hub (`AniList` live two-way sync + MyAnimeList / Simkl / Kitsu panel).
- [x] **12-Locale Internationalization**: Complete verified key parity across all 12 supported locales.

### 🚧 Next Up / Planned
- [ ] **Android TWA / Desktop Shell Packaging**: Ready-to-build Capacitor/TWA APK release workflow wrapping `/manifest.json` for Android & Android TV.
- [ ] **Direct MyAnimeList / Simkl / Kitsu OAuth Sync**: Live multi-tracker two-way OAuth connectors alongside AniList.
- [ ] **Interactive Watch Party Text Chat**: Optional ephemeral emoji/message drawer inside synchronized Watch Party rooms.

---

## 🛠️ Tech Stack

- **Framework**: Next.js 14 (App Router, SSR + Serverless Route Handlers)
- **Language**: TypeScript & React 18
- **Styling**: Tailwind CSS + `motion` + `lucide-react`
- **Video, Manga & Offline Storage**: `hls.js`, MangaDex At-Home proxy, IndexedDB (`loft_offline_v1`), PWA Manifest + Service Worker (`sw.js`)
- **I18n**: `next-intl` (12 locales)
- **Metadata & Subtitles**: AniList GraphQL, MangaDex, AniZip, Kitsu, AniSkip, AllAnime resolver, Wyzie/OpenSubtitles (WebVTT)

---

## 🔒 Privacy & Security Safeguards

- Server-side external media and MangaDex proxies strictly enforce HTTPS URL validation, host allowlists, private/loopback/metadata IP blocking, non-SVG `image/*` MIME checks, and strict size ceilings (`15 MB` images / `64 MB` offline streams).
- Adult (`18+ / Hentai`) endpoints and views validate the `loft_nsfw=1` cookie strictly on the server before querying or returning explicit titles and MangaDex `erotica`/`pornographic` results.
- Watch Party room codes are normalized and validated (`^[A-Z0-9]{4,12}$`) with capped room memory and automatic TTL expiration.

---

## 🚀 Getting Started

### Prerequisites
- Node.js 18.18+ (or 20+ LTS) and `npm`

### Run Development Server
```bash
npm install
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

### Production Build
```bash
npm run build
npm start
```

---

<div align="center">
Made with ♥ in Brazil · Private & Non-Profit · For fans, by fans
</div>