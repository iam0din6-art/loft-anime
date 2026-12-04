# Privacy Policy

**Anime Loft** is designed around local-first privacy with zero commercial tracking, zero advertising SDKs, and zero server-side user database.

## 1. Data Stored Locally in Your Browser
Preferences, library lists, and offline caches remain exclusively on your device using browser `localStorage`, cookies, and `IndexedDB`:
- **Preferences**: Theme, device layout (`pc`/`tv`/`mobile`), player settings, subtitle style/position, companion selection, and `loft_nsfw` content filter cookie.
- **Library & Progress**: Watch history (`loft_continue`), favorites (`loft_favs`, `loft_manga_favs`), manga reading progress (`loft_manga_progress`), and synced external list snapshots (`loft_imported_tracker_entries`).
- **Offline Vault**: Optional browser-local downloads stored inside your browser's `IndexedDB` (`loft_offline_v1`).

## 2. Optional Third-Party Account Connections
All integrations are strictly opt-in:
- **AniList OAuth**: Uses client-side implicit grant or configured App ID; tokens stay in your browser `localStorage` and talk directly to `graphql.anilist.co`.
- **Discord OAuth & Rich Presence Relay**: OAuth sessions use HTTP-only cookies. When **Discord Rich Presence** is enabled, transient activity metadata is sent to `/api/v1/presence` under a random client-generated `rpcSyncKey`, kept in volatile memory for at most **30 minutes** (stale after 5 minutes), and never written to disk.
- **External Trackers (MyAnimeList / Kitsu / Simkl)**: Queries only public user lists or user-provided read tokens in-memory without retaining credentials.

## 3. Ephemeral Watch Party Rooms
Watch Party rooms (`/api/v1/party/[room]`) keep synchronized playback timestamps and optional ephemeral chat messages strictly in volatile server memory with automatic expiration after inactivity.

## 4. Deleting Your Data
You can erase all locally stored favorites, history, offline episodes, and tracker caches at any time from **Settings → Clear history & favorites** or **Clear app cache**.
