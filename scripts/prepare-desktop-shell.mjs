#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, '.desktop-shell');
const ASSETS_DIR = path.join(OUT_DIR, 'build');
const ICONS_DIR = path.join(ASSETS_DIR, 'icons');

function readRootPkg() {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
}

function resolveSiteUrl(rawInput) {
  const raw = String(rawInput || '').trim() || 'https://loft-anime.iam0din6.workers.dev/pt';
  const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  const u = new URL(withProto);
  if (!u.pathname || u.pathname === '/') {
    u.pathname = '/pt';
  }
  return u;
}

function findImageMagick() {
  const candidates = process.platform === 'win32' ? ['magick'] : ['magick', 'convert'];
  for (const bin of candidates) {
    try {
      execFileSync(bin, ['-version'], { stdio: 'ignore' });
      return bin;
    } catch {
      // try next binary
    }
  }
  return null;
}

// Pure-Node CRC32 & PNG helpers so Windows .ico and Linux multi-size PNG icons
// build cleanly with zero external binary dependencies.
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodeRgbaPng(filePath) {
  const buf = fs.readFileSync(filePath);
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (!buf.subarray(0, 8).equals(sig)) {
    throw new Error(`Invalid PNG signature: ${filePath}`);
  }

  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idatChunks = [];

  let offset = 8;
  while (offset + 8 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const data = buf.subarray(offset + 8, offset + 8 + length);
    offset += 12 + length;

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }

  if (bitDepth !== 8 || colorType !== 6 || !width || !height) {
    throw new Error(`Expected 8-bit RGBA PNG (${filePath}), got ${width}x${height} depth=${bitDepth} type=${colorType}`);
  }

  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const bpp = 4;
  const stride = width * bpp;
  const pixels = Buffer.alloc(height * stride);

  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (stride + 1);
    const filterType = raw[rowStart];
    const outRow = y * stride;
    const prevRow = (y - 1) * stride;

    for (let x = 0; x < stride; x += 1) {
      const val = raw[rowStart + 1 + x];
      const a = x >= bpp ? pixels[outRow + x - bpp] : 0;
      const b = y > 0 ? pixels[prevRow + x] : 0;
      const c = y > 0 && x >= bpp ? pixels[prevRow + x - bpp] : 0;

      let recon = val;
      if (filterType === 1) recon = (val + a) & 0xff;
      else if (filterType === 2) recon = (val + b) & 0xff;
      else if (filterType === 3) recon = (val + ((a + b) >> 1)) & 0xff;
      else if (filterType === 4) recon = (val + paethPredictor(a, b, c)) & 0xff;

      pixels[outRow + x] = recon;
    }
  }

  return { width, height, pixels };
}

