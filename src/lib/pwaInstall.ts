// The browser's install prompt and whether Løft runs installed (#511).
// Listens from startup, because Chrome fires `beforeinstallprompt` only once, early.

import { useEffect, useState } from 'react';
import { installPlatform } from './logic';
import type { InstallPlatform } from './logic';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: BeforeInstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    deferred = null;
    notify();
  });
}

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || !!window.matchMedia?.('(display-mode: standalone)').matches;
}

/** Where Løft runs right now ('installed' after `appinstalled`, too) */
export function currentInstallPlatform(): InstallPlatform {
  if (installed) return 'installed';
  return installPlatform(typeof navigator === 'undefined' ? '' : navigator.userAgent, isStandalone());
}

/** Opens the browser's own install prompt. false = the browser gave none (show the menu hint instead). */
export async function openInstallPrompt(): Promise<boolean> {
  const e = deferred;
  if (!e) return false;
  deferred = null;
  notify();
  try {
    await e.prompt();
  } catch {
    return false;
  }
  return true;
}

/** The platform, kept up to date when the browser offers or finishes an install */
export function useInstallPlatform(): InstallPlatform {
  const [platform, setPlatform] = useState(currentInstallPlatform);
  useEffect(() => {
    const l = () => setPlatform(currentInstallPlatform());
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return platform;
}
