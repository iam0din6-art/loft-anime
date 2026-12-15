#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const args = new Set(process.argv.slice(2));

function readJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relPath), 'utf8'));
}

function resolveSiteUrl(rawInput, fallbackUrl) {
  const raw = String(rawInput || '').trim() || String(fallbackUrl || '').trim() || 'https://loft-anime.vercel.app/pt';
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

function prepareConfig() {
  const capCfg = readJson('capacitor.config.json');
  const twaCfg = readJson('twa-manifest.json');
  const u = resolveSiteUrl(process.env.SITE_URL, capCfg?.server?.url);
  const resolvedAppUrl = u.toString();

  const wwwDir = path.join(ROOT, 'capacitor-www');
  const assetsDir = path.join(wwwDir, 'assets');
  fs.mkdirSync(assetsDir, { recursive: true });

  for (const file of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'og.png']) {
    const src = path.join(ROOT, 'public', 'assets', file);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(assetsDir, file));
    }
  }

  const offlineSrc = path.join(ROOT, 'public', 'offline.html');
  if (fs.existsSync(offlineSrc)) {
    const offlineHtml = fs
      .readFileSync(offlineSrc, 'utf8')
      .replaceAll('/assets/', 'assets/')
      .replace('href="/list"', `href="${u.origin}/pt/list"`);
    fs.writeFileSync(path.join(wwwDir, 'offline.html'), offlineHtml);
  }

  const indexHtml = `<!DOCTYPE html>
<html lang="pt">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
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
    .shell {
      max-width: 420px;
      background: rgba(11, 20, 36, 0.92);
      border: 1px solid rgba(1, 147, 233, 0.28);
      border-radius: 24px;
      padding: 32px 24px;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.6);
    }
    img { width: 76px; height: 76px; border-radius: 18px; margin-bottom: 16px; }
    h1 { margin: 0 0 8px; font-size: 22px; font-weight: 700; }
    p { margin: 0 0 22px; font-size: 14px; line-height: 1.55; color: #9db2cc; }
    button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 46px;
      padding: 0 22px;
      border-radius: 12px;
      border: 0;
      font-size: 14px;
      font-weight: 700;
      color: #fff;
      background: #0193e9;
      cursor: pointer;
    }
    button:focus-visible { outline: 3px solid #7dd3fc; outline-offset: 3px; }
  </style>
</head>
<body>
  <main class="shell">
    <img src="assets/icon-192.png" alt="Anime Loft" />
    <h1>Anime Loft</h1>
    <p>Mobile &amp; Smart TV · Connecting to catalog and player…</p>
    <button type="button" onclick="window.location.href='${resolvedAppUrl}'">Open Anime Loft</button>
  </main>
</body>
</html>
`;
  fs.writeFileSync(path.join(wwwDir, 'index.html'), indexHtml);

  const allowHosts = new Set([
    u.host,
    `*.${u.hostname}`,
    'loft-anime.vercel.app',
    'animeloft.vercel.app',
    '*.vercel.app',
    '*.pages.dev',
    '*.workers.dev',
    'graphql.anilist.co',
    'anilist.co',
    'discord.com',
    'api.mangadex.org',
    'kitsu.io',
    'api.jikan.moe',
    'www.youtube.com',
    'www.youtube-nocookie.com',
    ...(Array.isArray(capCfg?.server?.allowNavigation) ? capCfg.server.allowNavigation : [])
  ]);

  const updatedCap = {
    ...capCfg,
    webDir: 'capacitor-www',
    server: {
      ...(capCfg.server || {}),
      url: resolvedAppUrl,
      errorPath: 'offline.html',
      cleartext: u.protocol === 'http:',
      allowNavigation: Array.from(allowHosts)
    }
  };
  fs.writeFileSync(path.join(ROOT, 'capacitor.config.json'), JSON.stringify(updatedCap, null, 2) + '\n');

  const resolvedTwa = {
    ...twaCfg,
    host: u.host,
    webManifestUrl: `${u.origin}/manifest.json`,
    iconUrl: `${u.origin}/assets/icon-512.png`,
    maskableIconUrl: `${u.origin}/assets/icon-maskable-512.png`
  };
  fs.writeFileSync(path.join(ROOT, 'twa-manifest.resolved.json'), JSON.stringify(resolvedTwa, null, 2) + '\n');

  console.log(`[prepare-android-shell] Configured Capacitor + TWA for ${resolvedAppUrl}`);
}

