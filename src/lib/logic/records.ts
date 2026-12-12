// Personal records and the records wall.

import type { AppState, ExerciseKind, Muscle, SetEntry, Workout } from '../types';
import { estimate1RM, exerciseKind, isMainSet, isTimedSet, num } from './core';
import { LOADED_SETS, isBodyweight, loadedState, setLoad } from './milestones';
import { sameVariation } from './format';

/* ---------- Rekorder ---------- */

export type RecordKind = 'heaviest' | '1rm' | 'reps' | 'hold' | 'distance' | 'pace';

export interface PersonalRecords {
  /** Tungeste vægt løftet (med reps og dato) */
  heaviest?: { weight: number; reps: number; date: number };
  /** Højeste estimerede 1RM */
  best1RM?: { value: number; weight: number; reps: number; date: number };
  /** Flest reps pr. vægt, nøgle = vægt i kg */
  repsAtWeight: Record<string, { reps: number; date: number }>;
  /** Længste hold for tidsøvelser (#136) */
  longestHold?: { seconds: number; date: number };
  /** Længste distance for distanceøvelser (#136) */
  longestDistance?: { meters: number; seconds: number; date: number };
  /** Hurtigste tempo (sekunder pr. meter) for distanceøvelser med tid (#136) */
  fastest?: { meters: number; seconds: number; pace: number; date: number };
}

interface ScoredSet {
  weight: number;
  reps: number;
  seconds: number;
  meters: number;
  date: number;
}

/** Arbejdssæt der kan give rekorder. Typen afgør hvilke felter der tæller, så et tidssæt aldrig giver en vægtrekord. */
export function validSets(sets: SetEntry[], date: number, kind: ExerciseKind = 'reps'): ScoredSet[] {
  return sets
    .filter(isMainSet)
    .map((s) =>
      kind === 'reps'
        ? { weight: num(s.weight), reps: isTimedSet(s) ? 0 : num(s.reps), seconds: 0, meters: 0, date }
        : kind === 'time'
          ? { weight: 0, reps: 0, seconds: num(s.seconds ?? ''), meters: 0, date }
          : { weight: 0, reps: 0, seconds: num(s.seconds ?? ''), meters: num(s.meters ?? ''), date },
    )
    .filter((s) => s.reps > 0 || (kind === 'time' && s.seconds > 0) || (kind === 'distance' && s.meters > 0));
}

export function recordsFrom(sets: ScoredSet[]): PersonalRecords {
  const r: PersonalRecords = { repsAtWeight: {} };
  for (const s of sets) addToRecords(r, s);
  return r;
}

/** Lægger ét sæt til rekorderne (ændrer `r`) */
export function addToRecords(r: PersonalRecords, s: ScoredSet): void {
  if (s.meters > 0) {
    if (!r.longestDistance || s.meters > r.longestDistance.meters) r.longestDistance = { meters: s.meters, seconds: s.seconds, date: s.date };
    const pace = s.seconds / s.meters;
    if (s.seconds > 0 && (!r.fastest || pace < r.fastest.pace)) r.fastest = { meters: s.meters, seconds: s.seconds, pace, date: s.date };
    return;
  }
  if (s.seconds > 0) {
    if (!r.longestHold || s.seconds > r.longestHold.seconds) r.longestHold = { seconds: s.seconds, date: s.date };
    return;
  }
  if (s.reps <= 0) return;
  if (s.weight > 0 && (!r.heaviest || s.weight > r.heaviest.weight)) r.heaviest = { ...s };
  const e = estimate1RM(s.weight, s.reps);
  if (e > 0 && (!r.best1RM || e > r.best1RM.value)) r.best1RM = { value: e, ...s };
  const key = String(s.weight);
  if (!r.repsAtWeight[key] || s.reps > r.repsAtWeight[key].reps) r.repsAtWeight[key] = { reps: s.reps, date: s.date };
}

