# Environment Variables & OAuth Setup Guide

Guia completo de onde encontrar cada URL/chave e exatamente onde colar cada uma para colocar o **Anime Loft** no ar com tudo funcionando.

---

## 1. Onde colocar cada coisa

| Local | O que vai lá | Segurança |
| :--- | :--- | :--- |
| **Local (`.env.local`)** | Todas as variáveis públicas e secretas para rodar no seu PC (`npm run dev`). | Nunca envie `.env.local` para o GitHub (já está no `.gitignore`). |
| **Vercel (`Project → Settings → Environment Variables`)** | Todas as variáveis públicas e secretas para o site em produção. | Marque **Production**, **Preview** e **Development**. |
| **GitHub Actions (`Repo → Settings → Secrets and variables → Actions`)** | Apenas `ANIMELOFT_SITE_URL` em **Variables** para o monitor 24/7 testar seu site. | Não precisa colocar chaves do Discord/AniList aqui. |

---

## 2. Variáveis Públicas (URLs e IDs de aplicativo)

### `NEXT_PUBLIC_SITE_URL` e `APP_URL`
- **O que é:** A URL pública final do seu site.
- **Onde pegar:** No painel da **Vercel** após fazer o primeiro deploy (ex.: `https://animeloft.vercel.app`) ou seu domínio próprio (ex.: `https://animeloft.com`).
- **Onde colocar:** `.env.local` + Vercel Environment Variables + GitHub **Actions Variables** (`ANIMELOFT_SITE_URL`).

### `NEXT_PUBLIC_GITHUB_URL`
- **O que é:** O link público do seu repositório no GitHub.
- **Onde pegar:** Na barra de endereços do seu repositório (ex.: `https://github.com/joaopassos985/anime-loft`).
- **Onde colocar:** `.env.local` + Vercel Environment Variables.

### `NEXT_PUBLIC_ANILIST_CLIENT_ID` e `ANILIST_CLIENT_ID` *(Login e Sync do AniList)*
- **Onde achar:**
  1. Acesse [anilist.co/settings/developer](https://anilist.co/settings/developer) e clique em **Create New Client**.
  2. Em **Name**, coloque `Anime Loft`.
  3. Em **Redirect URL**, coloque:
     `https://SEU-DOMINIO/pt/settings` (ou `http://localhost:3000/pt/settings` para testar local).
  4. Copie o número de **Client ID** gerado.
- **Onde colocar:** `.env.local` + Vercel Environment Variables (mesmo número nas duas variáveis).

### `DISCORD_CLIENT_ID` *(Login com Discord)*
- **Onde achar:**
  1. Acesse [discord.com/developers/applications](https://discord.com/developers/applications) e clique em **New Application**.
  2. Abra a aba **OAuth2 → General**.
  3. Em **Redirects**, adicione:
     `https://SEU-DOMINIO/api/auth/discord/callback`
  4. Copie o **Client ID**.
- **Onde colocar:** `.env.local` + Vercel Environment Variables.

### `SIMKL_CLIENT_ID` *(Opcional — Sync com Simkl)*
- **Onde achar:** Em [simkl.com/settings/developer](https://simkl.com/settings/developer) → crie um app e copie o **Client ID**.
- **Onde colocar:** `.env.local` + Vercel Environment Variables.

### `ANIWATCH_API_URL` / `HLS_EXTRACTOR_API_URL` *(Opcional — Servidor HLS próprio)*
- **O que é:** URL pública caso você hospede sua própria API do AniWatch/Consumet. Se deixar vazio, o site continua usando os resolvedores integrados.
- **Onde colocar:** `.env.local` + Vercel Environment Variables.

### `NEXT_PUBLIC_MAINTENANCE_SECTIONS` *(Opcional — Avisos do Loft Guardian)*
- **O que é:** Lista separada por vírgula para colocar uma aba em aviso de manutenção (ex.: `manga` ou `watch,schedule`). Deixe vazio no dia a dia.

---

## 3. Variáveis Secretas (NUNCA envie em chats ou commits)

### `DISCORD_CLIENT_SECRET`
- **Onde achar:** No mesmo app do [Discord Developer Portal](https://discord.com/developers/applications) → aba **OAuth2 → General → Client Secret → Reset Secret**.
- **Onde colocar:** Apenas `.env.local` e Vercel Environment Variables.

### `SESSION_SECRET`
- **O que é:** Uma frase ou senha aleatória longa (mínimo 32 caracteres) para assinar cookies de sessão do Discord com segurança.
- **Como gerar:** Qualquer texto aleatório forte ou no terminal: `openssl rand -hex 32`.
- **Onde colocar:** Apenas `.env.local` e Vercel Environment Variables.

### `VIDNEST_CIPHER_KEY` *(Opcional)*
- **O que é:** Chave opcional caso use uma instância privada compatível com VidNest. Pode deixar em branco por padrão.