function patchManifest(manifestPath) {
  let xml = fs.readFileSync(manifestPath, 'utf8');

  const extraManifestTags = [
    '<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />',
    '<uses-permission android:name="android.permission.WAKE_LOCK" />',
    '<uses-feature android:name="android.software.leanback" android:required="false" />',
    '<uses-feature android:name="android.hardware.touchscreen" android:required="false" />'
  ];

  const missingTags = extraManifestTags.filter((tag) => {
    const m = tag.match(/android:name="([^"]+)"/);
    return m ? !xml.includes(m[1]) : true;
  });

  if (missingTags.length > 0) {
    xml = xml.replace('</manifest>', `    ${missingTags.join('\n    ')}\n</manifest>`);
  }

  if (!xml.includes('android:banner=')) {
    xml = xml.replace('<application', '<application\n        android:banner="@drawable/tv_banner"');
  }
  if (!xml.includes('android:hardwareAccelerated=')) {
    xml = xml.replace('<application', '<application\n        android:hardwareAccelerated="true"');
  }

  if (!xml.includes('android.intent.category.LEANBACK_LAUNCHER')) {
    xml = xml.replace(
      '<category android:name="android.intent.category.LAUNCHER" />',
      '<category android:name="android.intent.category.LAUNCHER" />\n                <category android:name="android.intent.category.LEANBACK_LAUNCHER" />'
    );
  }

  if (xml.includes('android:configChanges="') && !xml.includes('|navigation')) {
    xml = xml.replace(/android:configChanges="([^"]+)"/, 'android:configChanges="$1|navigation"');
  }

  fs.writeFileSync(manifestPath, xml);
}

