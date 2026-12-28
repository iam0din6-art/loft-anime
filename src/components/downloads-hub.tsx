'use client';

import { Check, Laptop, ShieldCheck, Smartphone, Tv, WifiOff } from 'lucide-react';
import { useLocale } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { usePWAInstall } from '@/hooks/use-pwa-install';

export function DownloadsHub() {
  const locale = useLocale();
  const isPt = locale.startsWith('pt');
  const isEs = locale.startsWith('es');
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const copy = isPt
    ? {
        eyebrow: 'Aplicativo Web · Instalação Rápida',
        title: 'Instalar Anime Loft',
        subtitle:
          'Use o Anime Loft em tela cheia no celular, tablet, computador ou navegador da TV — sempre atualizado automaticamente, sem instaladores externos.',
        installBtn: 'Instalar aplicativo agora',
        installedBadge: 'Aplicativo já instalado neste dispositivo',
        browserHint: isIOS
          ? 'No Safari (iPhone/iPad), toque em Compartilhar → Adicionar à Tela de Início.'
          : 'Abra o menu do navegador e selecione "Instalar aplicativo" ou "Adicionar à tela inicial".',
        openSettings: 'Abrir configurações',
        openList: 'Ver minha lista',
        cards: [
          {
            title: 'Celular & Tablet',
            desc: 'Adicione à tela inicial pelo Chrome, Edge ou Safari para abrir sem barra de endereço e com navegação fluida.',
            Icon: Smartphone
          },
          {
            title: 'Computador',
            desc: 'Instale via Chrome ou Edge como app dedicado no Windows, Linux ou macOS com atalhos de teclado.',
            Icon: Laptop
          },
          {
            title: 'Smart TV & Controle',
            desc: 'Acesse direto pelo navegador da TV com suporte a tela cheia e navegação confortável.',
            Icon: Tv
          },
          {
            title: 'Leitura e Progresso Offline',
            desc: 'Seu histórico, favoritos e configurações ficam salvos no dispositivo com atualizações instantâneas.',
            Icon: WifiOff
          }
        ],
        note: 'Os instaladores nativos e APKs serão distribuídos separadamente no repositório de releases.'
      }
    : isEs
      ? {
          eyebrow: 'Aplicación Web · Instalación Rápida',
          title: 'Instalar Anime Loft',
          subtitle:
            'Usa Anime Loft en pantalla completa en tu móvil, tablet, PC o navegador de TV — siempre actualizado automáticamente.',
          installBtn: 'Instalar aplicación ahora',
          installedBadge: 'Aplicación ya instalada en este dispositivo',
          browserHint: isIOS
            ? 'En Safari (iPhone/iPad), pulsa Compartir → Añadir a pantalla de inicio.'
            : 'Abre el menú del navegador y elige "Instalar aplicación" o "Añadir a pantalla de inicio".',
          openSettings: 'Abrir ajustes',
          openList: 'Ver mi lista',
          cards: [
            {
              title: 'Móvil y Tablet',
              desc: 'Añádelo a la pantalla de inicio desde Chrome, Edge o Safari para una experiencia a pantalla completa.',
              Icon: Smartphone
            },
            {
              title: 'Escritorio',
              desc: 'Instálalo con Chrome o Edge como ventana dedicada en Windows, Linux o macOS.',
              Icon: Laptop
            },
            {
              title: 'Smart TV',
              desc: 'Accede desde el navegador de tu TV con soporte de pantalla completa.',
              Icon: Tv
            },
            {
              title: 'Progreso Local',
              desc: 'Tu historial, favoritos y ajustes se guardan localmente y se actualizan al instante.',
              Icon: WifiOff
            }
          ],
          note: 'Los instaladores nativos y APKs se gestionan por separado en el repositorio de releases.'
        }
      : {
          eyebrow: 'Web App · Instant Install',
          title: 'Install Anime Loft',
          subtitle:
            'Run Anime Loft full-screen on your phone, tablet, desktop, or TV browser — always up to date with no external installers.',
          installBtn: 'Install app now',
          installedBadge: 'App already installed on this device',
          browserHint: isIOS
            ? 'In Safari on iPhone/iPad, tap Share → Add to Home Screen.'
            : 'Open your browser menu and select "Install app" or "Add to Home Screen".',
          openSettings: 'Open settings',
          openList: 'View my list',
          cards: [
            {
              title: 'Mobile & Tablet',
              desc: 'Add to your home screen via Chrome, Edge, or Safari for a clean full-screen app experience.',
              Icon: Smartphone
            },
            {
              title: 'Desktop',
              desc: 'Install through Chrome or Edge as a standalone window on Windows, Linux, or macOS.',
              Icon: Laptop
            },
            {
              title: 'Smart TV',
              desc: 'Launch directly in your TV browser with full-screen playback and smooth controls.',
              Icon: Tv
            },
            {
              title: 'Offline Progress',
              desc: 'Your history, favorites, and preferences stay saved locally and update automatically.',
              Icon: WifiOff
            }
          ],
          note: 'Native installers and APKs are managed separately in the releases repository.'
        };

  return (
    <div className="wrap py-10 md:py-14">
      <div className="max-w-2xl space-y-4">
        <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-accent-hi">
          <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{copy.eyebrow}</span>
        </div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-text sm:text-4xl md:text-5xl">
          {copy.title}
        </h1>
        <p className="text-base leading-relaxed text-muted md:text-lg">{copy.subtitle}</p>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          {isInstalled ? (
            <span className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-4 text-sm font-semibold text-emerald-400">
              <Check className="h-4 w-4" aria-hidden="true" />
              {copy.installedBadge}
            </span>
          ) : isInstallable ? (
            <button
              type="button"
              onClick={install}
              className="loft-btn loft-btn-primary"
            >
              <Smartphone className="h-4 w-4" aria-hidden="true" />
              <span>{copy.installBtn}</span>
            </button>
          ) : (
            <p className="rounded-xl border border-text/[0.08] bg-surface/75 px-4 py-3 text-sm text-text/90">
              {copy.browserHint}
            </p>
          )}
          <Link href="/settings" className="loft-btn loft-btn-secondary">
            {copy.openSettings}
          </Link>
          <Link href="/list" className="loft-btn loft-btn-secondary">
            {copy.openList}
          </Link>
        </div>
      </div>

      <section className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {copy.cards.map(({ title, desc, Icon }) => (
          <div
            key={title}
            className="flex flex-col gap-3 rounded-2xl border border-text/[0.08] bg-surface/65 p-5"
          >
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-raised text-accent-hi">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="text-base font-semibold text-text">{title}</h2>
            <p className="text-xs leading-relaxed text-muted">{desc}</p>
          </div>
        ))}
      </section>

      <p className="mt-8 border-t border-text/[0.08] pt-5 text-xs text-muted">{copy.note}</p>
    </div>
  );
}
