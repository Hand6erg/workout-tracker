// Back-off sets (#465): fill the remaining sets from the top set at −x %.

import type { AppState, WeightUnit, WorkoutExercise } from '../types';
import { exerciseKind, num } from './core';
import { fromDisplay } from './format';
import { isBodyweight } from './milestones';
import { nearestLoadableKg, usesPlates } from './plates';
import { weightStep } from './weightStep';

export const DEFAULT_BACK_OFF_PCT = 10;
export const BACK_OFF_PCTS = [5, 10, 15, 20, 25, 30];

/** Et gyldigt back-off-procent (5–30 i spring af 5), ellers null */
export function validBackOffPct(pct: unknown): number | null {
  return typeof pct === 'number' && BACK_OFF_PCTS.includes(pct) ? pct : null;
}

/** Øvelsens back-off-procent: egen indstilling, ellers 10 % */
export function backOffPct(state: Pick<AppState, 'exercises'>, exerciseId: string): number {
  return validBackOffPct(state.exercises.find((e) => e.id === exerciseId)?.backOffPct) ?? DEFAULT_BACK_OFF_PCT;
}

type BackOffState = Pick<AppState, 'exercises' | 'barWeight' | 'plates'> & Partial<Pick<AppState, 'barWeightLb' | 'platesLb' | 'unit'>>;

/** Afrund NED til en vægt man kan lægge på: skiver for stangøvelser, ellers øvelsens vægtspring (kg) */
export function floorLoadableKg(targetKg: number, state: BackOffState, exerciseId: string, unit: WeightUnit = 'kg'): number {
  if (!(targetKg > 0)) return 0;
  const eps = 1e-6;
  if (unit === 'kg' && !usesPlates(state, exerciseId)) {
    const step = weightStep(state, exerciseId);
    const n = Math.floor(Math.round((targetKg / step) * 1e6) / 1e6);
    return Math.max(0, Math.round(n * step * 100) / 100);
  }
  // Skiver: nærmeste vægt, og gå et lille stykke ned, til den ikke er over målet
  let t = targetKg;
  let w = nearestLoadableKg(t, state, unit);
  for (let i = 0; i < 400 && w > targetKg + eps; i++) {
    t -= unit === 'lb' ? fromDisplay(0.5, 'lb') : 0.25;
    w = nearestLoadableKg(t, state, unit);
    if (t <= 0) break;
  }
  return w > targetKg + eps ? targetKg : w;
}

export interface BackOffFill {
  /** Indekset for topsættet */
  topIdx: number;
  /** Back-off-vægten i kg */
  weight: number;
  /** Reps fra topsættet */
  reps: string;
  pct: number;
  /** Id'er på de sæt, der bliver udfyldt */
  setIds: string[];
}

/**
 * Back-off fra topsættet (#465): første afkrydsede arbejdssæt med vægt og reps er topsættet;
 * de resterende sæt efter det, som ikke er krydset af og ikke har en vægt, får topvægten × (1 − pct)
 * afrundet ned til en vægt man kan lægge på, og topsættets reps. null = intet topsæt eller ingen tomme sæt.
 */
export function backOffFill(state: BackOffState & Pick<AppState, 'active'>, weId: string): BackOffFill | null {
  const we: WorkoutExercise | undefined = state.active?.exercises.find((e) => e.id === weId);
  if (!we || exerciseKind(state, we.exerciseId) !== 'reps' || isBodyweight(state, we.exerciseId)) return null;
  const topIdx = we.sets.findIndex((s) => s.done && !s.warmup && num(s.weight) > 0 && num(s.reps) > 0);
  if (topIdx < 0) return null;
  const top = we.sets[topIdx];
  const setIds = we.sets.slice(topIdx + 1).filter((s) => !s.done && !s.warmup && !s.weight.trim()).map((s) => s.id);
  if (!setIds.length) return null;
  const pct = backOffPct(state, we.exerciseId);
  const unit = state.unit ?? 'kg';
  const exact = Math.round(num(top.weight) * (100 - pct) * 100) / 10000;
  const weight = floorLoadableKg(exact, state, we.exerciseId, unit);
  if (!(weight > 0)) return null;
  return { topIdx, weight, reps: top.reps.trim(), pct, setIds };
}

/** Vægten som den gemmes i et sæt (kg med komma; i lb-tilstand som kg-tal ligesom vægtknapperne) */
export function backOffWeightText(kg: number, unit: WeightUnit = 'kg'): string {
  return unit === 'lb' ? String(kg) : String(kg).replace('.', ',');
}