function patchBuildGradle(gradlePath, versionCode, versionName) {
  let gradle = fs.readFileSync(gradlePath, 'utf8');

  gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
  gradle = gradle.replace(/versionName\s+"[^"]+"/, `versionName "${versionName}"`);

  if (!gradle.includes('signingConfigs')) {
    gradle = gradle.replace(
      'buildTypes {',
      `signingConfigs {
        release {
            if (System.getenv("ANDROID_KEYSTORE_PATH")) {
                storeFile file(System.getenv("ANDROID_KEYSTORE_PATH"))
                storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias System.getenv("ANDROID_KEY_ALIAS")
                keyPassword System.getenv("ANDROID_KEY_PASSWORD")
            }
        }
    }
    buildTypes {`
    );

    gradle = gradle.replace(
      /buildTypes\s*\{\s*release\s*\{/,
      `buildTypes {
        release {
            if (System.getenv("ANDROID_KEYSTORE_PATH")) {
                signingConfig signingConfigs.release
            }`
    );
  }

  fs.writeFileSync(gradlePath, gradle);
}

function patchMainActivity(androidDir, versionName, versionCode) {
  const javaPath = path.join(androidDir, 'app/src/main/java/app/animeloft/client/MainActivity.java');
  if (!fs.existsSync(javaPath)) return;

  const content = `package app.animeloft.client;

import android.app.UiModeManager;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private boolean detectTvDevice() {
        try {
            UiModeManager uiModeManager = (UiModeManager) getSystemService(Context.UI_MODE_SERVICE);
            return uiModeManager != null && uiModeManager.getCurrentModeType() == Configuration.UI_MODE_TYPE_TELEVISION;
        } catch (Exception ignored) {
            return false;
        }
    }

    public class LoftAndroidBridge {
        private final boolean isTvDevice;

        LoftAndroidBridge(boolean isTvDevice) {
            this.isTvDevice = isTvDevice;
        }

        @JavascriptInterface
        public String getVersionName() {
            return ${JSON.stringify(String(versionName))};
        }

        @JavascriptInterface
        public int getVersionCode() {
            return ${Number(versionCode)};
        }

        @JavascriptInterface
        public boolean isTv() {
            return this.isTvDevice;
        }

        @JavascriptInterface
        public void openUpdateUrl(final String rawUrl) {
            if (rawUrl == null || !rawUrl.startsWith("https://")) return;
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(rawUrl));
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(intent);
                } catch (Exception ignored) {
                }
            });
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().getDecorView().setBackgroundColor(Color.parseColor("#050B14"));
        final boolean isTv = detectTvDevice();
        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            webView.setBackgroundColor(Color.parseColor("#050B14"));
            WebSettings settings = webView.getSettings();
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            String curUa = settings.getUserAgentString();
            if (curUa != null && !curUa.contains("AnimeLoftAndroid/")) {
                settings.setUserAgentString(curUa + " AnimeLoftAndroid/${String(versionName)}/${Number(versionCode)}" + (isTv ? " AndroidTV" : ""));
            }
            webView.addJavascriptInterface(new LoftAndroidBridge(isTv), "LOFT_ANDROID");
            CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);
        }
    }
}
`;
  fs.writeFileSync(javaPath, content);
}

function generateAndroidGraphics(androidDir) {
  const resDir = path.join(androidDir, 'app/src/main/res');
  const valuesDir = path.join(resDir, 'values');
  fs.mkdirSync(valuesDir, { recursive: true });
  fs.writeFileSync(
    path.join(valuesDir, 'ic_launcher_background.xml'),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#050B14</color>\n</resources>\n`
  );

  const im = findImageMagick();
  const iconSrc = path.join(ROOT, 'public/assets/icon-512.png');
  const maskableSrc = path.join(ROOT, 'public/assets/icon-maskable-512.png');
  const ogSrc = path.join(ROOT, 'public/assets/og.png');

  const tvBannerDir = path.join(resDir, 'drawable-xhdpi');
  fs.mkdirSync(tvBannerDir, { recursive: true });
  const tvBannerOut = path.join(tvBannerDir, 'tv_banner.png');

  if (!im) {
    console.warn('[prepare-android-shell] ImageMagick not found; copying fallback banner directly.');
    if (fs.existsSync(ogSrc)) fs.copyFileSync(ogSrc, tvBannerOut);
    return;
  }

  if (fs.existsSync(ogSrc)) {
    execFileSync(im, [ogSrc, '-resize', '320x180^', '-gravity', 'center', '-extent', '320x180', tvBannerOut]);
  } else if (fs.existsSync(iconSrc)) {
    execFileSync(im, [iconSrc, '-background', '#07080F', '-gravity', 'center', '-resize', '140x140', '-extent', '320x180', tvBannerOut]);
  }

  const densities = [
    ['mipmap-mdpi', 48, 108],
    ['mipmap-hdpi', 72, 162],
    ['mipmap-xhdpi', 96, 216],
    ['mipmap-xxhdpi', 144, 324],
    ['mipmap-xxxhdpi', 192, 432]
  ];

  for (const [folder, size, fgSize] of densities) {
    const dir = path.join(resDir, folder);
    fs.mkdirSync(dir, { recursive: true });
    if (fs.existsSync(iconSrc)) {
      execFileSync(im, [iconSrc, '-resize', `${size}x${size}!`, path.join(dir, 'ic_launcher.png')]);
      execFileSync(im, [iconSrc, '-resize', `${size}x${size}!`, path.join(dir, 'ic_launcher_round.png')]);
    }
    const fgInput = fs.existsSync(maskableSrc) ? maskableSrc : iconSrc;
    if (fs.existsSync(fgInput)) {
      execFileSync(im, [fgInput, '-resize', `${fgSize}x${fgSize}!`, path.join(dir, 'ic_launcher_foreground.png')]);
    }
  }
}

function patchAndroid() {
  const androidDir = path.join(ROOT, 'android');
  if (!fs.existsSync(androidDir)) {
    throw new Error('android/ directory does not exist. Run "npx cap add android" first.');
  }

  const twaCfg = readJson('twa-manifest.json');
  const versionCode = Number(twaCfg.appVersionCode) || 20900;
  const versionName = String(twaCfg.appVersionName || '2.9.0');

  patchManifest(path.join(androidDir, 'app/src/main/AndroidManifest.xml'));
  patchBuildGradle(path.join(androidDir, 'app/build.gradle'), versionCode, versionName);
  patchMainActivity(androidDir, versionName, versionCode);
  generateAndroidGraphics(androidDir);

  console.log(`[prepare-android-shell] Patched Android Mobile + Android TV Leanback shell (v${versionName} / ${versionCode})`);
}

if (args.has('--prepare-config')) {
  prepareConfig();
}
if (args.has('--patch-android')) {
  patchAndroid();
}
if (!args.has('--prepare-config') && !args.has('--patch-android')) {
  console.error('Usage: node scripts/prepare-android-shell.mjs [--prepare-config] [--patch-android]');
  process.exit(1);
}
