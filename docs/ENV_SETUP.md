# Environment Variables, OAuth & GitHub Actions Setup Guide

Guia completo de onde encontrar cada URL/chave e exatamente onde colar cada uma para deixar o **Anime Loft** (`https://loft-anime.vercel.app`) e o repositório [`iam0din6-art/loft-anime`](https://github.com/iam0din6-art/loft-anime) 100% integrados.

---

## 1. Onde colocar cada coisa

| Local | O que vai lá | Segurança |
| :--- | :--- | :--- |
| **Local (`.env.local`)** | Todas as variáveis públicas e secretas para rodar no seu PC (`npm run dev`). | Nunca envie `.env.local` para o GitHub (já está no `.gitignore`). |
| **Vercel (`Project → Settings → Environment Variables`)** | Todas as variáveis públicas e secretas do site em produção. | Marque **Production**, **Preview** e **Development**. |
| **GitHub Actions — Variables (`Repo → Settings → Secrets and variables → Actions → Variables`)** | `ANIMELOFT_SITE_URL` (opcional — por padrão já usa `https://loft-anime.vercel.app`). | Apenas URL pública. |
| **GitHub Actions — Secrets (`Repo → Settings → Secrets and variables → Actions → Secrets`)** | `ANDROID_KEYSTORE_*` (opcional, para assinar o APK sempre com a mesma chave). | Nunca exponha arquivos `.jks` ou senhas em commits. |

---

## 2. Variáveis da Vercel e `.env.local` (Públicas)

### `NEXT_PUBLIC_SITE_URL` e `APP_URL`
- **Valor para o seu site:** `https://loft-anime.vercel.app` (ou seu domínio customizado, sem `/` no final).
- **Onde achar:** Painel da **Vercel → Project → Domains** (já aparece no topo do seu GitHub About).
- **Onde colocar:** `.env.local` + Vercel Environment Variables.

### `NEXT_PUBLIC_GITHUB_URL`
- **Valor para o seu repo:** `https://github.com/iam0din6-art/loft-anime`
- **Onde achar:** Barra de endereços do seu repositório no GitHub.
- **Onde colocar:** `.env.local` + Vercel Environment Variables.

### `NEXT_PUBLIC_ANILIST_CLIENT_ID` e `ANILIST_CLIENT_ID` *(Login e Sync do AniList)*
- **Onde achar:**
  1. Acesse [anilist.co/settings/developer](https://anilist.co/settings/developer) e clique em **Create New Client**.
  2. Em **Name**, coloque `Anime Loft`.
  3. Em **Redirect URL**, coloque:
     `https://loft-anime.vercel.app/pt/settings` *(e, se testar localmente, adicione também `http://localhost:3000/pt/settings` ou crie um 2º client para dev)*.
  4. Copie o número gerado em **Client ID**.
- **Onde colocar:** `.env.local` + Vercel Environment Variables (cole o mesmo ID nas duas).

### `DISCORD_CLIENT_ID` *(Login com Discord)*
- **Onde achar:**
  1. Acesse [discord.com/developers/applications](https://discord.com/developers/applications) → **New Application** (ou abra sua app existente).
  2. Vá em **OAuth2 → General**.
  3. Em **Redirects**, adicione:
     `https://loft-anime.vercel.app/api/auth/discord/callback`
  4. Copie o **Client ID**.
- **Onde colocar:** `.env.local` + Vercel Environment Variables.

### `SIMKL_CLIENT_ID` *(Opcional — Sync com Simkl)*
- **Onde achar:** [simkl.com/settings/developer](https://simkl.com/settings/developer) → crie um app → copie o **Client ID**.
- **Onde colocar:** `.env.local` + Vercel Environment Variables.

### `ANIWATCH_API_URL` / `HLS_EXTRACTOR_API_URL` *(Opcional — Servidor HLS próprio)*
- **O que é:** URL pública caso você hospede uma instância própria de AniWatch/Consumet. Se deixar em branco, o site usa os resolvedores integrados automaticamente.
- **Onde colocar:** `.env.local` + Vercel Environment Variables.

### `NEXT_PUBLIC_MAINTENANCE_SECTIONS` *(Opcional — Avisos do Loft Guardian)*
- **O que é:** Lista separada por vírgula para colocar abas em aviso de manutenção (ex.: `manga` ou `watch,schedule`). Deixe vazio em operação normal.

---

## 3. Variáveis Secretas da Vercel e `.env.local` (NUNCA envie em commits)

### `DISCORD_CLIENT_SECRET`
- **Onde achar:** No [Discord Developer Portal](https://discord.com/developers/applications) → abra seu app → **OAuth2 → General → Client Secret** (clique em **Reset Secret** se não salvou quando criou).
- **Onde colocar:** Apenas `.env.local` e Vercel Environment Variables.

### `SESSION_SECRET`
- **O que é:** Uma chave aleatória longa (mínimo 32 caracteres) para assinar o cookie de sessão do Discord.
- **Como gerar:** No terminal rode `openssl rand -hex 32` (ou crie uma senha aleatória longa com letras e números).
- **Onde colocar:** Apenas `.env.local` e Vercel Environment Variables.

### `VIDNEST_CIPHER_KEY` *(Opcional)*
- **O que é:** Chave opcional apenas se você rodar uma instância privada compatível com VidNest. Pode ficar vazia.

---

## 4. Variáveis e Secrets do GitHub Actions (`build-shells.yml` e `site-monitor.yml`)

Abra no seu repositório: **Settings → Secrets and variables → Actions**.

### Aba **Variables** (Pública — Opcional, padrão já configurado)
- **`ANIMELOFT_SITE_URL`**: `https://loft-anime.vercel.app`
  - Usada pelo **Loft Guardian 24/7** (`.github/workflows/site-monitor.yml`) e pelo gerador de APK Android/TV (`.github/workflows/build-shells.yml`).
  - Se não preencher, ambos já usam `https://loft-anime.vercel.app` por padrão; só precisa cadastrar se mudar para um domínio próprio.

### Aba **Secrets** (Opcional — Assinatura Persistente do APK Android)
> **Importante:** Se você **não** configurar nenhum desses 4 secrets, o workflow gera uma assinatura temporária automaticamente e o APK compila normalmente! Só vale criar se você quiser atualizar versões futuras do APK por cima da antiga no celular/TV sem desinstalar.

Como gerar em 1 minuto (PC/Mac/Linux com Java instalado):
```bash
keytool -genkeypair -v -keystore loft-anime-release.jks -alias loftanime -keyalg RSA -keysize 2048 -validity 10000
base64 -w 0 loft-anime-release.jks   # Linux (ou: base64 -i loft-anime-release.jks no macOS)
```
Depois adicione em **Repository secrets**:
- **`ANDROID_KEYSTORE_BASE64`**: saída do comando `base64` acima (em uma linha só).
- **`ANDROID_KEY_ALIAS`**: `loftanime` (o mesmo `-alias` usado no comando).
- **`ANDROID_KEYSTORE_PASSWORD`**: senha escolhida para o arquivo `.jks`.
- **`ANDROID_KEY_PASSWORD`**: senha escolhida para a chave (normalmente igual à senha do keystore).
