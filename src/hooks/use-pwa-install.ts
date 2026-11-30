'use client';

import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let cachedDeferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

export function usePWAInstall() {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(cachedDeferredPrompt);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(standalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    function sync() {
      setPromptEvent(cachedDeferredPrompt);
    }
    listeners.add(sync);

    function onBeforeInstall(e: Event) {
      e.preventDefault();
      cachedDeferredPrompt = e as BeforeInstallPromptEvent;
      listeners.forEach((fn) => fn());
    }

    function onAppInstalled() {
      cachedDeferredPrompt = null;
      setIsInstalled(true);
      listeners.forEach((fn) => fn());
    }

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      listeners.delete(sync);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  async function install() {
    if (!cachedDeferredPrompt) return false;
    await cachedDeferredPrompt.prompt();
    const { outcome } = await cachedDeferredPrompt.userChoice;
    if (outcome === 'accepted') {
      cachedDeferredPrompt = null;
      setIsInstalled(true);
      listeners.forEach((fn) => fn());
      return true;
    }
    return false;
  }

  return {
    isInstallable: Boolean(promptEvent),
    isInstalled,
    isIOS,
    install
  };
}
