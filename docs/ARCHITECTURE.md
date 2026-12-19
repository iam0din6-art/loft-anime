# Anime Loft Architecture & Repository Guide

This document describes the layout, API v1 endpoints, player pipelines, 24/7 monitoring (`Loft Guardian`), and packaging workflows for **Anime Loft v2.7.0**.

---

## 1. Repository Layout

```text
.
├── .github/
│   ├── ISSUE_TEMPLATE/         # Bug & Feature YAML issue forms + contact links
│   ├── pull_request_template.md
│   └── workflows/
│       ├── build-shells.yml    # CI verification (i18n, lint, build, typecheck) + Android/TV APK build
│       └── site-monitor.yml    # Scheduled 24/7 HTTP + /api/v1/health monitor with auto GitHub Issues
├── docs/
│   └── ARCHITECTURE.md         # System overview, APIs & maintenance docs
├── public/
│   ├── assets/                 # PWA icons, OG banner, and companion sprites (nagisa-kubo + companions/*)
│   ├── manifest.json           # Web App Manifest for PC, Android, iOS & TV
│   ├── offline.html            # Service Worker offline fallback page
│   └── sw.js                   # Offline caching service worker
├── scripts/
│   ├── prepare-android-shell.mjs # Capacitor Android + LEANBACK_LAUNCHER TV manifest patcher
│   └── verify-i18n.mjs         # Validates 100% key parity across all 12 src/messages/*.json files
└── src/
    ├── app/
    │   ├── [locale]/           # 12 localized App Router pages (home, browse, manga, schedule, watch, list, settings, about)
    │   ├── api/                # Serverless route handlers (/api/v1/*, auth, player proxies)
    │   ├── global-error.tsx    # Root error boundary
    │   ├── robots.ts           # Robots & sitemap directives
    │   └── sitemap.ts          # Dynamic localized sitemap
    ├── components/             # Modular UI components (player, hls-player, loft-guardian, manga-reader, mascot, settings, etc.)
    ├── hooks/                  # Client hooks (use-pwa-install, etc.)
    ├── i18n/                   # next-intl routing & locale configs (12 locales + RTL support for Arabic)
    ├── lib/                    # AniList, MangaDex/WeebCentral, HLS/VTT resolver, offline Vault, site-status
    └── messages/               # 12 locale JSON dictionaries (ar, bn, de, en, es, fr, hi, ja, ko, pt, ru, zh)
```

---

## 2. Serverless API (`/api/v1`)

| Endpoint | Purpose |
| :--- | :--- |
| `GET /api/v1` | API index & version metadata |
| `GET /api/v1/search?q=...` | AniList anime & manga catalog search |
| `GET /api/v1/anime/[id]` | Full AniList anime metadata, relations, characters & staff |
| `GET /api/v1/anime/[id]/episodes` | Episode index merged from AniZip & Kitsu fallbacks |
| `GET /api/v1/stream/[id]/[ep]` | Embeds, clean HLS 1–4 streams, multi-language VTT tracks & AniSkip intervals |
| `GET /api/v1/stream-proxy` | Strict HTTPS-only CORS proxy blocking private/SSRF ranges |
| `GET /api/v1/manga/[id]` | MangaDex + MAL ID + fuzzy match + WeebCentral multi-source chapter indexer |
| `GET /api/v1/manga/chapter/[chapterId]` | Chapter page image resolver (HD & Data-Saver) |
| `GET /api/v1/manga/image` | HTTPS allowlisted image proxy |
| `GET /api/v1/schedule` | Weekly simulcast schedule from AniList airing schedules |
| `GET /api/v1/health` | Live probe across AniList, HLS/VidNest/AllAnime, OpenSubtitles, MangaDex, AniSkip & OAuth |
| `POST /api/v1/trackers/sync` | Real MyAnimeList, Kitsu & Simkl list connector |
| `GET/POST /api/v1/party/[room]` | Ephemeral Watch Party room sync & live chat |
| `GET/POST /api/v1/presence` | Discord Rich Presence relay for Desktop IPC bridge |

---

## 3. Player Architecture (HLS 1–4 & 12-Language Matrix)

- **Clean Raw Streams (`HLS 1` – `HLS 4`)**: Prioritizes clean soft-subbed Japanese raw and dedicated English dub sources (`cleanRaw: true`) before hardsubbed mirrors so external WebVTT subtitles never collide over burned-in captions.
- **Two-Pass Subtitle Selection**: `resolveSubtitlesForEpisode` runs a first pass guaranteeing one best VTT track per ISO language across all 12 site languages (`pt`, `en`, `es`, `fr`, `de`, `ja`, `ko`, `ru`, `zh`, `ar`, `hi`, `bn`) before filling backup mirrors.
- **VidNest-Style Controls & Fullscreen Fix**: Fullscreen targets exclusively the theater video stage (`videoStageRef`), hiding page chrome cleanly, auto-hiding HUD controls after `2.6s` of playback, and supporting mobile single-tap HUD toggle + double-tap `±15s`/play-pause gestures.

---

## 4. Loft Guardian 24/7 Monitoring & Maintenance

- **In-App Diagnostics (`LoftGuardianModal`)**: Accessible from the Companion bubble (`Assistente 24/7`), Settings, Footer, and active Maintenance Banners. Probes `/api/v1/health`, summarizes current features, and includes 1-click browser self-repair (Service Worker/cache flush, HLS override reset, JSON diagnostic copy).
- **Per-Tab Maintenance Notices**: Set `NEXT_PUBLIC_MAINTENANCE_SECTIONS=manga,watch` (comma-separated from `home,browse,watch,manga,schedule,list,accounts`) or test locally inside the Guardian modal. Other tabs remain unaffected while flagged tabs display a clear notice.
- **Automated GitHub Actions Watchdog (`.github/workflows/site-monitor.yml`)**: Runs every 1 hour (`cron: '0 * * * *'`) against `ANIMELOFT_SITE_URL` (defaulting to `https://loft-anime.iam0din6.workers.dev`), probing core pages and `/api/v1/health`, writing Markdown diagnostics to the workflow summary, and opening/auto-closing a `site-monitor` GitHub Issue on outage/recovery.
