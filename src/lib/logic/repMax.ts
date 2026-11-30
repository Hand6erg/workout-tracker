// Rep maxes and stalled exercises.

import type { AppState, StallDismissal, WeightUnit, Workout } from '../types';
import { estimate1RM, exerciseKind, isMainSet, isTimedSet, num } from './core';
import { formatWeight, toDisplay, weightFromInput } from './format';
import { withLoads } from './milestones';

/* ---------- Rep-maks-tabel (#354) ---------- */

export const REP_MAX_COUNTS = [1, 2, 3, 5, 8, 10, 12] as const;

export interface RepMaxRow {
  reps: number;
  /** Tungeste arbejdssæt med mindst så mange reps (kg, kropsvægt medregnet) – null = intet endnu */
  best: { weight: number; reps: number; date: number; workoutId: string } | null;
  /** Vægten for så mange reps ud fra din bedste e1RM (samme formel), afrundet til 0,5 kg. 0 = ingen data. */
  estimated: number;
}

/** Hovedsæt (ikke opvarmning/drop) med belastning for en øvelse i de givne træninger */
function repMaxSets(state: AppState, history: Workout[], exerciseId: string) {
  const out: { weight: number; reps: number; date: number; workoutId: string }[] = [];
  for (const raw of history) {
    const w = withLoads(state, raw);
    for (const we of w.exercises) {
      if (we.exerciseId !== exerciseId) continue;
      for (const s of we.sets) {
        if (!isMainSet(s) || isTimedSet(s)) continue;
        const weight = num(s.weight);
        const reps = Math.floor(num(s.reps));
        if (weight > 0 && reps > 0) out.push({ weight, reps, date: w.startedAt, workoutId: w.id });
      }
    }
  }
  return out;
}

/** Bedste vægt pr. rep-antal (1, 2, 3, 5, 8, 10, 12) og den estimerede vægt ud fra din bedste e1RM */
export function repMaxTable(state: AppState, exerciseId: string): RepMaxRow[] {
  if (exerciseKind(state, exerciseId) !== 'reps') return [];
  const sets = repMaxSets(state, state.history, exerciseId);
  const e1rm = sets.reduce((m, s) => Math.max(m, estimate1RM(s.weight, s.reps)), 0);
  return REP_MAX_COUNTS.map((reps) => {
    let best: RepMaxRow['best'] = null;
    for (const s of sets) {
      if (s.reps < reps) continue;
      // Tungeste vinder; ved samme vægt det tidligste sæt (første gang man klarede det)
      if (!best || s.weight > best.weight || (s.weight === best.weight && s.date < best.date)) best = s;
    }
    const estimated = e1rm > 0 ? Math.round((reps === 1 ? e1rm : e1rm / (1 + reps / 30)) * 2) / 2 : 0;
    return { reps, best, estimated };
  });
}

/**
 * Hvilke rep-maks (1, 2, 3, 5 …) slog en afsluttet træning for en øvelse, sammenlignet med alle tidligere
 * træninger? Første gang man laver øvelsen er ingen rekord.
 */
export function repMaxesBeaten(state: AppState, workoutId: string, exerciseId: string): number[] {
  if (exerciseKind(state, exerciseId) !== 'reps') return [];
  const w = state.history.find((x) => x.id === workoutId);
  if (!w) return [];
  const before = repMaxSets(state, state.history.filter((x) => x.startedAt < w.startedAt), exerciseId);
  if (!before.length) return [];
  const now = repMaxSets(state, [w], exerciseId);
  return REP_MAX_COUNTS.filter((reps) => {
    const best = (list: typeof now) => list.reduce((m, s) => (s.reps >= reps ? Math.max(m, s.weight) : m), 0);
    const cur = best(now);
    return cur > 0 && cur > best(before);
  });
}

/** "Stærk" rep-område (#355): dit faktiske bedste sæt ligger over vægten, din e1RM forudsiger */
export function isStrongRepMax(row: RepMaxRow): boolean {
  return !!row.best && row.estimated > 0 && row.best.weight > row.estimated;
}

export interface WorkoutRepMax {
  exerciseId: string;
  name: string;
  /** Det højeste rep-antal, træningen slog (fx 5 → "Ny 5RM") */
  reps: number;
  /** Den nye bedste vægt for så mange reps (kg) */
  weight: number;
}

/**
 * Nye rep-maks i en afsluttet træning (#356): én linje pr. øvelse med det højeste slåede rep-antal,
 * så ét tungt sæt ikke giver fem linjer.
 */
