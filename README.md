<div align="center">

# 🌸 Anime Loft

### A quiet little corner of the internet to watch anime — no ads, non-profit, no hassle.

<img src="https://img.shields.io/badge/Next.js-14-000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js" />
<img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
<img src="https://img.shields.io/badge/Tailwind_CSS-3-38BDF8?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind" />
<img src="https://img.shields.io/badge/i18n-8_languages-0193E9?style=for-the-badge&logo=googletranslate&logoColor=white" alt="i18n" />
<img src="https://img.shields.io/badge/status-MVP-F6C85F?style=for-the-badge&logo=github&logoColor=white" alt="status" />

**Made with ❤️ by a Brazilian and a few friends I met on Discord.**

</div>

---

## 🌙 About the project

**Anime Loft** was born from a simple idea: a place where you get home, open the site and **just watch anime**, easygoing, without worrying about anything.

- 🚫 **Non-profit.** No ads, no paywall, no catch.
- 🤝 **Built for the community.** The goal is to strengthen and help anyone who just wants to watch in peace.
- 🌍 **Truly multilingual.** Interface in several languages, with right-to-left support (Arabic).
- 🇧🇷 **Created by a Brazilian** together with a few friends I met on Discord — fan to fan.
- 💚 **Open source.** The code is open; study it, improve it, contribute.

> Anime Loft does not host any video files. Streams come from third-party providers and catalog data comes from AniList. It is a fan project, with no affiliation to studios or distributors.

---

## ✨ What you can do today

- 🏠 **Home** with highlights, trending, this season, airing and top rated
- 🔎 **Browse** with filters for year, season, format, genre and sorting
- 📄 **Detail page** with synopsis, score, genres, studio and trailer
- ▶️ **Player** with sub/dub, episode switching, server selection and auto-switch
- ❤️ **My List** with favorites saved on your own device
- 🌐 **8 languages** with automatic detection and RTL
- 📱 **Responsive** (PC, TV, mobile) and light/dark theme

## 🗺️ Roadmap

- [x] AniList login (OAuth)
- [x] Search, filters, detail, player with auto-switch, favorites and continue watching
- [x] Settings (theme, language, 18+, default server, AniList)
- [x] Yuki mascot + PWA (manifest/icons) + dark theme
- [ ] Account with favorites and history synced across devices
- [ ] HLS support (real quality and speed)
- [ ] Service worker (offline) and more languages

---

## 🌐 Supported languages

| | Language | | Language |
|---|---|---|---|
| 🇬🇧 | English | 🇪🇸 | Español |
| 🇧🇷 | Português | 🇫🇷 | Français |
| 🇨🇳 | 中文 | 🇮🇳 | हिन्दी |
| 🇸🇦 | العربية (RTL) | 🇧🇩 | বাংলা |

Want to add yours? Just create `src/messages/<code>.json` and list the code in `src/i18n/config.ts`. 💪

---

## 🧱 Tech stack

- **Next.js 14** (App Router) + **TypeScript** — the site is rendered as real HTML
- **Tailwind CSS** — the CSS is generated automatically from the components
- **next-intl** — translations and locale-based routing
- **AniList GraphQL** — catalog (with cache and retry)

> 💡 "Where are the HTML and CSS?" — they exist! Next.js turns the components into **HTML** and Tailwind generates the **CSS** on every build. You don't see loose `.html`/`.css` files because they are compiled, but the result is a normal website.

---

## 🚀 Running locally

```bash
npm install
npm run dev
```

Open http://localhost:3000 (it takes you to your language).

```bash
npm run build     # production build
npm run start     # serve the build
npm run typecheck # type checking
```

## 📁 Structure

```
src/
  app/[locale]/      # pages (home, browse, anime, watch, list)
  components/        # header, hero, cards, player, etc.
  i18n/              # language config and navigation
  lib/               # AniList client and stream servers
  messages/*.json    # text for each language
```

## ☁️ Deploy

Import the repository into **Vercel** — it detects the framework on its own. Free to start.

---

## 💬 Community

- 💬 **Discord:** https://discord.gg/3qeKkseWSs
- 🐙 **GitHub:** https://github.com/iam0din6-art/AnimeLoft

Drop ideas, report a broken server, request a feature. The Loft is ours. 🌸

---

<div align="center">

**If you like anime and enjoy the idea, give the repo a star ⭐ and join the community.**

<sub>Made slowly, late at night, by a Brazilian and friends from Discord. 🌙</sub>

</div>