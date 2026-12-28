'use client';

import dynamic from 'next/dynamic';

const CommandPalette = dynamic(
  () => import('./command-palette').then((m) => m.CommandPalette),
  { ssr: false }
);
const JukeboxPlayer = dynamic(
  () => import('./jukebox-player').then((m) => m.JukeboxPlayer),
  { ssr: false }
);
const DiscordPresenceTracker = dynamic(
  () => import('./discord-presence-tracker').then((m) => m.DiscordPresenceTracker),
  { ssr: false }
);
const InstallPrompt = dynamic(
  () => import('./install-prompt').then((m) => m.InstallPrompt),
  { ssr: false }
);
const AppUpdater = dynamic(
  () => import('./app-updater').then((m) => m.AppUpdater),
  { ssr: false }
);
const Mascot = dynamic(
  () => import('./mascot').then((m) => m.Mascot),
  { ssr: false }
);
const LoftGuardianModal = dynamic(
  () => import('./loft-guardian').then((m) => m.LoftGuardianModal),
  { ssr: false }
);
const DeviceOnboarding = dynamic(
  () => import('./device-onboarding').then((m) => m.DeviceOnboarding),
  { ssr: false }
);

export function GlobalOverlays() {
  return (
    <>
      <CommandPalette />
      <JukeboxPlayer />
      <DiscordPresenceTracker />
      <InstallPrompt />
      <AppUpdater />
      <Mascot />
      <LoftGuardianModal />
      <DeviceOnboarding />
    </>
  );
}
