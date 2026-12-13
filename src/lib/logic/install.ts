// Install guide (#510): where the app runs and when to suggest installing it on the home screen.

import type { AppState, InstallPrompt } from '../types';
import { DAY_MS, startOfDay } from './calendar';

/** Where Løft runs: already installed, a browser tab on iPhone/iPad or Android, or something else (desktop …) */
export type InstallPlatform = 'installed' | 'ios' | 'android' | 'other';

/** "Ikke nu" the first time: the card may come back once after this many days */
export const INSTALL_ASK_AGAIN_DAYS = 30;
/** After this many "Ikke nu" the card never shows again */
export const INSTALL_MAX_ASKS = 2;

export const DEFAULT_INSTALL_PROMPT: InstallPrompt = { dismissedAt: null, asks: 0, openDays: [] };

/** Finds the platform from the browser's user agent and whether the page runs standalone (installed). */
export function installPlatform(userAgent: string, standalone: boolean): InstallPlatform {
  if (standalone) return 'installed';
  const ua = userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Android/i.test(ua) && /Chrome|SamsungBrowser|EdgA/i.test(ua) && !/Firefox/i.test(ua)) return 'android';
  return 'other';
}

/** Cleans saved install state; old data (before #510) has none. */
export function cleanInstallPrompt(v: unknown): InstallPrompt {
  if (!v || typeof v !== 'object') return { ...DEFAULT_INSTALL_PROMPT, openDays: [] };
  const p = v as Partial<InstallPrompt>;
  const dismissedAt = typeof p.dismissedAt === 'number' && Number.isFinite(p.dismissedAt) && p.dismissedAt > 0 ? p.dismissedAt : null;
  const asks = typeof p.asks === 'number' && Number.isInteger(p.asks) && p.asks > 0 ? Math.min(p.asks, INSTALL_MAX_ASKS) : 0;
  const openDays = Array.isArray(p.openDays)
    ? [...new Set(p.openDays.filter((d): d is number => typeof d === 'number' && Number.isFinite(d)))].slice(-2)
    : [];
  return { dismissedAt, asks, openDays };
}

/** Remembers that the app was opened today (keeps at most the last 2 different days). */
export function noteAppOpened(prompt: InstallPrompt | undefined, now: number): InstallPrompt {
  const p = cleanInstallPrompt(prompt);
  const day = startOfDay(now);
  if (p.openDays.includes(day)) return prompt ?? p;
  return { ...p, openDays: [...p.openDays, day].slice(-2) };
}

/** "Ikke nu" on the install card */
export function dismissInstall(prompt: InstallPrompt | undefined, now: number): InstallPrompt {
  const p = cleanInstallPrompt(prompt);
  return { ...p, dismissedAt: now, asks: Math.min(p.asks + 1, INSTALL_MAX_ASKS) };
}

/**
 * Should the start screen suggest installing Løft? Only in a browser tab on a phone (iPhone or Android),
 * when the user has finished a workout or opened the app on 2 different days, and not after "Ikke nu"
 * (once it may come back after 30 days; after the second "Ikke nu" never again).
 */
export function showInstallCard(
  state: Pick<AppState, 'history'> & Partial<Pick<AppState, 'installPrompt'>>,
  platform: InstallPlatform,
  now: number,
): boolean {
  if (platform !== 'ios' && platform !== 'android') return false;
  const p = cleanInstallPrompt(state.installPrompt);
  if (p.asks >= INSTALL_MAX_ASKS) return false;
  if (p.asks > 0 && p.dismissedAt !== null && now - p.dismissedAt < INSTALL_ASK_AGAIN_DAYS * DAY_MS) return false;
  const used = state.history.some((w) => !!w.finishedAt) || p.openDays.length >= 2;
  return used;
}

/** What "Installér" should do (#512): the browser's own prompt, the iPhone 2-step guide, or nothing (already installed) */
export type InstallHelp = 'prompt' | 'guide' | 'installed';

export function installHelp(platform: InstallPlatform): InstallHelp {
  if (platform === 'installed') return 'installed';
  return platform === 'ios' ? 'guide' : 'prompt';
}
