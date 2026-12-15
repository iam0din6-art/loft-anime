# Anime Loft — Downloads Oficiais / Official Downloads

> **Repositório exclusivo de distribuição de instaladores e APKs oficiais do Anime Loft.**
> O código-fonte da aplicação permanece em repositório privado; todas as compilações aqui são geradas e assinadas automaticamente via CI.

---

## Download Direto (Última Versão / Latest Release)

| Plataforma | Arquivo | Link Direto |
|---|---|---|
| **Android (Celular, Tablet & Android TV / Google TV / Fire TV)** | `AnimeLoft-Universal-Mobile-TV.apk` | [Baixar APK Universal](https://github.com/iam0din6-art/loft-anime-releases/releases/latest/download/AnimeLoft-Universal-Mobile-TV.apk) |
| **Windows (Instalador)** | `AnimeLoft-Windows-Setup.exe` | [Baixar Setup (.exe)](https://github.com/iam0din6-art/loft-anime-releases/releases/latest/download/AnimeLoft-Windows-Setup.exe) |
| **Windows (Portátil / sem instalação)** | `AnimeLoft-Windows-Portable.exe` | [Baixar Portátil (.exe)](https://github.com/iam0din6-art/loft-anime-releases/releases/latest/download/AnimeLoft-Windows-Portable.exe) |
| **Linux (AppImage universal)** | `AnimeLoft-Linux.AppImage` | [Baixar AppImage](https://github.com/iam0din6-art/loft-anime-releases/releases/latest/download/AnimeLoft-Linux.AppImage) |
| **Linux (Ubuntu / Debian)** | `AnimeLoft-Linux.deb` | [Baixar .deb](https://github.com/iam0din6-art/loft-anime-releases/releases/latest/download/AnimeLoft-Linux.deb) |
| **macOS (Apple Silicon & Intel)** | `AnimeLoft-macOS.dmg` | [Baixar .dmg](https://github.com/iam0din6-art/loft-anime-releases/releases/latest/download/AnimeLoft-macOS.dmg) |
| **Verificação de Integridade** | `SHA256SUMS.txt` | [Baixar Checksums](https://github.com/iam0din6-art/loft-anime-releases/releases/latest/download/SHA256SUMS.txt) |

> Todas as versões anteriores e notas de lançamento também ficam em **[Releases](https://github.com/iam0din6-art/loft-anime-releases/releases)**.

---

## Como Instalar / How to Install

### Android (Celular & Android TV / Google TV)
1. Baixe o arquivo **`AnimeLoft-Universal-Mobile-TV.apk`**.
2. Caso seja a primeira instalação fora da loja, permita **Instalar apps desconhecidos** nas configurações do aparelho.
3. No **Android TV / Google TV / Fire TV**, você pode enviar o `.apk` via *Send Files to TV* ou instalar pelo navegador/gerenciador de arquivos; o app já aparece no launcher da TV com suporte completo a controle remoto (D-Pad).

### Windows (10 / 11)
1. Baixe **`AnimeLoft-Windows-Setup.exe`** (recomendado) ou **`AnimeLoft-Windows-Portable.exe`**.
2. Se aparecer o aviso do *Windows Defender SmartScreen* ("O Windows protegeu o computador"), clique em **Mais informações → Executar assim mesmo**.

### Linux
- **AppImage:**
  ```bash
  chmod +x AnimeLoft-Linux.AppImage
  ./AnimeLoft-Linux.AppImage
  ```
- **Debian / Ubuntu (.deb):**
  ```bash
  sudo apt install ./AnimeLoft-Linux.deb
  ```

### macOS
1. Abra o arquivo **`AnimeLoft-macOS.dmg`** e arraste **Anime Loft** para a pasta **Applications**.
2. Na primeira abertura, se o Gatekeeper bloquear por ser app independente, clique com o botão direito → **Abrir** (ou libere em *Ajustes do Sistema → Privacidade e Segurança*).

---

## Verificar Integridade (SHA-256)

Baixe o arquivo `SHA256SUMS.txt` da mesma release e confira o hash antes de instalar:

- **Linux / macOS:**
  ```bash
  sha256sum -c SHA256SUMS.txt --ignore-missing
  ```
- **Windows (PowerShell):**
  ```powershell
  Get-FileHash .\AnimeLoft-Windows-Setup.exe -Algorithm SHA256
  ```

---

## Comunidade e Aviso Legal

- **Discord:** [discord.gg/3qeKkseWSs](https://discord.gg/3qeKkseWSs)
- **Problemas no instalador ou app?** Abra um relato em **[Issues](https://github.com/iam0din6-art/loft-anime-releases/issues)**.
- **Aviso:** O Anime Loft é um projeto privado sem fins lucrativos; nenhuma mídia é hospedada nos instaladores ou nos servidores do projeto.
