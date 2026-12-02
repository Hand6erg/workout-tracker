// Muscle distribution, weekly set targets and recovery.

import { MUSCLES } from '../types';
import type { AppState, Muscle } from '../types';
import { isWorkSet, setVolume } from './core';
import { DAY_MS, startOfWeek } from './calendar';
import { loadedState } from './milestones';

export interface MuscleShare {
  muscle: Muscle;
  sets: number;
  volume: number;
}

/** Udførte sæt og volumen pr. muskelgruppe for træninger fra `sinceMs` (0 = alt) */
export function muscleDistribution(state: AppState, sinceMs: number): MuscleShare[] {
  state = loadedState(state);
  const muscleOf = new Map(state.exercises.map((e) => [e.id, e.muscle]));
  const out = new Map<Muscle, MuscleShare>(MUSCLES.map((m) => [m, { muscle: m, sets: 0, volume: 0 }]));
  for (const w of state.history) {
    if (w.startedAt < sinceMs) continue;
    for (const we of w.exercises) {
      const share = out.get(muscleOf.get(we.exerciseId) as Muscle);
      if (!share) continue;
      for (const s of we.sets) {
        if (!isWorkSet(s)) continue;
        share.sets++;
        share.volume += setVolume(s);
      }
    }
  }
  return [...out.values()];
}

/* ---------- Ugentlige sætmål pr. muskelgruppe (#300) ---------- */

export const DEFAULT_SET_TARGETS: Record<Muscle, number> = { Bryst: 12, Ryg: 14, Ben: 12, Skuldre: 10, Arme: 10, Mave: 8 };
export const SET_TARGET_MIN = 1;
export const SET_TARGET_MAX = 40;

/** Et gyldigt mål (1–40, hele sæt) eller null (slået fra) */
export function clampSetTarget(v: number | null | undefined): number | null {
  if (v === null) return null;
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  return Math.min(SET_TARGET_MAX, Math.max(SET_TARGET_MIN, Math.round(v)));
}

/** Målene for alle muskelgrupper; manglende eller ugyldige værdier får standardmålet */
export function setTargetsOf(state: Partial<Pick<AppState, 'setTargets'>>): Record<Muscle, number | null> {
  const saved = (state.setTargets && typeof state.setTargets === 'object' ? state.setTargets : {}) as Partial<Record<Muscle, unknown>>;
  const out = {} as Record<Muscle, number | null>;
  for (const m of MUSCLES) {
    const v = saved[m];
    out[m] = v === null ? null : typeof v === 'number' && Number.isFinite(v) ? clampSetTarget(v) : DEFAULT_SET_TARGETS[m];
  }
  return out;
}

export interface WeeklySetRow {
  muscle: Muscle;
  /** Udførte arbejdssæt i denne uge (mandag–søndag), inkl. den aktive træning */
  done: number;
  target: number | null;
  reached: boolean;
}

/** Ugens arbejdssæt pr. muskelgruppe mod målet. Opvarmning tæller aldrig; den aktive træning tæller med. */
export function weeklySetProgress(state: AppState, now: number): WeeklySetRow[] {
  const from = startOfWeek(now);
  // Næste mandag (tirsdag i næste uge → ugens start), så sommertid ikke flytter grænsen
  const nextMonday = startOfWeek(from + 8 * DAY_MS);
  const muscleOf = new Map(state.exercises.map((e) => [e.id, e.muscle]));
  const counts = new Map<Muscle, number>(MUSCLES.map((m) => [m, 0]));
  const workouts = state.active ? [...state.history, state.active] : state.history;
  for (const w of workouts) {
    if (w.startedAt < from || w.startedAt >= nextMonday) continue;
    for (const we of w.exercises) {
      const m = muscleOf.get(we.exerciseId);
      if (!m || !counts.has(m)) continue;
      counts.set(m, counts.get(m)! + we.sets.filter(isWorkSet).length);
    }
  }
  const targets = setTargetsOf(state);
  return MUSCLES.map((m) => {
    const done = counts.get(m) ?? 0;
    const target = targets[m];
    return { muscle: m, done, target, reached: target !== null && done >= target };
  });
}

/* ---------- Restitution pr. muskelgruppe (#286) ---------- */

export type RecoveryStatus = 'rested' | 'recent' | 'hard';

export interface MuscleRecovery {
  muscle: Muscle;
  /** Starttidspunkt for den seneste afsluttede træning med et udført arbejdssæt for musklen (null = aldrig) */
  lastTrainedAt: number | null;
  /** Hele kalenderdage siden (0 = i dag, null = aldrig) */
  daysSince: number | null;
  /** Udførte arbejdssæt de sidste 7 dage */
  hardSets7d: number;
  lastWorkoutId: string | null;
  status: RecoveryStatus;
}

const HOUR = 3_600_000;
/** Så mange arbejdssæt inden for 48 timer = hårdt trænet */
export const RECOVERY_HARD_SETS = 6;

export function dayStart(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Hele kalenderdage mellem to tidspunkter (lokal tid) */
function calendarDaysBetween(from: number, to: number): number {
  return Math.round((dayStart(to) - dayStart(from)) / 86_400_000);
}

/** Hvor hvilet er hver muskelgruppe? Udregnes fra historikken – intet gemmes. */
export function muscleRecovery(state: Pick<AppState, 'history' | 'exercises'>, now: number): MuscleRecovery[] {
  const muscleOf = new Map(state.exercises.map((e) => [e.id, e.muscle]));
  const rows = new Map<Muscle, MuscleRecovery & { sets48h: number }>(
    MUSCLES.map((m) => [
      m,
      { muscle: m, lastTrainedAt: null, daysSince: null, hardSets7d: 0, lastWorkoutId: null, status: 'rested', sets48h: 0 },
    ]),
  );
  for (const w of state.history) {
    if (!w.finishedAt || w.startedAt > now) continue;
    for (const we of w.exercises) {
      const row = rows.get(muscleOf.get(we.exerciseId) as Muscle);
      if (!row) continue;
      const sets = we.sets.filter(isWorkSet).length;
      if (!sets) continue;
      if (row.lastTrainedAt === null || w.startedAt > row.lastTrainedAt) {
        row.lastTrainedAt = w.startedAt;
        row.lastWorkoutId = w.id;
      }
      if (now - w.startedAt <= 7 * 24 * HOUR) row.hardSets7d += sets;
      if (now - w.startedAt <= 48 * HOUR) row.sets48h += sets;
    }
  }
  return [...rows.values()].map(({ sets48h, ...row }) => {
    if (row.lastTrainedAt === null) return row;
    const status: RecoveryStatus =
      sets48h >= RECOVERY_HARD_SETS ? 'hard' : now - row.lastTrainedAt <= 72 * HOUR ? 'recent' : 'rested';
    return { ...row, daysSince: calendarDaysBetween(row.lastTrainedAt, now), status };
  });
}

/** Træner skabelonen mest muskler, der er hvilede? (over halvdelen af de planlagte sæt) */
export function templateReady(state: Pick<AppState, 'history' | 'exercises' | 'templates'>, templateId: string, now: number): boolean {
  const t = state.templates.find((x) => x.id === templateId);
  if (!t) return false;
  const status = new Map(muscleRecovery(state, now).map((r) => [r.muscle, r.status]));
  const muscleOf = new Map(state.exercises.map((e) => [e.id, e.muscle]));
  let total = 0;
  let rested = 0;
  for (const te of t.exercises) {
    total += te.sets;
    const m = muscleOf.get(te.exerciseId);
    if (m && status.get(m) === 'rested') rested += te.sets;
  }
  return total > 0 && rested * 2 > total;
}
