# Contributing to Anime Loft

Thank you for helping make **Anime Loft** calmer, faster, and accessible to anime and manga fans around the world.

## Development Workflow

```bash
npm install
cp .env.example .env.local
npm run dev
```

Before opening a pull request, please verify:
1. `npm run typecheck` (`tsc --noEmit`) passes with zero errors.
2. `npm run lint` (`next lint`) passes cleanly.
3. `npm run build` completes without errors.
4. Any new UI strings added under `src/messages/*.json` are added identically across **all 12 supported locales**: `ar`, `bn`, `de`, `en`, `es`, `fr`, `hi`, `ja`, `ko`, `pt`, `ru`, `zh`.

## Code & Legal Guidelines
- Keep code modular, strongly typed with TypeScript, and styled with Tailwind CSS + existing CSS theme variables (`--bg`, `--surface`, `--accent`, etc.).
- Do **not** commit copyrighted video files, scraped commercial databases, private `.env` secrets, or adware/tracking scripts.
- All third-party proxies must validate HTTPS origins and block private IP ranges.
