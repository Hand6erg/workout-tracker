// Exercise history, lifetime stats and progress charts.

import type { AppState, ExerciseKind, SetEntry, WeightUnit, Workout } from '../types';
import { estimate1RM, exerciseKind, isMainSet, isTimedSet, isWorkSet, num, totalReps } from './core';
import { toDisplay } from './format';
import { validSets } from './records';
import { DAY_MS } from './calendar';
import { loadedState, setLoad } from './milestones';
import { dayStart } from './muscles';
import { variationOf } from './variations';
import { tempoOf } from './tempo';

export interface ExerciseHistoryEntry {
  workoutId: string;
  date: number;
  sets: SetEntry[];
  best1RM: number;
  volume: number;
  /** Varianten (#482), fx "Pause" – mangler for standardudgaven */
  variation?: string;
  /** Løftetempo (#563), fx "3-1-1-0" – mangler uden tempo */
  tempo?: string;
}

/**
 * En øvelses historik: sættene (som de blev logget) + bedste e1RM og volumen pr. træning.
 * Med `state` regnes kropsvægt med for kropsvægtsøvelser (#207).
 */
export function exerciseHistory(
  history: Workout[],
  exerciseId: string,
  state?: Pick<AppState, 'exercises' | 'bodyLog' | 'bodyWeight'>,
): ExerciseHistoryEntry[] {
  const out: ExerciseHistoryEntry[] = [];
  for (const w of history) {
    for (const ex of w.exercises) {
      if (ex.exerciseId !== exerciseId) continue;
      const sets = ex.sets.filter(isWorkSet);
      if (!sets.length) continue;
      const load = (s: SetEntry) => (state ? setLoad(state, w, exerciseId, s) : num(s.weight));
      out.push({
        workoutId: w.id,
        date: w.startedAt,
        sets,
        // Drop-sæt (#243) vises i historikken, men tæller ikke som bedste 1RM
        best1RM: Math.max(0, ...sets.filter(isMainSet).map((s) => estimate1RM(load(s), num(s.reps)))),
        volume: sets.reduce((a, s) => a + (isTimedSet(s) ? 0 : load(s) * totalReps(s)), 0),
        ...variationOf(ex),
        ...tempoOf(ex),
      });
    }
  }
  return out;
}

/* ---------- Gennem tiden (#272) ---------- */

export interface LifetimeStats {
  firstDate: number;
  lastDate: number;
  /** Træninger med mindst ét udført arbejdssæt af øvelsen */
  workouts: number;
  /** Udførte arbejdssæt (opvarmning tæller ikke, drop-sæt gør) */
  sets: number;
  reps: number;
  /** Samlet løftet vægt i kg (tids- og distancesæt tæller ikke) */
  volumeKg: number;
}

/**
 * En øvelses samlede tal fra afsluttede træninger (#272). null = aldrig lavet.
 * Med `state` regnes kropsvægt med for kropsvægtsøvelser (#207).
 */
export function lifetimeStats(
  history: Workout[],
  exerciseId: string,
  state?: Pick<AppState, 'exercises' | 'bodyLog' | 'bodyWeight'>,
): LifetimeStats | null {
  const entries = exerciseHistory(history, exerciseId, state);
  if (!entries.length) return null;
  const workouts = new Set(entries.map((e) => e.workoutId));
  return {
    firstDate: Math.min(...entries.map((e) => e.date)),
    lastDate: Math.max(...entries.map((e) => e.date)),
    workouts: workouts.size,
    sets: entries.reduce((n, e) => n + e.sets.length, 0),
    reps: entries.reduce((n, e) => n + e.sets.reduce((a, s) => a + (isTimedSet(s) ? 0 : Math.max(0, totalReps(s))), 0), 0),
    volumeKg: Math.round(entries.reduce((n, e) => n + e.volume, 0) * 100) / 100,
  };
}

export interface MostLiftedRow {
  exerciseId: string;
  name: string;
  volumeKg: number;
  workouts: number;
}

/** De `n` øvelser med mest samlet løftet vægt (#272). Øvelser uden vægt (fx tid/distance) er udeladt; lighed → navn. */
export function mostLiftedExercises(state: AppState, n = 3): MostLiftedRow[] {
  const rows: MostLiftedRow[] = [];
  for (const ex of state.exercises) {
    const stats = lifetimeStats(state.history, ex.id, state);
    if (!stats || stats.volumeKg <= 0) continue;
    rows.push({ exerciseId: ex.id, name: ex.name, volumeKg: stats.volumeKg, workouts: stats.workouts });
  }
  rows.sort((a, b) => b.volumeKg - a.volumeKg || a.name.localeCompare(b.name, 'da'));
  return rows.slice(0, Math.max(0, n));
}

/** Samlet vægt på dansk (#272): under 1000 kg → "850 kg", ellers "86,4 tons" */
export function formatTons(kg: number, unit: WeightUnit = 'kg'): string {
  if (unit === 'lb') return `${Math.round(toDisplay(kg, 'lb')).toLocaleString('da-DK')} lb`;
  if (kg < 1000) return `${Math.round(kg).toLocaleString('da-DK')} kg`;
  const t = Math.round(kg / 100) / 10;
  return `${t.toLocaleString('da-DK', { maximumFractionDigits: 1 })} ${t === 1 ? 'ton' : 'tons'}`;
}

