// Progress photos 1/4 (#495): pure helpers. The photos themselves live in IndexedDB (src/lib/photos.ts),
// never in the saved app state, backup or sync.

import type { AppState } from '../types';
import { DAY_MS, startOfDay } from './calendar';

export type PhotoPose = 'front' | 'side' | 'back';

/** Stillinger i den rækkefølge, de vises */
export const PHOTO_POSES: PhotoPose[] = ['front', 'side', 'back'];

export const PHOTO_POSE_NAMES: Record<PhotoPose, string> = { front: 'Forfra', side: 'Fra siden', back: 'Bagfra' };

export function isPhotoPose(p: unknown): p is PhotoPose {
  return p === 'front' || p === 'side' || p === 'back';
}

/** Det, de rene hjælpere har brug for fra et foto (billedet selv er ikke nødvendigt) */
export interface PhotoMeta {
  id: string;
  /** Tidspunkt i ms */
  date: number;
  pose: PhotoPose;
}

export interface PhotoDay<P extends PhotoMeta = PhotoMeta> {
  /** Dagens start (lokal tid) */
  day: number;
  /** Fotos den dag: forfra, fra siden, bagfra – ved samme stilling ældste først */
  photos: P[];
}

/** Fotos grupperet pr. dag, nyeste dag først (#495) */
export function photoDays<P extends PhotoMeta>(photos: P[]): PhotoDay<P>[] {
  const byDay = new Map<number, P[]>();
  for (const p of photos) {
    const day = startOfDay(p.date);
    const list = byDay.get(day);
    if (list) list.push(p);
    else byDay.set(day, [p]);
  }
  return [...byDay.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([day, list]) => ({
      day,
      photos: [...list].sort((a, b) => PHOTO_POSES.indexOf(a.pose) - PHOTO_POSES.indexOf(b.pose) || a.date - b.date),
    }));
}

/**
 * Standardpar til "Sammenlign" (#495): ældste og nyeste dag med stillingen.
 * Har stillingen fotos fra færre end to dage, er der intet par.
 */
export function defaultComparePair<P extends PhotoMeta>(photos: P[], pose: PhotoPose): { before: P; after: P } | null {
  const days = photoDays(photos.filter((p) => p.pose === pose));
  if (days.length < 2) return null;
  const newest = days[0].photos;
  return { before: days[days.length - 1].photos[0], after: newest[newest.length - 1] };
}

/** Højst så mange dage fra fotoet må en vejning være for at blive vist (#495) */
export const PHOTO_WEIGHT_DAYS = 7;

/** Kropsvægten fra den nærmeste måling med vægt inden for ±7 dage fra fotoet – ellers ingen (#495) */
export function bodyWeightOnPhotoDay(state: Pick<AppState, 'bodyLog'>, date: number): number | undefined {
  let best: { gap: number; weight: number } | undefined;
  for (const m of state.bodyLog ?? []) {
    if (typeof m?.weight !== 'number' || !(m.weight > 0)) continue;
    const gap = Math.abs(m.date - date);
    if (gap > PHOTO_WEIGHT_DAYS * DAY_MS) continue;
    if (!best || gap < best.gap) best = { gap, weight: m.weight };
  }
  return best?.weight;
}

/** Længste side på et gemt foto (#495) */
export const PHOTO_MAX_SIDE = 1600;

/** Størrelsen et billede skal skaleres ned til: længste side højst 1600 px, samme forhold, aldrig forstørret (#495) */
export function photoSize(width: number, height: number, max = PHOTO_MAX_SIDE): { width: number; height: number } {
  if (!(width > 0) || !(height > 0)) return { width: 0, height: 0 };
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Tiden mellem to fotos i ord (#497): "5 dage", "1 uge", "12 uger" – ens for samme dag = "samme dag" */
export function photoGapText(from: number, to: number): string {
  const days = Math.round(Math.abs(startOfDay(to) - startOfDay(from)) / DAY_MS);
  if (days === 0) return 'samme dag';
  if (days < 14) return days === 1 ? '1 dag' : `${days} dage`;
  const weeks = Math.round(days / 7);
  return `${weeks} uger`;
}

/**
 * Forskellen mellem to fotos (#497), fx "−3,2 kg på 12 uger".
 * Kendes vægten ikke på begge dage, vises kun tiden: "12 uger senere".
 * `format` laver kg om til den viste enhed med tegn, fx "−3,2 kg".
 */
export function photoCompareText(
  before: { date: number; kg?: number },
  after: { date: number; kg?: number },
  format: (deltaKg: number) => string,
): string {
  const gap = photoGapText(before.date, after.date);
  if (before.kg === undefined || after.kg === undefined) return gap === 'samme dag' ? gap : `${gap} imellem`;
  return `${format(after.kg - before.kg)} på ${gap}`;
}

/** Stillingen i et filnavn (#498) */
const POSE_SLUG: Record<PhotoPose, string> = { front: 'forfra', side: 'fra-siden', back: 'bagfra' };

/**
 * Filnavne til "Eksportér fotos" (#498) i samme rækkefølge som fotoene, fx `loeft-2026-11-27-forfra.jpg`.
 * Flere fotos med samme dag og stilling får `-2`, `-3` … (ældste uden tal), så intet overskrives.
 */
export function photoFileNames(photos: PhotoMeta[], ext = 'jpg'): string[] {
  const pad = (n: number) => String(n).padStart(2, '0');
  const base = photos.map((p) => {
    const d = new Date(p.date);
    return `loeft-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${POSE_SLUG[p.pose]}`;
  });
  const order = photos.map((_, i) => i).sort((a, b) => photos[a].date - photos[b].date || a - b);
  const seen = new Map<string, number>();
  const names: string[] = [];
  for (const i of order) {
    const n = (seen.get(base[i]) ?? 0) + 1;
    seen.set(base[i], n);
    names[i] = `${base[i]}${n > 1 ? `-${n}` : ''}.${ext}`;
  }
  return names;
}
