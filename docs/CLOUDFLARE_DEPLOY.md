# Deploying Anime Loft on Cloudflare

Anime Loft runs full Next.js 14 App Router (`next-intl`, `/api/v1/*` streaming proxies, Discord OAuth) on **Cloudflare Workers** using **OpenNext for Cloudflare** (`@opennextjs/cloudflare`) with `nodejs_compat` enabled in `wrangler.toml`.

## 1. Quick Cloudflare Workers Deploy (CLI or Git Integration)
1. Install OpenNext adapter when deploying to Cloudflare:
   ```bash
   npm install -D @opennextjs/cloudflare wrangler
   ```
2. Build and deploy:
   ```bash
   npx wrangler d1 migrations apply loft-anime-leaderboard --remote
   npm run cf:build
   npm run cf:deploy
   ```
   Or in **Cloudflare Dashboard -> Workers & Pages -> Create -> Connect Git**:
   - **Build command**: `npx @opennextjs/cloudflare build`
   - **Deploy command**: `npx wrangler deploy`
   - Works natively with **Private GitHub repositories** on the Cloudflare Free plan.

The optional community ranking uses the `LEADERBOARD_DB` D1 binding in `wrangler.jsonc`.
For a new Cloudflare account, create the `loft-anime-leaderboard` database and set its ID in
that binding before applying the migration. Local development uses:

```bash
npx wrangler d1 migrations apply loft-anime-leaderboard --local
```

## 2. Environment Variables (Cloudflare Worker Secrets / Vars)
Configure in **Cloudflare Dashboard -> Worker -> Settings -> Variables & Secrets**:
- `NEXT_PUBLIC_SITE_URL`: your production domain (e.g. `https://animeloft.workers.dev` or custom domain)
- `APP_URL`: same production origin URL
- `NEXT_PUBLIC_ANILIST_CLIENT_ID`: AniList OAuth client ID
- `DISCORD_CLIENT_ID` & `DISCORD_CLIENT_SECRET`: Discord OAuth credentials
- `SESSION_SECRET`: random 32+ char secret for sealing OAuth cookies

Update the Redirect URLs in AniList (`<domain>/pt/settings`) and Discord Developer Portal (`<domain>/api/auth/discord/callback`).

## 3. Private Repository & Public Releases Setup
Keeping your source repository **Private** protects your codebase and features:
1. Make your source repo Private on GitHub (**Settings -> General -> Danger Zone -> Change visibility**).
2. Use the separate **Public** repo `iam0din6-art/AnimeLoft-Release` solely for compiled downloads and push **only** the contents of `/releases-repo/` (banner, download hub, install guide, `LICENSE`, `SECURITY.md`, `PRIVACY.md`, `DMCA.md`, issue templates — zero source code) into it:
   ```bash
   cd releases-repo
   git init -b main
   git add .
   git commit -m "chore: personalize public AnimeLoft-Release hub"
   git remote add origin https://github.com/iam0din6-art/AnimeLoft-Release.git
   git push -u origin main --force
   ```
3. Create a GitHub Personal Access Token (`Contents: Read and write` scoped only to `AnimeLoft-Release`) and save it in your private repo under **Settings -> Secrets and variables -> Actions**:
   - Secret: `RELEASES_TOKEN` = your token
   - Variable: `RELEASES_REPO` = `iam0din6-art/AnimeLoft-Release`
   - Variable: `ANIMELOFT_SITE_URL` = your Cloudflare URL
4. In **Cloudflare Worker/Pages -> Variables**, set:
   - `NEXT_PUBLIC_GITHUB_URL` = `https://github.com/iam0din6-art/AnimeLoft-Release`
   - `NEXT_PUBLIC_RELEASES_URL` = `https://github.com/iam0din6-art/AnimeLoft-Release` (or your Cloudflare R2 public URL)

The CI workflow (`Build & Package Shells`) will compile the `.apk` and PC installers privately and push the binaries plus `SHA256SUMS.txt` to `iam0din6-art/AnimeLoft-Release` automatically.

