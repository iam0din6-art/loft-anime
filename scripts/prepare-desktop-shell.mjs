#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, '.desktop-shell');
const ASSETS_DIR = path.join(OUT_DIR, 'build');

function readRootPkg() {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
}

function resolveSiteUrl(rawInput) {
  const raw = String(rawInput || '').trim() || 'https://loft-anime.vercel.app/pt';
  const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  const u = new URL(withProto);
  if (!u.pathname || u.pathname === '/') {
    u.pathname = '/pt';
  }
  return u;
}

function findImageMagick() {
  for (const bin of ['magick', 'convert']) {
    try {
      execFileSync(bin, ['-version'], { stdio: 'ignore' });
      return bin;
    } catch {
      // try next binary
    }
  }
  return null;
}

function main() {
  const rootPkg = readRootPkg();
  const version = String(rootPkg.version || '2.6.4');
  const siteUrl = resolveSiteUrl(process.env.SITE_URL);
  const targetOrigin = siteUrl.origin;
  const startUrl = siteUrl.toString();

  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(ASSETS_DIR, { recursive: true });

  const iconPngSrc = path.join(ROOT, 'public/assets/icon-512.png');
  const iconPngOut = path.join(ASSETS_DIR, 'icon.png');
  if (fs.existsSync(iconPngSrc)) {
    fs.copyFileSync(iconPngSrc, iconPngOut);
    const im = findImageMagick();
    if (im) {
      try {
        execFileSync(im, [iconPngSrc, '-define', 'icon:auto-resize=256,128,64,48,32,16', path.join(ASSETS_DIR, 'icon.ico')]);
      } catch {
        // fallback cleanly to png icon if ico conversion is unavailable on host
      }
    }
  }

  const offlineHtml = `<!DOCTYPE html>
<html lang="pt">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Anime Loft</title>
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: radial-gradient(65% 50% at 50% 0%, rgba(1, 147, 233, 0.22), transparent), #050b14;
      color: #f4f7fb;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      padding: 24px;
      text-align: center;
    }
    .card {
      max-width: 440px;
      background: rgba(11, 20, 36, 0.94);
      border: 1px solid rgba(1, 147, 233, 0.3);
      border-radius: 24px;
      padding: 36px 28px;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.6);
    }
    img { width: 84px; height: 84px; border-radius: 20px; margin-bottom: 18px; }
    h1 { margin: 0 0 8px; font-size: 24px; font-weight: 800; }
    p { margin: 0 0 24px; font-size: 14px; line-height: 1.6; color: #9db2cc; }
    button {
      min-height: 44px;
      padding: 0 24px;
      border-radius: 12px;
      border: 0;
      font-size: 14px;
      font-weight: 700;
      color: #fff;
      background: #0193e9;
      cursor: pointer;
    }
    button:hover { background: #1ea7fa; }
  </style>
</head>
<body>
  <main class="card">
    <img src="build/icon.png" alt="Anime Loft" />
    <h1>Anime Loft</h1>
    <p>Unable to connect to ${targetOrigin}. Check your internet connection and try again.</p>
    <button type="button" onclick="window.location.href='${startUrl}'">Retry Connection</button>
  </main>
</body>
</html>
`;
  fs.writeFileSync(path.join(OUT_DIR, 'offline.html'), offlineHtml);

  const preloadJs = `const { contextBridge } = require('electron');
contextBridge.exposeInMainWorld('LOFT_DESKTOP', {
  platform: process.platform,
  version: ${JSON.stringify(version)}
});
`;
  fs.writeFileSync(path.join(OUT_DIR, 'preload.js'), preloadJs);

  const mainJs = `const { app, BrowserWindow, shell, session } = require('electron');
const path = require('path');

const START_URL = ${JSON.stringify(startUrl)};
const ALLOWED_ORIGIN = ${JSON.stringify(targetOrigin)};

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

function createWindow() {
  const win = new BrowserWindow({
    width: 1366,
    height: 840,
    minWidth: 940,
    minHeight: 620,
    backgroundColor: '#050b14',
    title: 'Anime Loft',
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  win.setMenuBarVisibility(false);
  win.loadURL(START_URL);

  win.webContents.on('did-fail-load', (_event, errorCode) => {
    if (errorCode === -3) return;
    win.loadFile(path.join(__dirname, 'offline.html')).catch(() => {});
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(ALLOWED_ORIGIN)) {
      return { action: 'allow' };
    }
    if (/^https?:\\/\\//i.test(url)) {
      shell.openExternal(url).catch(() => {});
    }
    return { action: 'deny' };
  });

  win.webContents.on('before-input-event', (event, input) => {
    if (input.key === 'F11' && input.type === 'keyDown') {
      win.setFullScreen(!win.isFullScreen());
      event.preventDefault();
    }
  });
}

app.whenReady().then(() => {
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({ responseHeaders: details.responseHeaders });
  });
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
`;
  fs.writeFileSync(path.join(OUT_DIR, 'main.js'), mainJs);

  const pkgJson = {
    name: 'anime-loft-desktop',
    productName: 'Anime Loft',
    version,
    description: 'Anime Loft — Desktop app for Windows, macOS, and Linux.',
    main: 'main.js',
    author: 'Anime Loft Community',
    license: 'MIT',
    scripts: {
      start: 'electron .'
    },
    build: {
      appId: 'app.animeloft.desktop',
      productName: 'Anime Loft',
      directories: {
        output: 'dist'
      },
      files: ['main.js', 'preload.js', 'offline.html', 'build/**/*'],
      win: {
        icon: 'build/icon.png',
        target: [
          { target: 'nsis', arch: ['x64'] },
          { target: 'portable', arch: ['x64'] }
        ],
        artifactName: 'AnimeLoft-Windows-${target}-${version}.${ext}'
      },
      nsis: {
        oneClick: false,
        allowToChangeInstallationDirectory: true,
        createDesktopShortcut: true,
        createStartMenuShortcut: true
      },
      linux: {
        icon: 'build/icon.png',
        category: 'AudioVideo;Video;Player;',
        target: ['AppImage', 'deb'],
        artifactName: 'AnimeLoft-Linux-${version}.${ext}'
      },
      mac: {
        icon: 'build/icon.png',
        identity: null,
        category: 'public.app-category.entertainment',
        target: ['dmg', 'zip'],
        artifactName: 'AnimeLoft-macOS-${version}.${ext}'
      }
    }
  };
  fs.writeFileSync(path.join(OUT_DIR, 'package.json'), JSON.stringify(pkgJson, null, 2) + '\n');

  console.log(`[prepare-desktop-shell] Generated Electron desktop shell v${version} for ${startUrl}`);
}

main();