function encodeRgbaPng(width, height, pixels) {
  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y += 1) {
    const outRow = y * (stride + 1);
    raw[outRow] = 0; // filter None
    pixels.copy(raw, outRow + 1, y * stride, (y + 1) * stride);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

function resizeRgbaNearestBilinear(src, targetSize) {
  const { width, height, pixels } = src;
  const out = Buffer.alloc(targetSize * targetSize * 4);
  const scaleX = width / targetSize;
  const scaleY = height / targetSize;

  for (let y = 0; y < targetSize; y += 1) {
    const fy = (y + 0.5) * scaleY - 0.5;
    const y0 = Math.max(0, Math.min(height - 1, Math.floor(fy)));
    const y1 = Math.max(0, Math.min(height - 1, y0 + 1));
    const dy = Math.max(0, Math.min(1, fy - y0));

    for (let x = 0; x < targetSize; x += 1) {
      const fx = (x + 0.5) * scaleX - 0.5;
      const x0 = Math.max(0, Math.min(width - 1, Math.floor(fx)));
      const x1 = Math.max(0, Math.min(width - 1, x0 + 1));
      const dx = Math.max(0, Math.min(1, fx - x0));

      const i00 = (y0 * width + x0) * 4;
      const i10 = (y0 * width + x1) * 4;
      const i01 = (y1 * width + x0) * 4;
      const i11 = (y1 * width + x1) * 4;
      const oi = (y * targetSize + x) * 4;

      for (let c = 0; c < 4; c += 1) {
        const top = pixels[i00 + c] * (1 - dx) + pixels[i10 + c] * dx;
        const bot = pixels[i01 + c] * (1 - dx) + pixels[i11 + c] * dx;
        out[oi + c] = Math.round(top * (1 - dy) + bot * dy);
      }
    }
  }

  return out;
}

function buildDibBmpEntry(width, height, rgbaPixels) {
  // Windows ICO BMP resource: BITMAPINFOHEADER (40 bytes) + bottom-up BGRA pixels + 1-bpp AND mask
  const header = Buffer.alloc(40);
  const xorSize = width * height * 4;
  const andRowBytes = Math.ceil(width / 32) * 4;
  const andSize = andRowBytes * height;

  header.writeUInt32LE(40, 0); // biSize
  header.writeInt32LE(width, 4); // biWidth
  header.writeInt32LE(height * 2, 8); // biHeight (XOR + AND)
  header.writeUInt16LE(1, 12); // biPlanes
  header.writeUInt16LE(32, 14); // biBitCount
  header.writeUInt32LE(0, 16); // biCompression = BI_RGB
  header.writeUInt32LE(xorSize + andSize, 20); // biSizeImage
  header.writeInt32LE(0, 24);
  header.writeInt32LE(0, 28);
  header.writeUInt32LE(0, 32);
  header.writeUInt32LE(0, 36);

  const xorBuf = Buffer.alloc(xorSize);
  const andBuf = Buffer.alloc(andSize, 0);

  for (let y = 0; y < height; y += 1) {
    const srcY = height - 1 - y; // ICO DIB rows are bottom-up
    const srcRow = srcY * width * 4;
    const dstRow = y * width * 4;
    const andRow = y * andRowBytes;

    for (let x = 0; x < width; x += 1) {
      const si = srcRow + x * 4;
      const di = dstRow + x * 4;
      const r = rgbaPixels[si];
      const g = rgbaPixels[si + 1];
      const b = rgbaPixels[si + 2];
      const a = rgbaPixels[si + 3];
      xorBuf[di] = b;
      xorBuf[di + 1] = g;
      xorBuf[di + 2] = r;
      xorBuf[di + 3] = a;

      if (a === 0) {
        andBuf[andRow + (x >> 3)] |= 0x80 >> (x & 7);
      }
    }
  }

  return Buffer.concat([header, xorBuf, andBuf]);
}

function buildWindowsIco(entries) {
  // entries: Array<{ size: number, data: Buffer }>
  const count = entries.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type = 1 (ICO)
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  let offset = 6 + count * 16;

  for (const { size, data } of entries) {
    const dir = Buffer.alloc(16);
    dir[0] = size >= 256 ? 0 : size;
    dir[1] = size >= 256 ? 0 : size;
    dir[2] = 0; // color palette
    dir[3] = 0; // reserved
    dir.writeUInt16LE(1, 4); // planes
    dir.writeUInt16LE(32, 6); // bit count
    dir.writeUInt32LE(data.length, 8);
    dir.writeUInt32LE(offset, 12);
    dirEntries.push(dir);
    offset += data.length;
  }

  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.data)]);
}

function prepareDesktopIcons(icon512Src, icon192Src) {
  fs.mkdirSync(ICONS_DIR, { recursive: true });
  const iconPngOut = path.join(ASSETS_DIR, 'icon.png');
  const icoOut = path.join(ASSETS_DIR, 'icon.ico');

  if (!fs.existsSync(icon512Src)) return;

  fs.copyFileSync(icon512Src, iconPngOut);
  fs.copyFileSync(icon512Src, path.join(ICONS_DIR, '512x512.png'));

  if (fs.existsSync(icon192Src)) {
    fs.copyFileSync(icon192Src, path.join(ICONS_DIR, '192x192.png'));
  }

  // Always generate deterministic multi-size Linux PNGs (16..256) and standard Windows ICO
  // (32-bit BI_RGB DIB for 16..128 + PNG for 256 so NSIS makensis & Linux AppImage/deb never choke).
  try {
    const decoded = decodeRgbaPng(icon512Src);
    const pngSizes = [16, 32, 48, 64, 128, 256];
    const resizedMap = new Map();

    for (const size of pngSizes) {
      const rgba = resizeRgbaNearestBilinear(decoded, size);
      resizedMap.set(size, rgba);
      fs.writeFileSync(path.join(ICONS_DIR, `${size}x${size}.png`), encodeRgbaPng(size, size, rgba));
    }

    const icoEntries = [
      { size: 16, data: buildDibBmpEntry(16, 16, resizedMap.get(16)) },
      { size: 32, data: buildDibBmpEntry(32, 32, resizedMap.get(32)) },
      { size: 48, data: buildDibBmpEntry(48, 48, resizedMap.get(48)) },
      { size: 64, data: buildDibBmpEntry(64, 64, resizedMap.get(64)) },
      { size: 128, data: buildDibBmpEntry(128, 128, resizedMap.get(128)) },
      { size: 256, data: encodeRgbaPng(256, 256, resizedMap.get(256)) }
    ];
    fs.writeFileSync(icoOut, buildWindowsIco(icoEntries));
    return;
  } catch (err) {
    console.warn('[prepare-desktop-shell] Pure-Node icon generation failed, trying ImageMagick:', err?.message || err);
  }

  const im = findImageMagick();
  if (im) {
    try {
      for (const size of [16, 32, 48, 64, 128, 256]) {
        execFileSync(im, [icon512Src, '-resize', `${size}x${size}!`, path.join(ICONS_DIR, `${size}x${size}.png`)]);
      }
      execFileSync(im, [icon512Src, '-define', 'icon:auto-resize=256,128,64,48,32,16', icoOut]);
    } catch {
      // ignore fallback error
    }
  }
}

