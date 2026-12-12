// 1RM calculator 1/2 (#547): estimated 1RM and a rep table from any weight × reps – not tied to a
// logged set. Uses the same Epley estimate as logged sets and rounds every row to a weight that
// can actually be loaded with the user's bar and plates (like the percentage table).

import type { AppState, OneRmCalcInput, WeightUnit, Workout } from '../types';
import { estimate1RM, isMainSet, isTimedSet, num } from './core';
import { nearestLoadableKg } from './plates';

/** Rækkerne i tabellen (antal reps) */
export const CALC_REPS = [1, 3, 5, 8, 10, 12];
/** Flest reps formlen bruges til – over det bliver estimatet for usikkert */
export const CALC_MAX_REPS = 20;
/** Tungeste vægt (kg), der regnes på */
export const CALC_MAX_KG = 1000;

export interface OneRmCalcRow {
  reps: number;
  /** Præcis estimeret vægt (kg) */
  exact: number;
  /** Afrundet til en vægt, der kan lægges på (kg) */
  weight: number;
}

export interface OneRmCalcResult {
  /** Estimeret 1RM (kg) */
  oneRm: number;
  rows: OneRmCalcRow[];
}

type CalcState = Pick<AppState, 'barWeight' | 'plates'> & Partial<Pick<AppState, 'barWeightLb' | 'platesLb' | 'gyms' | 'activeGymId'>>;

/** Er vægt × reps noget, formlen kan regne på? (vægt i kg, hele reps 1–20) */
export function validCalcInput(weightKg: number, reps: number): boolean {
  return (
    Number.isFinite(weightKg) && weightKg > 0 && weightKg <= CALC_MAX_KG && Number.isInteger(reps) && reps >= 1 && reps <= CALC_MAX_REPS
  );
}

/**
 * Estimeret 1RM og vægte til 1, 3, 5, 8, 10 og 12 reps ud fra vægt (kg) × reps. Rækkerne rundes til
 * nærmeste vægt, der kan lægges på med stang og skiver i den valgte enhed. Ugyldigt input giver `null`.
 */
export function oneRmCalculator(state: CalcState, weightKg: number, reps: number, unit: WeightUnit = 'kg'): OneRmCalcResult | null {
  if (!validCalcInput(weightKg, reps)) return null;
  const oneRm = estimate1RM(weightKg, reps);
  const rows = CALC_REPS.map((r) => {
    const exact = r === 1 ? oneRm : Math.round((oneRm / (1 + r / 30)) * 100) / 100;
    return { reps: r, exact, weight: nearestLoadableKg(exact, state, unit) };
  });
  return { oneRm, rows };
}

/** Sidste indtastning i beregneren, renset – ugyldigt eller manglende (data fra før #547) giver `null` */
export function cleanCalcInput(v: unknown): OneRmCalcInput | null {
  if (!v || typeof v !== 'object') return null;
  const { weight, reps } = v as Record<string, unknown>;
  if (typeof weight !== 'number' || typeof reps !== 'number' || !validCalcInput(weight, reps)) return null;
  return { weight: Math.round(weight * 100) / 100, reps };
}

/**
 * Forudfyldning fra øvelsessiden (#548): det bedste sæt (højeste e1RM) fra seneste træning med
 * øvelsen. Opvarmning, drop-sæt, tidssæt og sæt uden for 1–20 reps springes over. `null` = intet at bruge.
 */
export function calcPrefill(history: Workout[], exerciseId: string): OneRmCalcInput | null {
  const latest = [...history]
    .sort((a, b) => b.startedAt - a.startedAt)
    .map((w) =>
      w.exercises
        .filter((e) => e.exerciseId === exerciseId)
        .flatMap((e) => e.sets)
        .filter((s) => isMainSet(s) && !isTimedSet(s))
        .map((s) => ({ weight: num(s.weight), reps: num(s.reps) }))
        .filter((s) => validCalcInput(s.weight, s.reps)),
    )
    .find((sets) => sets.length > 0);
  if (!latest) return null;
  const best = latest.reduce((a, s) => (estimate1RM(s.weight, s.reps) > estimate1RM(a.weight, a.reps) ? s : a));
  return { weight: Math.round(best.weight * 100) / 100, reps: best.reps };
}