export function workoutRepMaxes(state: AppState, workoutId: string): WorkoutRepMax[] {
  const w = state.history.find((x) => x.id === workoutId);
  if (!w) return [];
  const names = new Map(state.exercises.map((e) => [e.id, e.name]));
  const out: WorkoutRepMax[] = [];
  for (const exerciseId of [...new Set(w.exercises.map((e) => e.exerciseId))]) {
    const beaten = repMaxesBeaten(state, workoutId, exerciseId);
    if (!beaten.length) continue;
    const reps = beaten[beaten.length - 1];
    const weight = repMaxSets(state, [w], exerciseId).reduce((m, s) => (s.reps >= reps ? Math.max(m, s.weight) : m), 0);
    out.push({ exerciseId, name: names.get(exerciseId) ?? exerciseId, reps, weight });
  }
  return out;
}

/** "🏆 Ny 5RM i Squat: 105 kg" (#356) */
export function repMaxLine(r: WorkoutRepMax, unit: WeightUnit = 'kg'): string {
  return `🏆 Ny ${r.reps}RM i ${r.name}: ${formatWeight(r.weight, unit)}`;
}

/* ---------- Står stille / let uge (#360) ---------- */

/** Mindst så mange træninger med øvelsen, før den kan "stå stille" */
export const STALL_MIN_SESSIONS = 4;
/** Så mange af de seneste træninger skal være uden fremgang */
export const STALL_WINDOW = 3;
/** En let uge er ca. 90 % af den seneste topvægt */
export const DELOAD_FACTOR = 0.9;

interface StallSession {
  workoutId: string;
  date: number;
  /** Bedste estimerede 1RM i træningen */
  e1rm: number;
  /** Tungeste hovedsæt */
  topWeight: number;
  /** Reps i alt på hovedsæt med topvægten */
  topReps: number;
  /** Reps i første sæt med topvægten */
  firstTopReps: number;
}

/**
 * Træningerne med en vægt × reps-øvelse, ældste først. Kun hovedsæt (ikke opvarmning eller drop-sæt)
 * med vægt og reps tæller. Kropsvægtsøvelser og tids-/distanceøvelser har ingen.
 */
export function stallSessions(state: Pick<AppState, 'history' | 'exercises'>, exerciseId: string): StallSession[] {
  const ex = state.exercises.find((e) => e.id === exerciseId);
  if (!ex || (ex.kind ?? 'reps') !== 'reps' || ex.equipment === 'Kropsvægt') return [];
  const out: StallSession[] = [];
  for (const w of state.history) {
    // Let uge (#362) tæller ikke som stilstand
    if (!w.finishedAt || w.deload) continue;
    const sets = w.exercises
      .filter((we) => we.exerciseId === exerciseId)
      .flatMap((we) => we.sets)
      .filter((s) => isMainSet(s) && num(s.weight) > 0 && num(s.reps) > 0);
    if (!sets.length) continue;
    const topWeight = Math.max(...sets.map((s) => num(s.weight)));
    out.push({
      workoutId: w.id,
      date: w.startedAt,
      e1rm: Math.max(...sets.map((s) => estimate1RM(num(s.weight), num(s.reps)))),
      topWeight,
      topReps: sets.filter((s) => num(s.weight) === topWeight).reduce((n, s) => n + num(s.reps), 0),
      firstTopReps: num(sets.find((s) => num(s.weight) === topWeight)!.reps),
    });
  }
  return out.sort((a, b) => a.date - b.date);
}

/** Vægt rundet til nærmeste skridt (2,5 kg, 1 kg for håndvægte) */
function roundToStep(kg: number, step: number): number {
  return Math.round(Math.round(kg / step) * step * 100) / 100;
}

export interface StalledExercise {
  exerciseId: string;
  name: string;
  /** Bedste estimerede 1RM (kg) */
  best: number;
  /** Antal træninger uden ny bedste e1RM (inkl. den, der satte den) */
  sessions: number;
  /** Seneste topvægt (kg) */
  lastWeight: number;
  /** Reps i første sæt med topvægten sidste gang */
  lastReps: number;
  /** Forslag til en let uge: ~90 % af seneste topvægt, rundet til 2,5 kg (1 kg for håndvægte) */
  lightWeight: number;
}

