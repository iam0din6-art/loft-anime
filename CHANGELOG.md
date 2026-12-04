# Changelog

All notable releases and upgrades for **Anime Loft** are documented in this file.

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
