// Quick peek (#620): the last sessions, best set and 1RM trend for one exercise – shown from the workout.

import type { AppState, SetEntry, WeightUnit } from '../types';
import { estimate1RM, exerciseKind, isMainSet, isWorkSet, num } from './core';
import { formatSet, toDisplay } from './format';
import { isBodyweight } from './milestones';

export interface PeekSession {
  workoutId: string;
  date: number;
  /** Arbejdssættene som tekst, fx "80 kg × 8, 80 kg × 7" (opvarmning udeladt) */
  sets: string;
}

export interface PeekBest {
  workoutId: string;
  date: number;
  /** Sættet som tekst, fx "100 kg × 5" */
  set: string;
}

export interface ExercisePeek {
  /** De seneste 3 træninger med øvelsen, nyeste først */
  sessions: PeekSession[];
  /** Bedste sæt nogensinde – null hvis øvelsen aldrig er lavet */
  best: PeekBest | null;
  /** Estimeret 1RM (i den valgte enhed) for det bedste sæt pr. træning, højst 8, ældste først. Tom for tids-/distanceøvelser. */
  trend: number[];
}

export const PEEK_SESSIONS = 3;
export const PEEK_TREND = 8;

/** Point for et sæt: estimeret 1RM for vægt × reps, ellers meter, sekunder eller reps */
function setScore(s: SetEntry, kind: 'reps' | 'time' | 'distance'): number {
  if (kind === 'distance') return num(s.meters ?? '');
  if (kind === 'time') return num(s.seconds ?? '');
  return estimate1RM(num(s.weight), num(s.reps)) || num(s.reps);
}

/** Alt til "kig"-arket for en øvelse (#620) – kun fra afsluttede træninger; den aktive træning tæller ikke */
export function exercisePeek(
  state: Pick<AppState, 'history' | 'exercises'>,
  exerciseId: string,
  unit: WeightUnit = 'kg',
): ExercisePeek {
  const kind = exerciseKind(state, exerciseId);
  const bw = isBodyweight(state, exerciseId);
  const workouts = [...state.history].sort((a, b) => b.startedAt - a.startedAt);
  const sessions: PeekSession[] = [];
  const trend: number[] = [];
  let best: (PeekBest & { score: number }) | null = null;
  for (const w of workouts) {
    const sets = w.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets.filter(isWorkSet));
    if (!sets.length) continue;
    if (sessions.length < PEEK_SESSIONS) {
      sessions.push({ workoutId: w.id, date: w.startedAt, sets: sets.map((s) => formatSet(s, bw, unit)).join(', ') });
    }
    let sessionBest = 0;
    for (const s of sets.filter(isMainSet)) {
      const score = setScore(s, kind);
      // Ved lige point vinder det ældste sæt – det var der først
      if (score > 0 && (!best || score >= best.score)) best = { workoutId: w.id, date: w.startedAt, set: formatSet(s, bw, unit), score };
      if (kind === 'reps') sessionBest = Math.max(sessionBest, estimate1RM(num(s.weight), num(s.reps)));
    }
    if (kind === 'reps' && sessionBest > 0 && trend.length < PEEK_TREND) trend.unshift(Math.round(toDisplay(sessionBest, unit) * 10) / 10);
  }
  return { sessions, best: best && { workoutId: best.workoutId, date: best.date, set: best.set }, trend };
}