/**
 * Står øvelsen stille? (#360) Mindst 4 træninger, og enten
 * - ingen af de seneste 3 slog den bedste e1RM fra før dem, eller
 * - de seneste 3 var med samme topvægt og færre reps hver gang.
 * Skjulte påmindelser tælles ikke med her – se `stalledExercises`.
 */
export function exerciseStall(state: Pick<AppState, 'history' | 'exercises'>, exerciseId: string): StalledExercise | null {
  const list = stallSessions(state, exerciseId);
  if (list.length < STALL_MIN_SESSIONS) return null;
  const recent = list.slice(-STALL_WINDOW);
  const before = list.slice(0, -STALL_WINDOW);
  const bestBefore = Math.max(...before.map((x) => x.e1rm));
  const noNewBest = recent.every((x) => x.e1rm <= bestBefore);
  const fewerReps =
    recent.every((x) => x.topWeight === recent[0].topWeight) && recent.every((x, i) => i === 0 || x.topReps < recent[i - 1].topReps);
  if (!noNewBest && !fewerReps) return null;
  const best = Math.max(...list.map((x) => x.e1rm));
  const bestIdx = list.findIndex((x) => x.e1rm === best);
  const ex = state.exercises.find((e) => e.id === exerciseId)!;
  const lastWeight = list[list.length - 1].topWeight;
  const step = ex.equipment === 'Håndvægt' ? 1 : 2.5;
  return {
    exerciseId,
    name: ex.name,
    best,
    sessions: list.length - bestIdx,
    lastWeight,
    lastReps: list[list.length - 1].firstTopReps,
    lightWeight: roundToStep(lastWeight * DELOAD_FACTOR, step),
  };
}

/** Er påmindelsen skjult? Den kommer igen ved en ny bedste e1RM eller 3 træninger mere end da den blev skjult. */
export function isStallDismissed(state: Pick<AppState, 'history' | 'exercises' | 'stallDismissed'>, exerciseId: string): boolean {
  const d = state.stallDismissed?.[exerciseId];
  if (!d) return false;
  const list = stallSessions(state, exerciseId);
  const best = list.length ? Math.max(...list.map((x) => x.e1rm)) : 0;
  return best <= d.best && list.length < d.sessions + STALL_WINDOW;
}

/** Øvelser, der står stille og ikke er skjult – længst stillestående først (#360) */
export function stalledExercises(state: Pick<AppState, 'history' | 'exercises' | 'stallDismissed'>): StalledExercise[] {
  const ids = new Set(state.history.flatMap((w) => w.exercises.map((we) => we.exerciseId)));
  return [...ids]
    .map((id) => exerciseStall(state, id))
    .filter((s): s is StalledExercise => s !== null && !isStallDismissed(state, s.exerciseId))
    .sort((a, b) => b.sessions - a.sessions || a.name.localeCompare(b.name, 'da'));
}

/** Rens gemte skjulte påmindelser (gamle data har ingen) */
export function cleanStallDismissed(raw: unknown): Record<string, StallDismissal> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, StallDismissal> = {};
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    const d = v as Partial<StallDismissal> | null;
    if (d && typeof d.best === 'number' && typeof d.sessions === 'number') out[id] = { best: d.best, sessions: d.sessions };
  }
  return out;
}

/**
 * Vægten til "Let uge" som kg-tekst til sættet (#361). Med kg: den foreslåede lette vægt (fx "90", "92,5").
 * Med lb: ~90 % af seneste topvægt rundet til 5 lb, gemt i kg som når man skriver i lb.
 */
export function deloadWeightInput(stall: Pick<StalledExercise, 'lightWeight' | 'lastWeight'>, unit: WeightUnit = 'kg'): string {
  if (unit === 'kg') return String(stall.lightWeight).replace('.', ',');
  const lb = Math.round((toDisplay(stall.lastWeight, 'lb') * DELOAD_FACTOR) / 5) * 5;
  return weightFromInput(String(lb), 'lb');
}

/** Den lette vægt som tekst i den valgte enhed: "90 kg" eller "200 lb" */
export function deloadWeightText(stall: Pick<StalledExercise, 'lightWeight' | 'lastWeight'>, unit: WeightUnit = 'kg'): string {
  return formatWeight(num(deloadWeightInput(stall, unit)), unit);
}

/** "Bænkpres står stille (4 træninger) – prøv en let uge med 90 kg" (#361) */
export function stallText(stall: StalledExercise, unit: WeightUnit = 'kg'): string {
  return `${stall.name} står stille (${stall.sessions} træninger) – prøv en let uge med ${deloadWeightText(stall, unit)}`;
}
