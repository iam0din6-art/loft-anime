# Changelog

All notable releases and upgrades for **Anime Loft** are documented in this file.

## [2.7.0] - 2026-12-12

### Added
- **Unified Anime + Manga Search, Genre Cards & Browse Refinement**: Search modal now queries both Anime and Manga with local recent-search history; `/browse` adds **Status**, **Minimum Score**, and **Episode Length** filters alongside a visual **Genre Card Grid**.
- **Airing Countdown, Canon vs. Filler Guide & Personal Ratings**: Anime detail pages display live next-episode countdowns (`AiringCountdown`), inline **Canon-Only** episode filters and filler indicators, plus **1–10 personal star ratings** and instant search inside **My List**.
- **Manga Double-Page Spread, RTL/LTR Direction & Silent Prefetch**: Reader supports dual-page spread mode (`2 Páginas`), automatic/manual RTL/LTR reading direction, and silent prefetch of the next chapter.
- **Direct 1-Click Installer Downloads (`Settings → Apps`)**: Added direct `/releases/latest/download/...` buttons for **Android/TV Universal APK**, **Windows Setup & Portable (`.exe`)**, **Linux (`.AppImage` & `.deb`)**, and **macOS (`.dmg`)** synced across all 12 locales.

### Fixed
- **Windows (`.exe`) & Linux (`.AppImage` / `.deb`) Desktop CI Packaging**: Added pure-Node Vista+ `icon.ico` & multi-size `icons/*.png` generation, disabled `winCodeSign` symlink extraction (`CSC_IDENTITY_AUTO_DISCOVERY=false` + `signAndEditExecutable=false`), split `nsis` and `portable` `artifactName` templates, added required Linux `.deb` maintainer email & `homepage`, enabled `APPIMAGE_EXTRACT_AND_RUN=1` for Ubuntu 24.04 runners, and guarded Electron `did-fail-load` against third-party iframe subframes.

## [2.6.4] - 2026-12-09

### Added
- **Multi-Language Dub Discovery & Browse Sub/Dub Filter**: Filter Browse by **All / Subbed / Dubbed**, display available dub language badges (`PT`, `EN`, `ES`, `FR`, `DE`, `JP`, `KO`, `ZH`, `HI`, `AR`, `RU`, `BN`) on anime detail pages and inside the player, and set a **Preferred Dub Language** in Settings.
- **Subtitle Size Controls (`sm` / `md` / `lg` / `xl`)**: Adjust subtitle sizing directly in the HLS player, live subtitle preview stage, and Settings.
- **Bidirectional Watch Party Sync & Live Chat**: Authoritative room host/guest timestamps, participant presence, live chat + reactions, and automatic keepalive cleanup on tab close.
- **Commemorative Quote Pools & Blizzard Entrance**: Rotating localized messages across all 9 holidays, winter blizzard entrance animation, and crisp non-pixelated winter sweater artwork for Nagisa Kubo, Sora, Ren, and Mochi.
- **API Cache Flush & Party Probe**: Added Watch Party diagnostics and 1-click server API cache flush to Loft Guardian (`POST /api/v1/health`).

### Fixed
- **Seasonal Particle Reset**: Switching away from Winter (`Spring`, `Summer`, `Autumn`) now immediately clears active snowflakes and renders crisp season-matched particles.
- **Complete Manga Chapters & Stream Caching**: Fixed multi-source chapter pagination truncation and reduced stream resolution latency via in-flight deduplication and warm route caching.
- **GitHub Presentation & APK CI Hardening**: Updated `README.md` banner to `./public/assets/og.png`, aligned theme naming to **Coffee & Cozy**, hardened Android SDK license pipes in `build-shells.yml`, and synced all 12 locale files (`HLS 1–4`).

## [2.6.3] - 2026-12-07

