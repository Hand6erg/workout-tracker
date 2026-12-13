// Percentage table, plates and warm-up sets.

import type { AppState, WeightUnit, Workout, WorkoutExercise } from '../types';
import { DEFAULT_BAR, DEFAULT_BAR_LB, DEFAULT_PLATES, DEFAULT_PLATES_LB, exerciseKind, num } from './core';
import { KG_PER_LB, displayNumber, formatKg, fromDisplay, previousSets } from './format';
import { isBodyweight } from './milestones';
import { bestE1RM } from './goals';
import { roundToStep, weightStep } from './weightStep';
import { currentGym } from './gyms';

/** Bruger øvelsen stangen og skivelommeregneren? Andre øvelser runder til øvelsens vægtspring (#438). Ukendt øvelse = stang (som før). */
export function usesPlates(state: Pick<AppState, 'exercises'>, exerciseId: string | undefined): boolean {
  const ex = exerciseId ? state.exercises.find((e) => e.id === exerciseId) : undefined;
  return !ex || ex.equipment === 'Stang';
}

/* ---------- Procenttabel (#250) ---------- */

export const PERCENT_STEPS = [95, 90, 85, 80, 75, 70, 65, 60, 55, 50];

/** Nærmeste vægt der kan lægges på stangen med de skiver, man har (aldrig under stangen) */
export function nearestLoadable(target: number, barWeight = DEFAULT_BAR, plates = DEFAULT_PLATES): number {
  if (!(target > barWeight)) return barWeight;
  const grams = [...new Set(plates.map((p) => Math.round(p * 1000)).filter((g) => g > 0))];
  if (!grams.length) return barWeight;
  const unit = grams.reduce((a, b) => {
    while (b) [a, b] = [b, a % b];
    return a;
  });
  const sideTarget = Math.round(((target - barWeight) / 2) * 1000);
  const max = Math.ceil((sideTarget + Math.max(...grams)) / unit);
  // Hvilke vægte pr. side kan sættes sammen af skiverne? (ubegrænset antal af hver)
  const ok = new Array<boolean>(max + 1).fill(false);
  ok[0] = true;
  for (let i = 1; i <= max; i++) ok[i] = grams.some((g) => g / unit <= i && ok[i - g / unit]);
  let best = 0;
  for (let i = 0; i <= max; i++) {
    if (!ok[i]) continue;
    const d = Math.abs(i * unit - sideTarget);
    const bd = Math.abs(best * unit - sideTarget);
    if (d < bd) best = i;
  }
  return barWeight + (best * unit * 2) / 1000;
}

/** Den 1RM procenttabellen regnes ud fra: testet 1RM, ellers bedste estimerede (0 = ingen) */
export function tableOneRM(state: Pick<AppState, 'history' | 'exercises'>, exerciseId: string): { oneRM: number; source: 'tested' | 'estimated' } | null {
  const ex = state.exercises.find((e) => e.id === exerciseId);
  if (ex?.testedOneRM && ex.testedOneRM > 0) return { oneRM: ex.testedOneRM, source: 'tested' };
  const est = bestE1RM(state.history, exerciseId);
  return est > 0 ? { oneRM: est, source: 'estimated' } : null;
}

export interface PercentRow {
  pct: number;
  /** Præcis procent af 1RM */
  exact: number;
  /** Afrundet til en vægt man kan lægge på */
  weight: number;
}

/** Træningsvægte 95 %–50 % af 1RM, afrundet til vægte man kan lægge på stangen (#250) */
export function percentTable(
  state: Pick<AppState, 'history' | 'exercises' | 'barWeight' | 'plates'> & Partial<Pick<AppState, 'barWeightLb' | 'platesLb'>>,
  exerciseId: string,
  unit: WeightUnit = 'kg',
): PercentRow[] {
  if (exerciseKind(state, exerciseId) !== 'reps' || isBodyweight(state, exerciseId)) return [];
  const base = tableOneRM(state, exerciseId);
  if (!base) return [];
  return PERCENT_STEPS.map((pct) => {
    const exact = Math.round(base.oneRM * pct) / 100;
    // Ikke-stangøvelser (#438): afrundet til øvelsens vægtspring (i kg) i stedet for skivekombinationer
    const weight = unit === 'kg' && !usesPlates(state, exerciseId) ? roundToStep(exact, weightStep(state, exerciseId)) : nearestLoadableKg(exact, state, unit);
    return { pct, exact, weight };
  });
}

/* ---------- Plader og opvarmning ---------- */

type PlateState = Pick<AppState, 'barWeight' | 'plates'> & Partial<Pick<AppState, 'barWeightLb' | 'platesLb' | 'gyms' | 'activeGymId'>>;

/** Stang og skiver i den valgte enhed (#347): kg-indstillingerne eller de separate lb-indstillinger */
export function plateSetup(state: PlateState, unit: WeightUnit): { bar: number; plates: number[] } {
  if (unit === 'lb') return { bar: state.barWeightLb ?? DEFAULT_BAR_LB, plates: state.platesLb?.length ? state.platesLb : DEFAULT_PLATES_LB };
  // Det valgte træningssteds stang og skiver (#502)
  const gym = currentGym(state);
  return { bar: gym.barWeight, plates: gym.plates };
}

/** En kg-vægt i lb med 0,01 lb's nøjagtighed (så 102,0582 kg → 225 lb til skiveberegning) */
function kgToLbExact(kg: number): number {
  return Math.round((kg / KG_PER_LB) * 100) / 100;
}

