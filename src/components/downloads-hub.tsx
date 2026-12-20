'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  HardDrive,
  Laptop,
  Monitor,
  ShieldCheck,
  Smartphone,
  Terminal,
  Tv
} from 'lucide-react';
import { useLocale } from 'next-intl';
import { getReleasesConfig } from '@/lib/releases';
import { QrCodeBox } from './qr-code-box';

type DetectedPlatform = 'android' | 'windows' | 'linux' | 'mac' | 'tv';
type GuideTab = 'android' | 'tv' | 'windows' | 'linux' | 'mac';

function detectPlatform(): DetectedPlatform {
  if (typeof navigator === 'undefined') return 'android';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('aftb') || ua.includes('aftt') || ua.includes('android tv') || ua.includes('googletv') || ua.includes('smarttv')) {
    return 'tv';
  }
  if (ua.includes('android')) return 'android';
  if (ua.includes('win')) return 'windows';
  if (ua.includes('mac os') || ua.includes('macintosh')) return 'mac';
  if (ua.includes('linux')) return 'linux';
  return 'android';
}

export function DownloadsHub() {
  const locale = useLocale();
  const isPt = locale.startsWith('pt');
  const isEs = locale.startsWith('es');
  const releases = useMemo(() => getReleasesConfig(), []);

  const [detected, setDetected] = useState<DetectedPlatform>('android');
  const [activeTab, setActiveTab] = useState<GuideTab>('android');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    const plat = detectPlatform();
    setDetected(plat);
    setActiveTab(plat);
  }, []);

  const copy = useMemo(() => {
    if (isPt) {
      return {
        eyebrow: 'Releases Oficiais · Verificação SHA-256',
        title: 'Baixar Anime Loft',
        subtitle:
          'Instale o aplicativo nativo no celular, Android TV / Google TV, Windows, Linux ou macOS — sempre direto das compilações oficiais.',
        recommended: 'Recomendado para este dispositivo',
        downloadNow: 'Baixar agora',
        allReleases: 'Ver todas as versões',
        qrTitle: 'Baixar APK na TV ou celular',
        qrHint: 'Aponte a câmera do celular para iniciar o download direto do APK universal.',
        checksums: 'Conferir integridade (SHA-256)',
        checksumsBtn: 'Baixar SHA256SUMS.txt',
        copied: 'Copiado',
        copyCmd: 'Copiar comando',
        guideTitle: 'Guia rápido de instalação',
        tabs: {
          android: 'Android',
          tv: 'Android TV',
          windows: 'Windows',
          linux: 'Linux',
          mac: 'macOS'
        },
        guides: {
          android: [
            'Baixe o arquivo AnimeLoft-Universal-Mobile-TV.apk.',
            'Ao tocar no arquivo, permita "Instalar apps desconhecidos" caso seja solicitado.',
            'Conclua a instalação e abra o Anime Loft direto pela tela inicial.'
          ],
          tv: [
            'Envie o AnimeLoft-Universal-Mobile-TV.apk para a TV (ex.: via Send Files to TV) ou escaneie o QR Code.',
            'Libere a instalação pelo gerenciador de arquivos da sua TV Box, Google TV ou Fire TV.',
            'O app já aparece no launcher da TV com suporte completo a controle remoto (D-Pad).'
          ],
          windows: [
            'Baixe o Setup (recomendado) ou a versão Portátil (roda sem instalar).',
            'Se o Windows Defender SmartScreen exibir aviso por ser app independente, clique em Mais informações → Executar assim mesmo.',
            'Pronto: o Anime Loft abre em janela dedicada com suporte a tela cheia.'
          ],
          linux: [
            'No AppImage, dê permissão de execução com o comando abaixo e abra o arquivo.',
            'No Ubuntu ou Debian, instale diretamente pelo pacote .deb com apt install.'
          ],
          mac: [
            'Abra o AnimeLoft-macOS.dmg e arraste o ícone do Anime Loft para a pasta Applications.',
            'Na primeira abertura, caso o Gatekeeper bloqueie, clique com o botão direito → Abrir.'
          ]
        },
        platforms: [
          {
            id: 'android' as DetectedPlatform,
            name: 'Android (Celular, Tablet & TV)',
            detail: 'APK Universal · Compatível com Android TV, Google TV e Fire TV',
            file: 'AnimeLoft-Universal-Mobile-TV.apk',
            href: releases.downloads.apk
          },
          {
            id: 'windows' as DetectedPlatform,
            name: 'Windows 10 / 11',
            detail: 'Instalador completo (.exe · 64-bit)',
            file: 'AnimeLoft-Windows-Setup.exe',
            href: releases.downloads.winSetup
          },
          {
            id: 'windows' as DetectedPlatform,
            name: 'Windows Portátil',
            detail: 'Executa direto sem precisar instalar (.exe)',
            file: 'AnimeLoft-Windows-Portable.exe',
            href: releases.downloads.winPortable
          },
          {
            id: 'linux' as DetectedPlatform,
            name: 'Linux (AppImage)',
            detail: 'Universal x64 · Roda na maioria das distribuições',
            file: 'AnimeLoft-Linux.AppImage',
            href: releases.downloads.linuxAppImage
          },
          {
            id: 'linux' as DetectedPlatform,
            name: 'Linux (Ubuntu / Debian)',
            detail: 'Pacote nativo (.deb)',
            file: 'AnimeLoft-Linux.deb',
            href: releases.downloads.linuxDeb
          },
          {
            id: 'mac' as DetectedPlatform,
            name: 'macOS',
            detail: 'Apple Silicon & Intel (.dmg)',
            file: 'AnimeLoft-macOS.dmg',
            href: releases.downloads.macDmg
          }
        ]
      };
    }
    if (isEs) {
      return {
        eyebrow: 'Lanzamientos Oficiales · SHA-256',
        title: 'Descargar Anime Loft',
        subtitle:
          'Instala la app en tu móvil, Android TV / Google TV, Windows, Linux o macOS directamente desde las compilaciones oficiales.',
        recommended: 'Recomendado para este dispositivo',
        downloadNow: 'Descargar ahora',
        allReleases: 'Ver todas las versiones',
        qrTitle: 'Descargar APK en móvil o TV',
        qrHint: 'Escanea el código con tu teléfono para descargar el APK universal.',
        checksums: 'Verificar integridad (SHA-256)',
        checksumsBtn: 'Descargar SHA256SUMS.txt',
        copied: 'Copiado',
        copyCmd: 'Copiar comando',
        guideTitle: 'Guía rápida de instalación',
        tabs: {
          android: 'Android',
          tv: 'Android TV',
          windows: 'Windows',
          linux: 'Linux',
          mac: 'macOS'
        },
        guides: {
          android: [
            'Descarga AnimeLoft-Universal-Mobile-TV.apk.',
            'Permite "Instalar apps desconocidas" si el sistema lo solicita.',
            'Completa la instalación y abre Anime Loft.'
          ],
          tv: [
            'Envía el APK a tu TV (p. ej. Send Files to TV) o usa el navegador.',
            'Autoriza la instalación desde tu gestor de archivos.',
            'Compatible con control remoto (D-Pad) en Android TV, Google TV y Fire TV.'
          ],
          windows: [
            'Descarga el instalador Setup o la versión portátil.',
            'Si SmartScreen muestra un aviso, pulsa Más información → Ejecutar de todas formas.'
          ],
          linux: [
            'Para AppImage, da permiso de ejecución y ejecútalo.',
            'Para Ubuntu / Debian, instala con sudo apt install ./AnimeLoft-Linux.deb.'
          ],
          mac: [
            'Abre AnimeLoft-macOS.dmg y arrastra Anime Loft a Aplicaciones.',
            'En el primer inicio, usa clic derecho → Abrir si Gatekeeper lo pide.'
          ]
        },
        platforms: [
          {
            id: 'android' as DetectedPlatform,
            name: 'Android (Móvil, Tablet y TV)',
            detail: 'APK Universal · Compatible con Android TV, Google TV y Fire TV',
            file: 'AnimeLoft-Universal-Mobile-TV.apk',
            href: releases.downloads.apk
          },
          {
            id: 'windows' as DetectedPlatform,
            name: 'Windows 10 / 11',
            detail: 'Instalador completo (.exe · 64-bit)',
            file: 'AnimeLoft-Windows-Setup.exe',
            href: releases.downloads.winSetup
          },
          {
            id: 'windows' as DetectedPlatform,
            name: 'Windows Portátil',
            detail: 'Sin instalación (.exe)',
            file: 'AnimeLoft-Windows-Portable.exe',
            href: releases.downloads.winPortable
          },
          {
            id: 'linux' as DetectedPlatform,
            name: 'Linux (AppImage)',
            detail: 'Universal x64',
            file: 'AnimeLoft-Linux.AppImage',
            href: releases.downloads.linuxAppImage
          },
          {
            id: 'linux' as DetectedPlatform,
            name: 'Linux (Ubuntu / Debian)',
            detail: 'Paquete nativo (.deb)',
            file: 'AnimeLoft-Linux.deb',
            href: releases.downloads.linuxDeb
          },
          {
            id: 'mac' as DetectedPlatform,
            name: 'macOS',
            detail: 'Apple Silicon e Intel (.dmg)',
            file: 'AnimeLoft-macOS.dmg',
            href: releases.downloads.macDmg
          }
        ]
      };
    }
    return {
      eyebrow: 'Official Releases · SHA-256 Verified',
      title: 'Download Anime Loft',
      subtitle:
        'Install the official app on Android phones, tablets, Android TV / Google TV, Windows, Linux, or macOS.',
      recommended: 'Recommended for this device',
      downloadNow: 'Download now',
      allReleases: 'Browse all releases',
      qrTitle: 'Get the APK on mobile or TV',
      qrHint: 'Scan with your phone camera to download the universal APK directly.',
      checksums: 'Verify integrity (SHA-256)',
      checksumsBtn: 'Download SHA256SUMS.txt',
      copied: 'Copied',
      copyCmd: 'Copy command',
      guideTitle: 'Quick installation guide',
      tabs: {
        android: 'Android',
        tv: 'Android TV',
        windows: 'Windows',
        linux: 'Linux',
        mac: 'macOS'
      },
      guides: {
        android: [
          'Download AnimeLoft-Universal-Mobile-TV.apk.',
          'Allow "Install unknown apps" when prompted by Android.',
          'Finish installing and launch Anime Loft.'
        ],
        tv: [
          'Transfer AnimeLoft-Universal-Mobile-TV.apk to your TV (e.g. Send Files to TV).',
          'Enable installation from your file manager app.',
          'Supports full remote (D-Pad) navigation on Android TV, Google TV, and Fire TV.'
        ],
        windows: [
          'Choose Setup (recommended) or Portable (no installation required).',
          'If SmartScreen appears for an independent app, click More info → Run anyway.'
        ],
        linux: [
          'For AppImage, make the file executable and run it.',
          'For Ubuntu or Debian, install the .deb package with apt.'
        ],
        mac: [
          'Open AnimeLoft-macOS.dmg and drag Anime Loft into Applications.',
          'On first launch, right-click → Open if Gatekeeper asks for confirmation.'
        ]
      },
      platforms: [
        {
          id: 'android' as DetectedPlatform,
          name: 'Android (Mobile, Tablet & TV)',
          detail: 'Universal APK · Android TV, Google TV & Fire TV ready',
          file: 'AnimeLoft-Universal-Mobile-TV.apk',
          href: releases.downloads.apk
        },
        {
          id: 'windows' as DetectedPlatform,
          name: 'Windows 10 / 11',
          detail: 'Standard installer (.exe · 64-bit)',
          file: 'AnimeLoft-Windows-Setup.exe',
          href: releases.downloads.winSetup
        },
        {
          id: 'windows' as DetectedPlatform,
          name: 'Windows Portable',
          detail: 'Run anywhere without installing (.exe)',
          file: 'AnimeLoft-Windows-Portable.exe',
          href: releases.downloads.winPortable
        },
        {
          id: 'linux' as DetectedPlatform,
          name: 'Linux (AppImage)',
          detail: 'Universal x64 build',
          file: 'AnimeLoft-Linux.AppImage',
          href: releases.downloads.linuxAppImage
        },
        {
          id: 'linux' as DetectedPlatform,
          name: 'Linux (Ubuntu / Debian)',
          detail: 'Native package (.deb)',
          file: 'AnimeLoft-Linux.deb',
          href: releases.downloads.linuxDeb
        },
        {
          id: 'mac' as DetectedPlatform,
          name: 'macOS',
          detail: 'Apple Silicon & Intel (.dmg)',
          file: 'AnimeLoft-macOS.dmg',
          href: releases.downloads.macDmg
        }
      ]
    };
  }, [isPt, isEs, releases]);

  const featured = useMemo(() => {
    if (detected === 'windows') return copy.platforms[1];
    if (detected === 'linux') return copy.platforms[3];
    if (detected === 'mac') return copy.platforms[5];
    return copy.platforms[0];
  }, [copy.platforms, detected]);

  const verifyUnixCmd = 'sha256sum -c SHA256SUMS.txt --ignore-missing';
  const verifyWinCmd = 'Get-FileHash .\\AnimeLoft-Windows-Setup.exe -Algorithm SHA256';
  const linuxRunCmd = 'chmod +x AnimeLoft-Linux.AppImage && ./AnimeLoft-Linux.AppImage';

  function handleCopy(key: string, text: string) {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1800);
    });
  }

  function renderPlatformIcon(id: DetectedPlatform, isPortable = false) {
    if (id === 'android' || id === 'tv') return <Smartphone className="h-5 w-5" aria-hidden="true" />;
    if (id === 'windows') return isPortable ? <HardDrive className="h-5 w-5" aria-hidden="true" /> : <Monitor className="h-5 w-5" aria-hidden="true" />;
    if (id === 'linux') return <Terminal className="h-5 w-5" aria-hidden="true" />;
    return <Laptop className="h-5 w-5" aria-hidden="true" />;
  }

  return (
    <div className="wrap py-10 md:py-14">
      <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr] lg:items-center">
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent-hi">
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{copy.eyebrow}</span>
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-text sm:text-4xl md:text-5xl">
            {copy.title}
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-muted md:text-lg">{copy.subtitle}</p>

          <div className="pt-2">
            <div className="inline-flex flex-col gap-3 rounded-2xl border border-accent-hi/35 bg-card p-5 shadow-[0_20px_60px_rgba(0,0,0,0.35)] sm:flex-row sm:items-center sm:gap-5">
              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-accent-hi">
                  {copy.recommended}
                </p>
                <p className="text-base font-semibold text-text">{featured.name}</p>
                <p className="font-mono text-xs text-muted">{featured.file}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href={featured.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-hi"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>{copy.downloadNow}</span>
                </a>
                <a
                  href={releases.releasesUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line/25 bg-raised px-4 py-2.5 text-sm font-medium text-text transition-colors hover:border-accent-hi/50 hover:text-accent-hi"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  <span>{copy.allReleases}</span>
                </a>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center gap-4 rounded-2xl border border-line/20 bg-surface/90 p-6 text-center">
          <QrCodeBox value={releases.downloads.apk} size={156} label="Android & TV APK" />
          <div className="space-y-1">
            <p className="flex items-center justify-center gap-1.5 text-sm font-semibold text-text">
              <Tv className="h-4 w-4 text-accent-hi" aria-hidden="true" />
              <span>{copy.qrTitle}</span>
            </p>
            <p className="max-w-xs text-xs leading-relaxed text-muted">{copy.qrHint}</p>
          </div>
        </div>
      </div>

      <section className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {copy.platforms.map((item) => {
          const isRec = item.file === featured.file;
          return (
            <a
              key={item.file}
              href={item.href}
              target="_blank"
              rel="noopener noreferrer"
              className={`group flex flex-col justify-between gap-4 rounded-2xl border p-5 transition-all hover:-translate-y-0.5 ${
                isRec
                  ? 'border-accent-hi/45 bg-card shadow-lg'
                  : 'border-line/20 bg-surface/80 hover:border-accent-hi/40 hover:bg-card'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-raised text-accent-hi transition-colors group-hover:bg-accent group-hover:text-white">
                  {renderPlatformIcon(item.id, item.file.includes('Portable'))}
                </div>
                <Download className="h-4 w-4 shrink-0 text-muted transition-colors group-hover:text-accent-hi" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-text">{item.name}</h2>
                <p className="text-xs leading-relaxed text-muted">{item.detail}</p>
              </div>
              <p className="truncate border-t border-line/15 pt-3 font-mono text-[11px] text-muted/90">
                {item.file}
              </p>
            </a>
          );
        })}
      </section>

      <section className="mt-12 grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        <div className="rounded-2xl border border-line/20 bg-surface/80 p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-text">{copy.guideTitle}</h2>
          <div className="mt-4 flex flex-wrap gap-2 border-b border-line/15 pb-3">
            {(['android', 'tv', 'windows', 'linux', 'mac'] as GuideTab[]).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === tab
                    ? 'bg-accent text-white'
                    : 'bg-raised text-muted hover:text-text'
                }`}
              >
                {copy.tabs[tab]}
              </button>
            ))}
          </div>

          <ol className="mt-5 space-y-3 text-sm text-text/90">
            {copy.guides[activeTab].map((step, i) => (
              <li key={i} className="flex items-start gap-3">
                <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md bg-raised font-mono text-xs font-bold text-accent-hi">
                  {i + 1}
                </span>
                <span className="leading-relaxed text-muted">{step}</span>
              </li>
            ))}
          </ol>

          {activeTab === 'linux' && (
            <div className="mt-5 flex items-center justify-between gap-2 rounded-xl border border-line/20 bg-card px-3.5 py-2.5">
              <code className="overflow-x-auto font-mono text-xs text-text">{linuxRunCmd}</code>
              <button
                type="button"
                onClick={() => handleCopy('linux', linuxRunCmd)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-raised px-2.5 py-1.5 text-xs font-medium text-text hover:text-accent-hi"
              >
                {copiedKey === 'linux' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedKey === 'linux' ? copy.copied : copy.copyCmd}</span>
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-line/20 bg-surface/80 p-5 sm:p-6">
          <div className="space-y-3">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-text">
              <ShieldCheck className="h-5 w-5 text-emerald-400" aria-hidden="true" />
              <span>{copy.checksums}</span>
            </h2>
            <div className="space-y-2.5">
              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Linux / macOS</p>
                <div className="flex items-center justify-between gap-2 rounded-xl border border-line/20 bg-card px-3 py-2">
                  <code className="overflow-x-auto font-mono text-[11px] text-text">{verifyUnixCmd}</code>
                  <button
                    type="button"
                    onClick={() => handleCopy('unix', verifyUnixCmd)}
                    aria-label={copy.copyCmd}
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-raised text-muted hover:text-text"
                  >
                    {copiedKey === 'unix' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Windows (PowerShell)</p>
                <div className="flex items-center justify-between gap-2 rounded-xl border border-line/20 bg-card px-3 py-2">
                  <code className="overflow-x-auto font-mono text-[11px] text-text">{verifyWinCmd}</code>
                  <button
                    type="button"
                    onClick={() => handleCopy('win', verifyWinCmd)}
                    aria-label={copy.copyCmd}
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-raised text-muted hover:text-text"
                  >
                    {copiedKey === 'win' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <a
            href={`${releases.downloadBase}/SHA256SUMS.txt`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-line/25 bg-card px-4 py-2 text-sm font-semibold text-text transition-colors hover:border-emerald-400/50 hover:text-emerald-400"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>{copy.checksumsBtn}</span>
          </a>
        </div>
      </section>
    </div>
  );
}
