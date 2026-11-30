# Loft Anime

Open source, non-profit, multilingual anime catalog and player.

## Stack

- **Next.js 14** (App Router) + **TypeScript**
- **Tailwind CSS** design tokens (Loft theme, dark/light)
- **next-intl** — 8 languages (en, pt, es, fr, zh, hi, ar, bn) with RTL
- **AniList** GraphQL catalog (server-rendered, cached)

## Getting started

```bash
npm install
npm run dev
```

Open http://localhost:3000 (redirects to your browser language).

## Scripts

- `npm run dev` — start dev server
- `npm run build` — production build
- `npm run start` — serve the production build
- `npm run typecheck` — TypeScript check

## Structure

```
src/
  app/[locale]/      # localized routes (layout, home page)
  components/        # header, hero, rows, cards, footer
  i18n/              # config, request loader, navigation helpers
  lib/anilist.ts     # AniList GraphQL client + types
  messages/*.json    # per-language strings
```

## Deploy

- **Vercel**: import the repo, framework preset auto-detected.
- Add more languages by creating `src/messages/<code>.json` and listing the code in `src/i18n/config.ts`.

## Roadmap

- Browse / filters, My list, detail modal, player (embeds + optional HLS)
- AniList OAuth + social login (Supabase Auth)
- Accounts, favorites and history sync