/** Rekordtyper et sæt slår i forhold til de hidtidige rekorder `prev` (samme regler som recordsBrokenBy) */
export function brokenKinds(prev: PersonalRecords, c: ScoredSet, kind: ExerciseKind): RecordKind[] {
  const broken: RecordKind[] = [];
  if (kind !== 'reps') {
    if (kind === 'time' && prev.longestHold && c.seconds > prev.longestHold.seconds) broken.push('hold');
    if (kind === 'distance' && prev.longestDistance && c.meters > prev.longestDistance.meters) broken.push('distance');
    if (kind === 'distance' && c.seconds > 0 && prev.fastest && c.seconds / c.meters < prev.fastest.pace) broken.push('pace');
    return broken;
  }
  if (c.weight > 0 && prev.heaviest && c.weight > prev.heaviest.weight) broken.push('heaviest');
  const e = estimate1RM(c.weight, c.reps);
  if (e > 0 && prev.best1RM && e > prev.best1RM.value) broken.push('1rm');
  const atWeight = prev.repsAtWeight[String(c.weight)];
  if (atWeight && c.reps > atWeight.reps) broken.push('reps');
  return broken;
}

/** Sæt fra historikken for en øvelse. Med en variant (#481) kun sæt i samme variant ('' = standardudgaven). */
function historySets(history: Workout[], exerciseId: string, kind: ExerciseKind, variation?: string): ScoredSet[] {
  return history.flatMap((w) =>
    w.exercises.filter((e) => e.exerciseId === exerciseId && (variation === undefined || sameVariation(e, variation))).flatMap((e) => validSets(e.sets, w.startedAt, kind)),
  );
}

/** Rekorder for en øvelse ud fra afsluttede træninger – for standardudgaven, en variant (#481) eller alle varianter (null, #482) */
export function personalRecords(state: AppState, exerciseId: string, variation: string | null = ''): PersonalRecords {
  state = loadedState(state);
  return recordsFrom(historySets(state.history, exerciseId, exerciseKind(state, exerciseId), variation ?? undefined));
}

/**
 * Hvilke rekorder slår et udført sæt? Sammenlignes med afsluttede træninger og
 * de udførte sæt før det i den aktive træning. Første gang en øvelse laves er ingen rekord.
 */
export function recordsBrokenBy(state: AppState, exerciseId: string, set: SetEntry): RecordKind[] {
  const date = state.active && state.active.exercises.some((we) => we.sets.includes(set)) ? state.active : { startedAt: Date.now() };
  if (!LOADED_SETS.has(set) && isBodyweight(state, exerciseId)) set = { ...set, weight: String(setLoad(state, date, exerciseId, set)) };
  state = loadedState(state);
  const kind = exerciseKind(state, exerciseId);
  const [candidate] = validSets([set], 0, kind);
  if (!candidate) return [];
  // Rekorder gælder pr. variant (#481): sættets egen variant i træningen ('' = standardudgaven)
  const variation = state.active?.exercises.find((we) => we.exerciseId === exerciseId && we.sets.some((s) => s.id === set.id))?.variation ?? '';
  const earlier: ScoredSet[] = historySets(state.history, exerciseId, kind, variation);
  outer: for (const we of state.active?.exercises ?? []) {
    if (we.exerciseId !== exerciseId || !sameVariation(we, variation)) continue;
    for (const s of we.sets) {
      if (s.id === set.id) break outer;
      earlier.push(...validSets([s], 0, kind));
    }
  }
  if (!earlier.length) return [];
  return brokenKinds(recordsFrom(earlier), candidate, kind);
}

/** Rekorder slået i en afsluttet træning (pr. øvelse), sammenlignet med træninger før den */
export function workoutRecords(state: AppState, workoutId: string): Record<string, RecordKind[]> {
  state = loadedState(state);
  const w = state.history.find((x) => x.id === workoutId);
  if (!w) return {};
  const before: AppState = { ...state, history: state.history.filter((x) => x.startedAt < w.startedAt), active: w };
  const out: Record<string, RecordKind[]> = {};
  for (const we of w.exercises) {
    const kinds = new Set<RecordKind>(out[we.exerciseId] ?? []);
    for (const s of we.sets) for (const k of recordsBrokenBy(before, we.exerciseId, s)) kinds.add(k);
    if (kinds.size) out[we.exerciseId] = [...kinds];
  }
  return out;
}

/** Antal rekorder i en træning (hver type tæller én gang pr. øvelse) */
export function recordCount(records: Record<string, RecordKind[]>): number {
  return Object.values(records).reduce((n, k) => n + k.length, 0);
}

/* ---------- Rekordvæg (#162) ---------- */

