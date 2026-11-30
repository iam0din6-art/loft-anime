<div align="center">

# 🌸 Anime Loft

### Um cantinho tranquilo da internet pra assistir anime — sem anúncios, sem fins lucrativos, sem complicação.

<img src="https://img.shields.io/badge/Next.js-14-000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js" />
<img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
<img src="https://img.shields.io/badge/Tailwind_CSS-3-38BDF8?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind" />
<img src="https://img.shields.io/badge/i18n-8_languages-0193E9?style=for-the-badge&logo=googletranslate&logoColor=white" alt="i18n" />
<img src="https://img.shields.io/badge/status-MVP-F6C85F?style=for-the-badge&logo=github&logoColor=white" alt="status" />

**Feito com ❤️ por um brasileiro e alguns amigos que conheci no Discord.**

</div>

---

## 🌙 Sobre o projeto

O **Anime Loft** nasceu de uma ideia simples: um lugar onde você chega em casa, abre o site e **só assiste anime**, numa boa, sem se preocupar com nada.

- 🚫 **Sem fins lucrativos.** Não tem anúncio, não tem paywall, não tem pegadinha.
- 🤝 **Feito pra comunidade.** A ideia é fortalecer e ajudar quem só quer assistir em paz.
- 🌍 **Multilíngue de verdade.** Interface em vários idiomas, com suporte a escrita da direita pra esquerda (árabe).
- 🇧🇷 **Criado por um brasileiro** junto com alguns amigos que conheci no Discord — de fã pra fã.
- 💚 **Open source.** O código é aberto, pode estudar, melhorar e contribuir.

> Anime Loft não hospeda nenhum arquivo de vídeo. Os streams vêm de provedores terceiros e os dados do catálogo vêm do AniList. É um projeto de fãs, sem vínculo com estúdios ou distribuidoras.

---

## ✨ O que dá pra fazer hoje

- 🏠 **Home** com destaques, em alta, da temporada, em exibição e mais bem avaliados
- 🔎 **Explorar (Browse)** com filtros de ano, temporada, formato, gênero e ordenação
- 📄 **Página de detalhe** com sinopse, nota, gêneros, estúdio e trailer
- ▶️ **Player** com legendado/dublado, troca de episódio, escolha de servidor e troca automática
- ❤️ **Minha Lista** com favoritos salvos no próprio dispositivo
- 🌐 **8 idiomas** com detecção automática e RTL
- 📱 **Responsivo** (PC, TV, celular) e tema claro/escuro

## 🗺️ Roadmap

- [x] Login via AniList (OAuth)
- [x] Busca, filtros, detalhe, player com auto-switch, favoritos e continuar assistindo
- [x] Configurações (tema, idioma, 18+, servidor padrão, AniList)
- [x] Mascote Yuki + PWA (manifest/ícones) + tema escuro
- [ ] Conta com favoritos e histórico sincronizados entre aparelhos
- [ ] Suporte a HLS (qualidade e velocidade reais)
- [ ] Service worker (offline) e mais idiomas

---

## 🌐 Idiomas suportados

| | Idioma | | Idioma |
|---|---|---|---|
| 🇬🇧 | English | 🇪🇸 | Español |
| 🇧🇷 | Português | 🇫🇷 | Français |
| 🇨🇳 | 中文 | 🇮🇳 | हिन्दी |
| 🇸🇦 | العربية (RTL) | 🇧🇩 | বাংলা |

Quer adicionar o seu? É só criar `src/messages/<código>.json` e listar o código em `src/i18n/config.ts`. 💪

---

## 🧱 Tecnologias

- **Next.js 14** (App Router) + **TypeScript** — o site é renderizado como HTML de verdade
- **Tailwind CSS** — o CSS é gerado automaticamente a partir dos componentes
- **next-intl** — traduções e rotas por idioma
- **AniList GraphQL** — catálogo (com cache e retry)

> 💡 "Cadê o HTML e o CSS?" — eles existem! O Next.js transforma os componentes em **HTML** e o Tailwind gera o **CSS** a cada build. Você não vê arquivos `.html`/`.css` soltos porque eles são compilados, mas o resultado é um site web normal.

---

## 🚀 Rodando localmente

```bash
npm install
npm run dev
```

Abra http://localhost:3000 (ele te leva pro seu idioma).

```bash
npm run build     # build de produção
npm run start     # serve o build
npm run typecheck # checagem de tipos
```

## 📁 Estrutura

```
src/
  app/[locale]/      # páginas (home, browse, anime, watch, list)
  components/        # header, hero, cards, player, etc.
  i18n/              # configuração de idiomas e navegação
  lib/               # cliente AniList e servidores de stream
  messages/*.json    # textos de cada idioma
```

## ☁️ Deploy

Importe o repositório na **Vercel** — ela detecta o framework sozinha. Grátis pra começar.

---

## 💬 Comunidade

- 💬 **Discord:** https://discord.gg/3qeKkseWSs
- 🐙 **GitHub:** https://github.com/iam0din6-art/AnimeLoft

Bombardeia ideias, reporta servidor quebrado, pede feature. O Loft é nosso. 🌸

---

<div align="center">

**Se você gosta de anime e curte a ideia, dá uma estrela no repo ⭐ e vem pra comunidade.**

<sub>Feito com calma, de madrugada, por um brasileiro e amigos do Discord. 🌙</sub>

</div>