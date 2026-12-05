# Changelog

All notable releases and upgrades for **Anime Loft** are documented in this file.

## [2.6.1] - 2026-12-05

### Added
- **Living Ambient Backdrop & 4 New Themes**: GPU-composited particle & aurora canvas (`AmbientBackdrop`) honoring `prefers-reduced-motion`, plus `Emerald`, `Sunset`, `Midnight`, and `Crimson` themes (10 total) and animated PC/TV/Mobile welcome stage.
- **Daily `#1`–`#6` Spotlights & Inline YouTube Trailers**: Luminous gradient daily spotlight headings, `#1`–`#6` ranking badges on slides and desktop thumbnails, and an inline trailer modal on hero slides.
- **HLS 1 / 2 / 3 Preset Switcher**: Dedicated one-tap **HLS 1 · EN Full**, **HLS 2 · {LOCALE} Dub**, and **HLS 3 · {LOCALE} Sub** selectors integrated with site language synchronization.
- **Full Manga Chapter Pagination, Fallback Provider & Reader Enhancements**: `/api/v1/manga/[id]` paginates up to 2,000 MangaDex chapters, verifies strict AniList ID matching, and automatically merges complete third-party chapter feeds (`Solo Leveling`, `Vinland Saga`, `Frieren`, `Jujutsu Kaisen`) whenever MangaDex lacks chapters; added Year & Status filters, sticky top reading progress bar, persisted page brightness dimmer (`60%`–`110%`), and **IndexedDB Offline Manga Chapter Downloads** synced with My List.
- **Anime & Manga Release Bell Alerts**: `/api/releases` and `ReleaseBell` now notify both upcoming simulcast anime episodes and recently updated releasing manga chapters in your library.
- **Discrete `+18` Parental Gate**: Removed exposed adult toggles from main Settings and browse defaults; `+18` access is unlocked exclusively via a 5-tap gesture on the Settings version footer modal.
- **Universal Status Selector & Episode `⋮` Menus**: Local + AniList two-way status tracking (`Assistindo`, `Planejando`, `Pausado`, `Reassistindo`, `Completado`, `Dropado`) for all users across anime detail pages, player, and My List, plus `⋮` quick-action menus on episode cards.
- **Mascot Sync, 3 New Accessories & Community Links**: Added **Glasses**, **Ribbon**, and **Halo** accessories (10 total), fixed mobile/TV sprite-name desync, updated CTA label to `"Recomendar anime"`, and added Discord SVG & GitHub icons across companion dock and Settings.
- **Universal Android Mobile & Android TV APK Pipeline**: Automated Capacitor Android + `LEANBACK_LAUNCHER` TV APK generation (`AnimeLoft-Universal-Mobile-TV.apk`), 320x180 TV banner & mipmap icon pipeline, in-app Releases download link in Settings, and standardized GitHub Issue/PR templates.

### Fixed
- **Pure Black Video Startup & Subtitle Layering**: Removed blurry cover poster flash on video startup, normalized 3-letter ISO subtitle codes, and enabled crisp automatic `'opaque'` hardsub-masking black bands for non-English translations so translated subtitles never collide over burned-in English captions.
- **YouTube-Style Scrubber Thumbnails & Continuity**: Added CORS headers on `/api/v1/stream-proxy` and proxied scrubber canvas extraction for reliable frame previews without stale frames or static covers, plus immediate continuity persistence on pause/seek and cleaner `<640px` mobile player controls.
- **Clean Manga Catalog Cards**: Stripped extra clutter badges and chapter counts from `/manga` cover cards to highlight crisp covers, titles, and release years.

## [2.6.0] - 2026-12-04

### Added
- **Daily Auto-Rotating Hero Spotlights**: Deterministic daily rotation (`getDailySpotlight`) selecting top airing, trending, and seasonal anime with a localized date badge and smooth auto-advance progress bar.
- **Frame-by-Frame Seek Bar Hover Preview**: Lazy lowest-bitrate HLS / MP4 video extractor generating real canvas frame thumbnails (`3s` bucket cache) on hover and touch scrub.
- **Cinema Subtitles & Auto-Sync Dubbing**: Clean stroke typography by default (with toggleable Cinema Clean / Subtle Backdrop / Dark Band styles + Top/Bottom positioning), clickable in-player subtitle selection without accidental file downloads, and automatic matching of both subtitles (`loft_auto_sync_subs`) and HLS audio dub tracks (`loft_auto_sync_dub`) to the active site language.
- **Watch Party ON/OFF Toggle & Ephemeral Room Chat**: Toggle Watch Party availability in player/settings and exchange live ephemeral text messages and emoji reactions inside Watch Party rooms (`/api/v1/party/[room]`).
- **Automatic Discord Rich Presence & Desktop IPC Bridge**: Live tracking of anime watching, manga chapter reading, and site browsing, synced via `BroadcastChannel`, PreMiD tags, `/api/v1/presence` relay, and a 1-click zero-dependency `animeloft-discord-rpc.mjs` script download in Settings.
- **Direct Multi-Tracker Sync (MyAnimeList, Kitsu, Simkl)**: Real `/api/v1/trackers/sync` connector + MAL XML list import and a dedicated **External Trackers** tab inside My List alongside AniList two-way anime & manga sync.
- **Android TWA / Capacitor & GitHub Packaging**: Added `capacitor.config.json`, `twa-manifest.json`, and `.github/workflows/build-shells.yml` automated release workflow.
- **Open-Source Legal & Compliance Suite**: Added `LICENSE` (MIT), `DMCA.md`, `PRIVACY.md`, `SECURITY.md`, `CONTRIBUTING.md`, and transparent non-hosting / DMCA disclosure in Footer & About page.

### Fixed
- **Arrow Key Seek Behavior**: `ArrowLeft` / `ArrowRight` now seek `-15s` / `+15s` cleanly (`N` / `P` remain bound to Next / Previous episode).
- **Subtitle Bar & Overlay Rendering**: Removed VTT download trigger on subtitle click, normalized messy labels (`Portuguese (- Portuguese(Brazil))` -> `Portuguese (Brazil)`), and eliminated oversized dark floating caption boxes.
- **Mascot Speech Bubble & Pedestal Proportions**: Refined companion speech card spacing, action button row symmetry, `/manga` context tips across all 12 locales, and Settings companion preview pedestal.