function main() {
  const rootPkg = readRootPkg();
  const version = String(rootPkg.version || '2.7.0');
  const siteUrl = resolveSiteUrl(process.env.SITE_URL);
  const targetOrigin = siteUrl.origin;
  const startUrl = siteUrl.toString();

  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(ASSETS_DIR, { recursive: true });

  prepareDesktopIcons(
    path.join(ROOT, 'public/assets/icon-512.png'),
    path.join(ROOT, 'public/assets/icon-192.png')
  );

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

  const preloadJs = `const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('LOFT_DESKTOP', {
  platform: process.platform,
  arch: process.arch,
  version: ${JSON.stringify(version)},
  downloadUpdate: (url) => ipcRenderer.invoke('loft-download-update', url),
  openExternal: (url) => ipcRenderer.invoke('loft-open-external', url),
  onDownloadProgress: (cb) => {
    if (typeof cb !== 'function') return () => {};
    const listener = (_event, payload) => cb(payload);
    ipcRenderer.on('loft-update-progress', listener);
    return () => ipcRenderer.removeListener('loft-update-progress', listener);
  }
});
`;
  fs.writeFileSync(path.join(OUT_DIR, 'preload.js'), preloadJs);

  const mainJs = `const { app, BrowserWindow, shell, session, ipcMain } = require('electron');
const path = require('path');

const START_URL = ${JSON.stringify(startUrl)};
const ALLOWED_ORIGIN = ${JSON.stringify(targetOrigin)};
const APP_VERSION = ${JSON.stringify(version)};

function isAllowedUpdateUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || '').trim());
    if (u.protocol !== 'https:') return null;
    const host = u.hostname.toLowerCase();
    const startHost = new URL(START_URL).hostname.toLowerCase();
    const ok =
      host === 'github.com' ||
      host.endsWith('.githubusercontent.com') ||
      host === startHost;
    return ok ? u.toString() : null;
  } catch {
    return null;
  }
}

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

  const baseUa = win.webContents.getUserAgent();
  if (!baseUa.includes('AnimeLoftDesktop/')) {
    win.webContents.setUserAgent(baseUa + ' AnimeLoftDesktop/' + APP_VERSION);
  }

  win.setMenuBarVisibility(false);
  win.loadURL(START_URL);

  win.webContents.on('did-fail-load', (_event, errorCode, _errorDescription, _validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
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

  return win;
}

ipcMain.handle('loft-open-external', async (_event, rawUrl) => {
  try {
    const u = new URL(String(rawUrl || '').trim());
    if (u.protocol !== 'https:') return { ok: false };
    await shell.openExternal(u.toString());
    return { ok: true };
  } catch {
    return { ok: false };
  }
});

ipcMain.handle('loft-download-update', async (event, rawUrl) => {
  const safeUrl = isAllowedUpdateUrl(rawUrl);
  if (!safeUrl) {
    return { ok: false, error: 'Blocked update URL' };
  }
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) return { ok: false, error: 'Window unavailable' };

  return new Promise((resolve) => {
    const ses = win.webContents.session;
    let settled = false;

    const onWillDownload = (_evt, item) => {
      if (settled) return;
      const itemUrl = item.getURL();
      if (itemUrl !== safeUrl && !itemUrl.includes('github') && !itemUrl.includes('AnimeLoft')) {
        return;
      }
      ses.removeListener('will-download', onWillDownload);

      const cleanName = path.basename(item.getFilename() || 'AnimeLoft-Update').replace(/[^a-zA-Z0-9._-]/g, '_');
      const savePath = path.join(app.getPath('downloads'), cleanName);
      item.setSavePath(savePath);

      item.on('updated', (_e, state) => {
        if (win.isDestroyed()) return;
        const total = item.getTotalBytes();
        const received = item.getReceivedBytes();
        const pct = total > 0 ? Math.round((received / total) * 100) : 0;
        if (state === 'progressing') {
          win.webContents.send('loft-update-progress', { state: 'progressing', received, total, pct, filePath: savePath });
        }
      });

      item.once('done', (_e, state) => {
        settled = true;
        if (state === 'completed') {
          if (!win.isDestroyed()) {
            win.webContents.send('loft-update-progress', { state: 'completed', received: item.getTotalBytes(), total: item.getTotalBytes(), pct: 100, filePath: savePath });
          }
          shell.openPath(savePath).catch(() => {});
          resolve({ ok: true, filePath: savePath });
        } else {
          if (!win.isDestroyed()) {
            win.webContents.send('loft-update-progress', { state: 'failed', pct: 0, error: state });
          }
          resolve({ ok: false, error: state });
        }
      });
    };

    ses.on('will-download', onWillDownload);
    setTimeout(() => {
      if (!settled) {
        ses.removeListener('will-download', onWillDownload);
        resolve({ ok: false, error: 'Download initialization timed out' });
      }
    }, 15000);

    win.webContents.downloadURL(safeUrl);
  });
});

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

  const hasIco = fs.existsSync(path.join(ASSETS_DIR, 'icon.ico'));

  const pkgJson = {
    name: 'anime-loft-desktop',
    productName: 'Anime Loft',
    version,
    description: 'Anime Loft — Desktop app for Windows, macOS, and Linux.',
    main: 'main.js',
    homepage: 'https://loft-anime.iam0din6.workers.dev',
    author: 'Anime Loft Community <community@animeloft.app>',
    license: 'MIT',
    scripts: {
      start: 'electron .'
    },
    build: {
      appId: 'app.animeloft.desktop',
      productName: 'Anime Loft',
      forceCodeSigning: false,
      directories: {
        output: 'dist',
        buildResources: 'build'
      },
      files: ['main.js', 'preload.js', 'offline.html', 'build/**/*'],
      win: {
        icon: hasIco ? 'build/icon.ico' : 'build/icon.png',
        requestedExecutionLevel: 'asInvoker',
        signAndEditExecutable: false,
        verifyUpdateCodeSignature: false,
        target: [
          { target: 'nsis', arch: ['x64'] },
          { target: 'portable', arch: ['x64'] }
        ]
      },
      nsis: {
        oneClick: false,
        allowToChangeInstallationDirectory: true,
        createDesktopShortcut: true,
        createStartMenuShortcut: true,
        shortcutName: 'Anime Loft',
        unicode: true,
        ...(hasIco ? { installerIcon: 'build/icon.ico', uninstallerIcon: 'build/icon.ico' } : {}),
        artifactName: 'AnimeLoft-Windows-Setup-${version}.${ext}'
      },
      portable: {
        artifactName: 'AnimeLoft-Windows-Portable-${version}.${ext}'
      },
      linux: {
        icon: 'build/icons',
        executableName: 'animeloft',
        category: 'AudioVideo',
        maintainer: 'Anime Loft Community <community@animeloft.app>',
        vendor: 'Anime Loft',
        synopsis: 'Anime Loft Desktop App',
        desktop: {
          entry: {
            Name: 'Anime Loft',
            Comment: 'Every season, every story. A quiet loft for anime, manga, and manhwa.',
            StartupWMClass: 'Anime Loft',
            Terminal: 'false',
            Type: 'Application',
            Categories: 'AudioVideo;Video;'
          }
        },
        target: [
          { target: 'AppImage', arch: ['x64'] },
          { target: 'deb', arch: ['x64'] }
        ],
        artifactName: 'AnimeLoft-Linux-${version}-${arch}.${ext}'
      },
      deb: {
        packageName: 'animeloft'
      },
      mac: {
        icon: 'build/icon.png',
        identity: null,
        category: 'public.app-category.entertainment',
        target: ['dmg', 'zip'],
        artifactName: 'AnimeLoft-macOS-${version}-${arch}.${ext}'
      }
    }
  };
  fs.writeFileSync(path.join(OUT_DIR, 'package.json'), JSON.stringify(pkgJson, null, 2) + '\n');

  console.log(`[prepare-desktop-shell] Generated Electron desktop shell v${version} (ico=${hasIco}) for ${startUrl}`);
}

main();