### Added
- **Coffee & Cozy Theme (`cafe`)**: Warm roasted espresso, oat-cream, and amber honey theme with subtle rainy-afternoon ambience in `AmbientBackdrop` and Coffee icon toggle.
- **Automatic & Selectable Seasonal Decor (`Estações do Ano`)**: Automatically switches between **Winter** (falling snowflakes + frosted snow caps along headers, footers, and anime card covers), **Spring** (drifting cherry blossoms), **Summer** (golden sunbeam bokeh), and **Autumn** (drifting maple leaves), with instant preview/override in Settings and Footer.
- **Hourly Autonomous Supervisor (`Loft Guardian`)**: Upgraded `.github/workflows/site-monitor.yml` to run every **1 hour (`0 * * * *`)** verifying SSR pages, `/api/v1/health`, `/api/v1/stream/154587/1`, and `/api/v1/manga/30013`. Added headless client `GuardianSentinel` for hourly background audits, horizontal mobile overflow detection, broken cover checks, and automatic stale bundle cache self-healing.

### Fixed
- **Mobile Player Touch Bugs & Decluttered Theater UI**: Eliminated ghost touch-hover states that prevented fullscreen auto-hide, removed accidental center-screen pause taps while playing, ignored swipe/scroll drags (`> 14px`) from tap gestures, isolated touch-safe scrub bar (`touch-action: none`), streamlined mobile bottom bar into a single compact row + gear popover, and reorganized player dock actions into clean collapsible Audio/Subtitles and Tools drawers.

## [2.6.2] - 2026-12-06

### Added
- **VidNest-Style Audio Track & 12-Language Subtitle Selector**: Streamlined HLS engine into 4 clean tiers (`HLS 1 · Clean Raw`, `HLS 2 · Dub/Multi`, `HLS 3 · Raw 2`, `HLS 4 · Raw 3`) with a unified in-dock Audio + 12-language WebVTT matrix (`pt`, `en`, `es`, `fr`, `de`, `ja`, `ko`, `ru`, `zh`, `ar`, `hi`, `bn`) and two-pass subtitle diversity resolution.
- **Loft Guardian 24/7 Monitor, Helper & Per-Tab Maintenance System**: Live `/api/v1/health` probe across AniList, HLS/VidNest/AllAnime, OpenSubtitles, MangaDex, AniSkip, and OAuth config; interactive **24/7 Helper** modal in Mascot, Footer, and Settings with 1-click cache/SW repair, HLS reset, diagnostic export, and per-tab maintenance preview (`NEXT_PUBLIC_MAINTENANCE_SECTIONS`).
- **Automated GitHub Watchdog (`.github/workflows/site-monitor.yml`) & `check:i18n`**: Runs every 6 hours against `ANIMELOFT_SITE_URL` to verify routes & `/api/v1/health` with automatic GitHub Issue creation/recovery, plus `scripts/verify-i18n.mjs` enforced in CI.
- **Architecture Docs & Repo Cleanup**: Added `docs/ARCHITECTURE.md`, removed unreferenced temporary assets, and updated `.gitignore` + `.env.example`.

### Fixed
- **Fullscreen Bar Stuck & Touch Controls**: Fullscreen now targets only the video theater container (`videoStageRef`) instead of keeping headers visible; bars and fallback intro pills auto-hide after `2.6s` with `cursor-none` idle playback, single-tap HUD toggle, double-tap `±15s` / play-pause, and Safari `webkit*` fullscreen fallbacks.
- **Multi-Source Manga & Manhwa Chapter Completeness**: `/api/v1/manga/[id]` now cross-matches MangaDex via MyAnimeList `links.mal` ID + fuzzy token overlap (`>= 0.85`) alongside resilient WeebCentral relative/absolute chapter scraping.
- **Production Prerender & CI Pipeline**: Added root `src/app/global-error.tsx`, unified `robots.ts` canonical domain (`animeloft.vercel.app`), enforced `NODE_ENV=production` in `verify-web` CI, and polished mobile/TV/Light-theme contrast across Hero scrims, cards, My List Offline tab, and Manga chapter search.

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
