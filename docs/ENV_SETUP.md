# Environment Variables, OAuth & GitHub Actions Setup Guide

Guia completo de onde encontrar cada URL/chave e exatamente onde colar cada uma para deixar o **Anime Loft** (`https://loft-anime.iam0din6.workers.dev`) e o repositório [`iam0din6-art/loft-anime`](https://github.com/iam0din6-art/loft-anime) integrados.

---

## 1. Onde colocar cada coisa

| Local | O que vai lá | Segurança |
| :--- | :--- | :--- |
| **Local (`.env.local`)** | Todas as variáveis públicas e secretas para rodar no seu PC (`npm run dev`). | Nunca envie `.env.local` para o GitHub (já está no `.gitignore`). |
| **Cloudflare Workers (`Workers & Pages → loft-anime → Settings → Variables and Secrets`)** | Variáveis públicas e secrets do Worker em produção. | Use variables para valores públicos e secrets para credenciais. |
| **GitHub Actions — Variables (`Repo → Settings → Secrets and variables → Actions → Variables`)** | `ANIMELOFT_SITE_URL` (opcional — padrão `https://loft-anime.iam0din6.workers.dev`). | Apenas URL pública. |
| **GitHub Actions — Secrets (`Repo → Settings → Secrets and variables → Actions → Secrets`)** | `ANDROID_KEYSTORE_*` (opcional, para assinar o APK sempre com a mesma chave). | Nunca exponha arquivos `.jks` ou senhas em commits. |

---

## 2. Variáveis do site e `.env.local` (Públicas)

### `NEXT_PUBLIC_SITE_URL` e `APP_URL`
- **Valor para o seu site:** `https://loft-anime.iam0din6.workers.dev` (ou seu domínio customizado, sem `/` no final).
- **Onde achar:** **Cloudflare → Workers & Pages → loft-anime → Domains & Routes**.
- **Onde colocar:** `.env.local` e nas variables de produção do Cloudflare Worker. `NEXT_PUBLIC_SITE_URL` também é incorporada durante o build; defina-a no ambiente que executa `npm run cf:build` quando usar domínio próprio.

### `NEXT_PUBLIC_GITHUB_URL`
- **Valor para o seu repo:** `https://github.com/iam0din6-art/loft-anime`
- **Onde achar:** Barra de endereços do seu repositório no GitHub.
- **Onde colocar:** `.env.local` + variables do Cloudflare Worker.

### `NEXT_PUBLIC_ANILIST_CLIENT_ID` e `ANILIST_CLIENT_ID` *(Login e Sync do AniList)*
- **Onde achar:**
  1. Acesse [anilist.co/settings/developer](https://anilist.co/settings/developer) e clique em **Create New Client**.
  2. Em **Name**, coloque `Anime Loft`.
  3. Em **Redirect URL**, coloque:
     `https://loft-anime.iam0din6.workers.dev/pt/settings` *(e, se testar localmente, adicione também `http://localhost:3000/pt/settings` ou crie um 2º client para dev)*.
  4. Copie o número gerado em **Client ID**.
- **Onde colocar:** `.env.local` + variables do Cloudflare Worker (cole o mesmo ID nas duas).

### `DISCORD_CLIENT_ID` *(Login com Discord)*
- **Onde achar:**
  1. Acesse [discord.com/developers/applications](https://discord.com/developers/applications) → **New Application** (ou abra sua app existente).
  2. Vá em **OAuth2 → General**.
  3. Em **Redirects**, adicione:
     `https://loft-anime.iam0din6.workers.dev/api/auth/discord/callback`
  4. Copie o **Client ID**.
- **Onde colocar:** `.env.local` + variables do Cloudflare Worker.

### `SIMKL_CLIENT_ID` *(Opcional — Sync com Simkl)*
- **Onde achar:** [simkl.com/settings/developer](https://simkl.com/settings/developer) → crie um app → copie o **Client ID**.
- **Onde colocar:** `.env.local` + variables do Cloudflare Worker.

### `ANIWATCH_API_URL` / `HLS_EXTRACTOR_API_URL` *(Opcional — Servidor HLS próprio)*
- **O que é:** URL-base pública de uma API própria compatível com AniWatch v2. O app consulta os endpoints `/api/v2/hianime/...`; não use a rota `/api/v1` do Anime Loft neste campo. Se deixar em branco, os resolvedores integrados tentam encontrar fontes, mas a disponibilidade varia por título, episódio e idioma.
- **Onde colocar:** `.env.local` + variables do Cloudflare Worker.

### `NEXT_PUBLIC_MAINTENANCE_SECTIONS` *(Opcional — Avisos do Loft Guardian)*
- **O que é:** Lista separada por vírgula para colocar abas em aviso de manutenção (ex.: `manga` ou `watch,schedule`). Deixe vazio em operação normal.

---

## 3. Secrets do Cloudflare Worker e `.env.local` (NUNCA envie em commits)

### `DISCORD_CLIENT_SECRET`
- **Onde achar:** No [Discord Developer Portal](https://discord.com/developers/applications) → abra seu app → **OAuth2 → General → Client Secret** (clique em **Reset Secret** se não salvou quando criou).
- **Onde colocar:** Apenas `.env.local` e Cloudflare Worker Secrets.

### `SESSION_SECRET`
- **O que é:** Uma chave aleatória longa (mínimo 32 caracteres) para assinar o cookie de sessão do Discord.
- **Como gerar:** No terminal rode `openssl rand -hex 32` (ou crie uma senha aleatória longa com letras e números).
- **Onde colocar:** Apenas `.env.local` e Cloudflare Worker Secrets.

### `VIDNEST_CIPHER_KEY` *(Opcional)*
- **O que é:** Chave opcional apenas se você rodar uma instância privada compatível com VidNest. Pode ficar vazia.

---

## 4. Variáveis e Secrets do GitHub Actions (`build-shells.yml` e `site-monitor.yml`)

Abra no seu repositório: **Settings → Secrets and variables → Actions**.

### Aba **Variables** (Pública — Opcional, padrão já configurado)
- **`ANIMELOFT_SITE_URL`**: `https://loft-anime.iam0din6.workers.dev`
  - Usada pelo **Loft Guardian 24/7** (`.github/workflows/site-monitor.yml`) e pelo gerador de APK Android/TV (`.github/workflows/build-shells.yml`).
  - Se não preencher, ambos usam `https://loft-anime.iam0din6.workers.dev`; altere a variável se usar um domínio próprio.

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

---

## 5. Preview e deploy do Cloudflare Workers

Use Node.js 22.19 ou mais recente. Para testar localmente, copie `.dev.vars.example` para `.dev.vars` e rode:

```bash
npm ci --legacy-peer-deps
npm run cf:preview
```

Configure as variables e secrets de produção no painel do Worker antes de publicar. Faça login no Wrangler com `npx wrangler login` e publique com `npm run cf:deploy`. O build de produção precisa acessar as variables `NEXT_PUBLIC_*` usadas pelo app; não coloque secrets em variáveis `NEXT_PUBLIC_*`.
