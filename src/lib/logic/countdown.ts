// Timed-set countdown 1/3 (#553): a target time for timed sets (fx planke 60 s) and the countdown
// state while the stopwatch runs – seconds left, seconds held over target and the 3-2-1 cues.

import type { AppState, SetEntry, WorkoutExercise } from '../types';
import { isDropSet } from './core';
import { formatClock, previousSetsFor, stopwatchSeconds } from './format';
import { workIdxOf } from './rest';

/** Længste måltid i sekunder (1 time) */
export const MAX_TARGET_SECONDS = 3600;

/** Et gyldigt måltid: hele sekunder 1–3600. Alt andet (også gamle data uden mål) giver `null`. */
export function cleanTargetSeconds(v: unknown): number | null {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= MAX_TARGET_SECONDS ? n : null;
}

/** Måltiden som felt til at sprede ind i en øvelse – tomt objekt uden (gyldigt) mål */
export function targetSecondsOf(e: { targetSeconds?: unknown }): { targetSeconds?: number } {
  const t = cleanTargetSeconds(e.targetSeconds);
  return t === null ? {} : { targetSeconds: t };
}

/**
 * Måltiden for et tidssæt i træningen: skabelonens mål på øvelsen, ellers samme sæt sidste gang.
 * Opvarmning og drop-sæt har intet mål. `null` = intet mål (fx en ny øvelse).
 */
export function setTargetSeconds(state: Pick<AppState, 'history' | 'active'>, we: WorkoutExercise, setId: string): number | null {
  const idx = we.sets.findIndex((s) => s.id === setId);
  if (idx < 0) return null;
  const set = we.sets[idx];
  if (set.warmup || isDropSet(set)) return null;
  const fromTemplate = cleanTargetSeconds(we.targetSeconds);
  if (fromTemplate !== null) return fromTemplate;
  const prev = previousSetsFor(state.history, state.active, we.exerciseId, we.variation)[workIdxOf(we, idx)];
  return cleanTargetSeconds(prev?.seconds);
}

export interface Countdown {
  /** Sekunder stopuret har talt */
  held: number;
  /** Sekunder tilbage til målet (0 når målet er nået) */
  left: number;
  /** Sekunder holdt ud over målet ("+8") – 0 før målet */
  over: number;
  /** Nedtællingssignal, der skal lyde nu: 3, 2, 1 eller 0 (målet nået). `null` = intet. */
  cue: 3 | 2 | 1 | 0 | null;
}

/** Nedtællingen for et kørende stopur med et mål. `null` når uret ikke kører, eller der intet mål er. */
export function countdown(set: SetEntry, target: number | null, now: number): Countdown | null {
  if (!set.timerStartedAt || target === null || cleanTargetSeconds(target) === null) return null;
  const held = stopwatchSeconds(set, now);
  const diff = target - held;
  return {
    held,
    left: Math.max(0, diff),
    over: Math.max(0, -diff),
    cue: diff === 3 || diff === 2 || diff === 1 || diff === 0 ? diff : null,
  };
}

/**
 * Nedtællingssignaler (#554), der er passeret mellem to aflæsninger af stopuret (`prevHeld` → `held` sekunder).
 * Tager højde for, at en aflæsning kan springe et sekund over. Signaler mere end 2 s gamle springes over
 * (fx når appen genåbnes midt i en planke).
 */
export function countdownCuesBetween(target: number | null, prevHeld: number, held: number): (3 | 2 | 1 | 0)[] {
  if (target === null || cleanTargetSeconds(target) === null || held <= prevHeld) return [];
  const cues: (3 | 2 | 1 | 0)[] = [];
  for (const c of [3, 2, 1, 0] as const) {
    const at = target - c;
    if (at > prevHeld && at <= held && held - at <= 2) cues.push(c);
  }
  return cues;
}

/** Nedtællingen som tekst (#554): "0:42" før målet, "+0:08" efter */
export function countdownText(c: Countdown): string {
  return c.over > 0 ? `+${formatClock(c.over)}` : formatClock(c.left);
}