/** Én række på rekordvæggen: de bedste resultater for én øvelse */
export interface RecordsWallRow {
  exerciseId: string;
  name: string;
  muscle: Muscle;
  kind: ExerciseKind;
  /** Tungeste vægt løftet */
  heaviest?: { weight: number; reps: number; date: number };
  /** Højeste estimerede 1RM */
  best1RM?: { value: number; weight: number; reps: number; date: number };
  /** Mest volumen i ét sæt (vægt × reps) */
  bestVolume?: { volume: number; weight: number; reps: number; date: number };
  /** Flest reps i ét sæt (fx kropsvægtsøvelser uden ekstra vægt) */
  mostReps?: { reps: number; weight: number; date: number };
  /** Længste hold (tidsøvelser) */
  longestHold?: { seconds: number; date: number };
  /** Længste distance (distanceøvelser) */
  longestDistance?: { meters: number; seconds: number; date: number };
  /** Datoen for den nyeste af rækkens rekorder */
  latest: number;
}

/**
 * Alle dine rekorder samlet (#162): én række pr. øvelse med udførte arbejdssæt
 * (opvarmning tæller aldrig), nyeste rekord først. Valgfrit filter på muskelgruppe.
 */
export function recordsWall(state: AppState, muscle?: Muscle): RecordsWallRow[] {
  state = loadedState(state);
  const rows: RecordsWallRow[] = [];
  for (const ex of state.exercises) {
    if (muscle && ex.muscle !== muscle) continue;
    const kind = exerciseKind(state, ex.id);
    const sets = historySets(state.history, ex.id, kind);
    if (!sets.length) continue;
    const r = recordsFrom(sets);
    const row: RecordsWallRow = { exerciseId: ex.id, name: ex.name, muscle: ex.muscle, kind, latest: 0 };
    if (kind === 'reps') {
      if (r.heaviest) row.heaviest = { weight: r.heaviest.weight, reps: r.heaviest.reps, date: r.heaviest.date };
      if (r.best1RM) row.best1RM = { value: r.best1RM.value, weight: r.best1RM.weight, reps: r.best1RM.reps, date: r.best1RM.date };
      for (const s of sets) {
        const volume = s.weight * s.reps;
        if (volume > 0 && (!row.bestVolume || volume > row.bestVolume.volume)) row.bestVolume = { volume, weight: s.weight, reps: s.reps, date: s.date };
        if (s.reps > 0 && (!row.mostReps || s.reps > row.mostReps.reps)) row.mostReps = { reps: s.reps, weight: s.weight, date: s.date };
      }
    }
    if (r.longestHold) row.longestHold = r.longestHold;
    if (r.longestDistance) row.longestDistance = r.longestDistance;
    const dates = [row.heaviest, row.best1RM, row.bestVolume, row.mostReps, row.longestHold, row.longestDistance].map((x) => x?.date ?? 0);
    row.latest = Math.max(...dates);
    rows.push(row);
  }
  return rows.sort((a, b) => b.latest - a.latest || a.name.localeCompare(b.name, 'da'));
}

/** Træninger i en kalendermåned (0 = januar) */
export function workoutsInMonth(state: AppState, year: number, month: number): Workout[] {
  const start = new Date(year, month, 1).getTime();
  const end = new Date(year, month + 1, 1).getTime();
  return state.history.filter((w) => w.startedAt >= start && w.startedAt < end);
}

/** Antal rekorder sat i indeværende kalendermåned (#162) – samme optælling som 🏆 under træningen */
export function newRecordsInMonth(state: AppState, now: number): number {
  const d = new Date(now);
  return recordsInMonth(state, d.getFullYear(), d.getMonth());
}

export function recordsInMonth(state: AppState, year: number, month: number): number {
  return workoutsInMonth(state, year, month).reduce((n, w) => n + recordCount(workoutRecords(state, w.id)), 0);
}

/* ---------- Rekorddage (#666) ---------- */

/**
 * Dage i en kalendermåned (0 = januar) med nye personlige rekorder: dag i måneden → antal rekorder
 * den dag. Samme regler som 🏆 på træningsoversigten (opvarmning og drop-sæt tæller aldrig).
 * Flere træninger samme dag lægges sammen. Dage uden rekorder er ikke med.
 */
export function recordDays(state: AppState, year: number, month: number): Record<number, number> {
  const out: Record<number, number> = {};
  for (const w of workoutsInMonth(state, year, month)) {
    const n = recordCount(workoutRecords(state, w.id));
    if (!n) continue;
    const day = new Date(w.startedAt).getDate();
    out[day] = (out[day] ?? 0) + n;
  }
  return out;
}

/** Antal dage med mindst én ny rekord i en kalendermåned (#666) */
export function recordDayCount(days: Record<number, number>): number {
  return Object.keys(days).length;
}
