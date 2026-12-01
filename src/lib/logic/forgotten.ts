// Forgotten exercises (#450): former staples that have not been trained for 4+ weeks.

import type { AppState } from '../types';
import { isWorkSet } from './core';

const WEEK = 7 * 86_400_000;
/** Mindst så mange afsluttede træninger med øvelsen, før den regnes som en fast øvelse */
export const FORGOTTEN_MIN_TIMES = 3;
/** Så mange uger uden øvelsen, før den regnes som glemt */
export const FORGOTTEN_WEEKS = 4;

export interface ForgottenExercise {
  exerciseId: string;
  /** Hvornår øvelsen sidst blev lavet (afslutningstidspunkt for træningen) */
  lastAt: number;
  /** Hele uger siden sidste gang */
  weeksAgo: number;
  /** Antal afsluttede træninger med øvelsen */
  times: number;
}

/**
 * Øvelser lavet i mindst 3 afsluttede træninger (kun opvarmning tæller ikke), som ikke er lavet i 4 uger eller mere.
 * Længst siden først. Droppede øvelser og ukendte øvelser er udeladt.
 */
export function forgottenExercises(
  state: Pick<AppState, 'history' | 'exercises' | 'droppedExercises'>,
  now: number,
): ForgottenExercise[] {
  const known = new Set(state.exercises.map((e) => e.id));
  const dropped = new Set(state.droppedExercises ?? []);
  const seen = new Map<string, { lastAt: number; times: number }>();
  for (const w of state.history) {
    if (!w.finishedAt) continue;
    const ids = new Set(w.exercises.filter((we) => we.sets.some(isWorkSet)).map((we) => we.exerciseId));
    for (const id of ids) {
      const cur = seen.get(id) ?? { lastAt: 0, times: 0 };
      seen.set(id, { lastAt: Math.max(cur.lastAt, w.finishedAt), times: cur.times + 1 });
    }
  }
  const out: ForgottenExercise[] = [];
  for (const [exerciseId, { lastAt, times }] of seen) {
    if (!known.has(exerciseId) || dropped.has(exerciseId) || times < FORGOTTEN_MIN_TIMES) continue;
    const weeksAgo = Math.floor((now - lastAt) / WEEK);
    if (weeksAgo >= FORGOTTEN_WEEKS) out.push({ exerciseId, lastAt, weeksAgo, times });
  }
  return out.sort((a, b) => a.lastAt - b.lastAt || a.exerciseId.localeCompare(b.exerciseId));
}

/** "Skjul" på startskærmens påmindelse skjuler øvelsen i så mange dage (#452) */
export const FORGOTTEN_SNOOZE_DAYS = 14;

/**
 * Den mest relevante glemte øvelse til startskærmen: den, der er lavet flest gange (ved lighed: længst siden).
 * Øvelser skjult med "Skjul" (#452) springes over, indtil de 2 uger er gået.
 */
export function forgottenNudge(
  state: Pick<AppState, 'history' | 'exercises' | 'droppedExercises'> & Partial<Pick<AppState, 'forgottenSnoozed'>>,
  now: number,
): ForgottenExercise | null {
  const snoozed = state.forgottenSnoozed ?? {};
  const list = forgottenExercises(state, now).filter((x) => !(now < (snoozed[x.exerciseId] ?? 0)));
  return list.reduce<ForgottenExercise | null>((best, x) => (!best || x.times > best.times ? x : best), null);
}

/** Renser listen af droppede øvelser fra gemte data: kun kendte id'er, ingen dubletter. Mangler (før #450) = tom. */
export function cleanDroppedExercises(value: unknown, ids: Set<string>): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id): id is string => typeof id === 'string' && ids.has(id)))];
}

/** Renser skjulte påmindelser fra gemte data (#452): kun kendte øvelser med et gyldigt tidspunkt. Mangler = tom. */
export function cleanForgottenSnoozed(value: unknown, ids: Set<string>): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, number> = {};
  for (const [id, until] of Object.entries(value)) {
    if (ids.has(id) && typeof until === 'number' && Number.isFinite(until) && until > 0) out[id] = until;
  }
  return out;
}