/** Nærmeste vægt (i kg) der kan lægges på med stang og skiver i den valgte enhed (#347) */
export function nearestLoadableKg(targetKg: number, state: PlateState, unit: WeightUnit = 'kg'): number {
  const { bar, plates } = plateSetup(state, unit);
  if (unit === 'kg') return nearestLoadable(targetKg, bar, plates);
  return fromDisplay(nearestLoadable(kgToLbExact(targetKg), bar, plates), 'lb');
}

/** Skiver pr. side for en kg-vægt i den valgte enhed, fx "45 + 45 pr. side" for 225 lb (#347) */
export function platesText(targetKg: number, state: PlateState, unit: WeightUnit = 'kg'): string {
  const { bar, plates } = plateSetup(state, unit);
  return unit === 'kg' ? formatPlates(targetKg, bar, plates) : formatPlates(kgToLbExact(targetKg), bar, plates, 'lb');
}

/** Opvarmningssæt (i kg) for en arbejdsvægt i kg: i lb bruges lb-stangen og spring på 5 lb (#347) */
export function warmupSetsFor(
  workingKg: number,
  state: PlateState & Partial<Pick<AppState, 'exercises'>>,
  unit: WeightUnit = 'kg',
  exerciseId?: string,
): WarmupSet[] {
  if (unit === 'kg' && exerciseId && state.exercises && !usesPlates({ exercises: state.exercises }, exerciseId)) {
    return warmupSetsByStep(workingKg, weightStep({ exercises: state.exercises }, exerciseId));
  }
  if (unit === 'kg') return warmupSets(workingKg, plateSetup(state, 'kg').bar);
  const { bar } = plateSetup(state, 'lb');
  return warmupSets(kgToLbExact(workingKg), bar, 5).map((w) => ({ ...w, weight: fromDisplay(w.weight, 'lb') }));
}

export interface PlateResult {
  /** Skiver på HVER side, tungeste først */
  perSide: number[];
  /** Vægt (i alt) der ikke kan rammes med de tilgængelige skiver */
  remainder: number;
  /** true hvis målet er under stangvægten */
  belowBar: boolean;
}

/** Hvilke skiver skal på hver side af stangen for at ramme `target` kg? */
export function platesPerSide(target: number, barWeight = DEFAULT_BAR, plates = DEFAULT_PLATES): PlateResult {
  if (target < barWeight) return { perSide: [], remainder: 0, belowBar: true };
  // Regn i gram for at undgå afrundingsfejl med 1,25 kg
  let side = Math.round(((target - barWeight) / 2) * 1000);
  const perSide: number[] = [];
  for (const p of [...plates].sort((a, b) => b - a)) {
    const g = Math.round(p * 1000);
    while (g > 0 && side >= g) {
      perSide.push(p);
      side -= g;
    }
  }
  return { perSide, remainder: (side * 2) / 1000, belowBar: false };
}

/** Skiverne pr. side som tekst, fx "20 + 10 + 2,5 pr. side" (#251) */
export function formatPlates(target: number, barWeight = DEFAULT_BAR, plates = DEFAULT_PLATES, unit: WeightUnit = 'kg'): string {
  const r = platesPerSide(target, barWeight, plates);
  if (r.belowBar) return 'Under stangens vægt';
  if (!r.perSide.length) return 'Kun stangen';
  const txt = r.perSide.map((p) => String(p).replace('.', ',')).join(' + ') + ' pr. side';
  const missing = unit === 'lb' ? `${displayNumber(r.remainder)} lb` : formatKg(r.remainder);
  return r.remainder > 0 ? `${txt} (mangler ${missing})` : txt;
}

export interface WarmupSet {
  weight: number;
  reps: number;
}

/** Forslag til opvarmning før et arbejdssæt: tom stang × 10, 40 % × 5, 60 % × 3, 80 % × 2 */
export function warmupSets(workingWeight: number, barWeight = DEFAULT_BAR, step = 2.5): WarmupSet[] {
  if (workingWeight <= barWeight) return [];
  const steps: [number, number][] = [
    [0, 10],
    [0.4, 5],
    [0.6, 3],
    [0.8, 2],
  ];
  const out: WarmupSet[] = [];
  for (const [pct, reps] of steps) {
    const w = pct === 0 ? barWeight : Math.max(barWeight, Math.round((workingWeight * pct) / step) * step);
    if (w >= workingWeight) continue;
    if (out.length && out[out.length - 1].weight === w) continue;
    out.push({ weight: w, reps });
  }
  return out;
}

/** Opvarmning uden stang (#438): 40/60/80 % af arbejdsvægten afrundet til øvelsens vægtspring, aldrig 0 eller over arbejdsvægten */
export function warmupSetsByStep(workingWeight: number, step: number): WarmupSet[] {
  const steps: [number, number][] = [
    [0.4, 8],
    [0.6, 5],
    [0.8, 3],
  ];
  const out: WarmupSet[] = [];
  for (const [pct, reps] of steps) {
    const w = roundToStep(workingWeight * pct, step);
    if (w <= 0 || w >= workingWeight) continue;
    if (out.length && out[out.length - 1].weight === w) continue;
    out.push({ weight: w, reps });
  }
  return out;
}

/**
 * Vægten opvarmningen regnes ud fra: første arbejdssæt med en indtastet vægt,
 * ellers sidste gangs vægt (den grå forslagsvægt i feltet). 0 = ingen vægt kendt.
 */
export function warmupBaseWeight(history: Workout[], we: WorkoutExercise): number {
  const work = we.sets.filter((x) => !x.warmup);
  const typed = work.find((x) => num(x.weight) > 0);
  if (typed) return num(typed.weight);
  const prev = previousSets(history, we.exerciseId).find((x) => num(x.weight) > 0);
  return prev ? num(prev.weight) : 0;
}
