import type { AppState, SetEntry, Workout } from '../types';
import { estimate1RM, isTimedSet, isWorkSet, num, setVolume, totalReps } from './core';
import { withLoads } from './milestones';
import { workoutDuration } from './reducer';

/** Retning for en forskel (#588) */
export type Trend = 'up' | 'down' | 'same';

type CompareState = Pick<AppState, 'history' | 'exercises' | 'bodyLog' | 'bodyWeight'>;

const trend = (a: number, b: number): Trend => (a > b ? 'up' : a < b ? 'down' : 'same');
/** Ændring i % fra `before` til `after`, rundet. null, når der ikke er noget at sammenligne med (0 før). */
const pctChange = (after: number, before: number): number | null => (before > 0 ? Math.round(((after - before) / before) * 100) : null);
const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Træningen, en afsluttet træning sammenlignes med som standard (#588): den forrige afsluttede træning fra samme
 * skabelon – eller med samme navn, når træningen ikke er startet fra en skabelon. null, hvis der ikke er nogen.
 */
export function defaultCompareWorkout(state: Pick<AppState, 'history'>, workoutId: string): Workout | null {
  const w = state.history.find((x) => x.id === workoutId);
  if (!w) return null;
  const same = (x: Workout) =>
    w.templateId ? x.templateId === w.templateId : !x.templateId && x.name.trim().toLowerCase() === w.name.trim().toLowerCase();
  return (
    state.history
      .filter((x) => x.id !== w.id && x.finishedAt && x.startedAt < w.startedAt && same(x))
      .sort((a, b) => b.startedAt - a.startedAt)[0] ?? null
  );
}

/** Tal for én øvelse i én træning (#588). Vægte i kg. */
export interface ExerciseNumbers {
  sets: number;
  /** Tungeste arbejdssæt (vægt × reps). null = ingen sæt med vægt × reps. */
  best: { weight: number; reps: number } | null;
  volume: number;
  e1rm: number;
}

export interface ExerciseComparison {
  exerciseId: string;
  a: ExerciseNumbers;
  b: ExerciseNumbers;
  sets: Trend;
  best: Trend;
  volume: Trend;
  e1rm: Trend;
}

export interface WorkoutTotals {
  durationMs: number;
  sets: number;
  volume: number;
}

export interface WorkoutComparison {
  a: WorkoutTotals;
  b: WorkoutTotals;
  /** Ændring i % fra b til a. null = b er 0. */
  change: { durationMs: number | null; sets: number | null; volume: number | null };
  /** Øvelser i begge træninger, i rækkefølgen fra a */
  exercises: ExerciseComparison[];
  /** Øvelses-id'er kun i a / kun i b */
  onlyA: string[];
  onlyB: string[];
}

function exerciseNumbers(sets: SetEntry[]): ExerciseNumbers {
  const work = sets.filter(isWorkSet);
  let best: ExerciseNumbers['best'] = null;
  let e1rm = 0;
  for (const s of work) {
    if (isTimedSet(s)) continue;
    const weight = num(s.weight);
    const reps = totalReps(s);
    if (reps <= 0) continue;
    if (!best || weight > best.weight || (weight === best.weight && reps > best.reps)) best = { weight, reps };
    e1rm = Math.max(e1rm, estimate1RM(weight, reps));
  }
  return { sets: work.length, best, volume: round1(work.reduce((n, s) => n + setVolume(s), 0)), e1rm };
}

/** Samler alle sæt pr. øvelse – en øvelse kan stå flere gange i samme træning */
function setsByExercise(w: Workout): Map<string, SetEntry[]> {
  const map = new Map<string, SetEntry[]>();
  for (const we of w.exercises) map.set(we.exerciseId, [...(map.get(we.exerciseId) ?? []), ...we.sets]);
  return map;
}

const bestTrend = (a: ExerciseNumbers['best'], b: ExerciseNumbers['best']): Trend => {
  if (!a || !b) return a ? 'up' : b ? 'down' : 'same';
  return a.weight !== b.weight ? trend(a.weight, b.weight) : trend(a.reps, b.reps);
};

/**
 * Sammenligner træning `a` med træning `b` (#588): totaler med ændring i % og én række pr. fælles øvelse.
 * Opvarmning tæller ikke med; kropsvægtsøvelser regnes med kropsvægt som resten af appen. Alt i kg.
 */
export function compareWorkouts(state: CompareState, a: Workout, b: Workout): WorkoutComparison {
  const la = withLoads(state, a);
  const lb = withLoads(state, b);
  const ma = setsByExercise(la);
  const mb = setsByExercise(lb);
  const totals = (w: Workout, m: Map<string, SetEntry[]>): WorkoutTotals => {
    const nums = [...m.values()].map(exerciseNumbers);
    return {
      durationMs: workoutDuration(w, w.finishedAt ?? w.startedAt),
      sets: nums.reduce((n, x) => n + x.sets, 0),
      volume: round1(nums.reduce((n, x) => n + x.volume, 0)),
    };
  };
  const ta = totals(la, ma);
  const tb = totals(lb, mb);
  const exercises: ExerciseComparison[] = [];
  for (const [id, sets] of ma) {
    const other = mb.get(id);
    if (!other) continue;
    const xa = exerciseNumbers(sets);
    const xb = exerciseNumbers(other);
    exercises.push({
      exerciseId: id,
      a: xa,
      b: xb,
      sets: trend(xa.sets, xb.sets),
      best: bestTrend(xa.best, xb.best),
      volume: trend(xa.volume, xb.volume),
      e1rm: trend(xa.e1rm, xb.e1rm),
    });
  }
  return {
    a: ta,
    b: tb,
    change: {
      durationMs: pctChange(ta.durationMs, tb.durationMs),
      sets: pctChange(ta.sets, tb.sets),
      volume: pctChange(ta.volume, tb.volume),
    },
    exercises,
    onlyA: [...ma.keys()].filter((id) => !mb.has(id)),
    onlyB: [...mb.keys()].filter((id) => !ma.has(id)),
  };
}

/** Ændring i % som tekst (#589), fx "+12 %", "−5 %" eller "±0 %". Tom tekst, når der ikke er noget at sammenligne med. */
export function changeText(pct: number | null): string {
  if (pct === null) return '';
  if (pct === 0) return '±0 %';
  return `${pct > 0 ? '+' : '−'}${Math.abs(pct)} %`;
}

/**
 * Træninger, en træning kan sammenlignes med (#590): alle andre afsluttede træninger – først dem fra samme skabelon
 * (eller med samme navn uden skabelon), så resten. Nyeste først i hver gruppe.
 */
export function compareCandidates(state: Pick<AppState, 'history'>, workoutId: string): Workout[] {
  const w = state.history.find((x) => x.id === workoutId);
  if (!w) return [];
  const same = (x: Workout) =>
    w.templateId ? x.templateId === w.templateId : !x.templateId && x.name.trim().toLowerCase() === w.name.trim().toLowerCase();
  const others = state.history.filter((x) => x.id !== w.id && x.finishedAt).sort((a, b) => b.startedAt - a.startedAt);
  return [...others.filter(same), ...others.filter((x) => !same(x))];
}