/** "i dag", "i går" eller "for 12 dage siden" (hele kalenderdage, lokal tid, #272) */
export function daysAgoText(date: number, now: number): string {
  const days = Math.max(0, Math.round((dayStart(now) - dayStart(date)) / DAY_MS));
  if (days === 0) return 'i dag';
  if (days === 1) return 'i går';
  return `for ${days} dage siden`;
}

/* ---------- Styrkegraf (#213) ---------- */

export type ProgressMetric = '1rm' | 'heaviest' | 'volume';
export type ProgressRange = '3m' | '1y' | 'all';

export interface ProgressPoint {
  workoutId: string;
  date: number;
  /** kg (1RM, tungeste sæt, volumen), sekunder (tidsøvelser) eller meter (distanceøvelser) */
  value: number;
  /** Sættet bag værdien (mangler for volumen) */
  set?: { weight: number; reps: number; seconds?: number; meters?: number };
  /** Træningen slog alle tidligere træninger på denne måling (første gang er ingen rekord) */
  record: boolean;
  /** Let uge (#362): tegnes som hul prik og trækker ikke linjen ned */
  deload?: boolean;
}

/** Starttidspunkt for et interval talt tilbage fra `now` (0 = alt) */
export function progressRangeStart(range: ProgressRange, now: number): number {
  if (range === 'all') return 0;
  const d = new Date(now);
  if (range === '3m') d.setMonth(d.getMonth() - 3);
  else d.setFullYear(d.getFullYear() - 1);
  return d.getTime();
}

/**
 * Ét punkt pr. afsluttet træning med øvelsen (#213), ældste først. Opvarmning tæller aldrig.
 * Tidsøvelser giver længste hold og distanceøvelser længste distance uanset `metric`.
 * Kropsvægt regnes med for kropsvægtsøvelser. Rekorder vurderes mod hele historikken, også før intervallet.
 */
export function exerciseProgress(
  state: AppState,
  exerciseId: string,
  metric: ProgressMetric,
  range: ProgressRange,
  now: number,
): ProgressPoint[] {
  state = loadedState(state);
  const kind = exerciseKind(state, exerciseId);
  const workouts = [...state.history].sort((a, b) => a.startedAt - b.startedAt);
  const all: ProgressPoint[] = [];
  let best = 0;
  let seen = false;
  for (const w of workouts) {
    const sets = validSets(
      w.exercises.filter((we) => we.exerciseId === exerciseId).flatMap((we) => we.sets),
      w.startedAt,
      kind,
    );
    if (!sets.length) continue;
    let value = 0;
    let set: ProgressPoint['set'];
    for (const s of sets) {
      const v =
        kind === 'time' ? s.seconds : kind === 'distance' ? s.meters : metric === '1rm' ? estimate1RM(s.weight, s.reps) : metric === 'heaviest' ? s.weight : 0;
      if (metric === 'volume' && kind === 'reps') {
        value += s.weight * s.reps;
        continue;
      }
      if (v > value) {
        value = v;
        set = kind === 'reps' ? { weight: s.weight, reps: s.reps } : kind === 'time' ? { weight: 0, reps: 0, seconds: s.seconds } : { weight: 0, reps: 0, meters: s.meters, seconds: s.seconds || undefined };
      }
    }
    value = Math.round(value * 10) / 10;
    if (kind === 'reps' && metric !== 'volume' && value <= 0) continue;
    const record = seen && value > best;
    best = Math.max(best, value);
    seen = true;
    all.push({ workoutId: w.id, date: w.startedAt, value, ...(set ? { set } : {}), record, ...(w.deload ? { deload: true } : {}) });
  }
  const from = progressRangeStart(range, now);
  return all.filter((p) => p.date >= from && p.date <= now);
}

/**
 * Teksten under styrkegrafen når man trykker på et punkt (#215),
 * fx "12. nov. · 100 kg × 5 · est. 1RM 116,7 kg". Rekorder får "🏆 rekord" til sidst.
 */
export function describeProgressPoint(p: ProgressPoint, kind: ExerciseKind, metric: ProgressMetric, unit: WeightUnit = 'kg'): string {
  const date = new Date(p.date).toLocaleDateString('da-DK', { day: 'numeric', month: 'short' });
  const num = (n: number) => (Math.round(n * 10) / 10).toLocaleString('da-DK', { maximumFractionDigits: 1 });
  const w = (kg: number) => `${num(unit === 'lb' ? toDisplay(kg, 'lb') : kg)} ${unit}`;
  const parts = [date];
  if (kind === 'time') parts.push(`${num(p.value)} sek.`);
  else if (kind === 'distance') parts.push(`${num(p.value)} m`);
  else if (metric === 'volume' || !p.set) parts.push(`volumen ${w(p.value)}`);
  else {
    parts.push(`${w(p.set.weight)} × ${p.set.reps}`);
    if (metric === '1rm') parts.push(`est. 1RM ${w(p.value)}`);
  }
  if (p.record) parts.push('🏆 rekord');
  if (p.deload) parts.push('let uge');
  return parts.join(' · ');
}
