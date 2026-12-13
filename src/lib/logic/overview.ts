// Training summary for the OverView screen (#1089). Served by the backend as GET /overview,
// so it must only import logic that also runs in Node (no storage, no import.meta.env).

import type { AppState, Workout } from '../types';
import { startOfWeek, weekStreak } from './calendar';
import { workoutVolume } from './core';
import { recordsWall } from './records';
import { exerciseHistory } from './stats';

export const OVERVIEW_VERSION = 1;

export interface OverviewV1 {
  version: 1;
  generatedAt: string;
  week: { workouts: number; goal: number; volumeKg: number; minutes: number };
  streakWeeks: number;
  lastWorkout: { date: string; title: string; minutes: number; volumeKg: number } | null;
  keyLifts: { name: string; e1rmKg: number; change4wKg: number | null }[];
  recentRecords: { exercise: string; kg: number; reps: number; date: string }[];
}

const WEEK_MS = 7 * 86_400_000;
const RECENT_RECORDS = 3;
const round1 = (n: number) => Math.round(n * 10) / 10;
const pad = (n: number) => String(n).padStart(2, '0');

/** Local date as "YYYY-MM-DD" */
export function localDate(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Training time in whole minutes, without pauses */
function minutesOf(w: Workout): number {
  const end = w.finishedAt ?? w.startedAt;
  return Math.max(0, Math.round((end - w.startedAt - (w.pausedMs ?? 0)) / 60_000));
}

const bestBetween = (entries: { date: number; best1RM: number }[], from: number, to: number) =>
  Math.max(0, ...entries.filter((e) => e.date > from && e.date <= to).map((e) => e.best1RM));

/** Same numbers as the key lift cards on the start screen: best estimate over 8 weeks and change vs. 4 weeks ago */
function keyLift(state: AppState, exerciseId: string, now: number): OverviewV1['keyLifts'][number] | null {
  const ex = state.exercises.find((e) => e.id === exerciseId);
  if (!ex) return null;
  const entries = exerciseHistory(state.history, exerciseId, state).filter((e) => e.best1RM > 0 && e.date <= now);
  const estimate = bestBetween(entries, now - 8 * WEEK_MS, now);
  if (estimate <= 0) return null;
  const then = now - 4 * WEEK_MS;
  const before = bestBetween(entries, then - 8 * WEEK_MS, then);
  return { name: ex.name, e1rmKg: round1(estimate), change4wKg: before > 0 ? round1(estimate - before) : null };
}

/**
 * Makes a state read from the database safe to summarise: anything that isn't a list of workouts
 * or exercises is treated as empty, so odd or very old data never crashes the endpoint.
 */
export function overviewState(raw: unknown): AppState {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<AppState>;
  const list = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
  const history = list<Workout>(s.history).filter(
    (w) => w && typeof w === 'object' && Number.isFinite(w.startedAt) && Array.isArray(w.exercises),
  );
  return {
    ...(s as AppState),
    history,
    exercises: list(s.exercises),
    activities: list(s.activities),
    breaks: list(s.breaks),
    bodyLog: list(s.bodyLog),
    keyLifts: list<string>(s.keyLifts),
    active: null,
    weeklyGoal: Number.isFinite(s.weeklyGoal) ? (s.weeklyGoal as number) : 0,
  };
}

/** The summary the OverView screen shows (response of GET /overview, version 1) */
export function buildOverview(state: AppState, now: number): OverviewV1 {
  const history = [...state.history].sort((a, b) => a.startedAt - b.startedAt);
  const weekStart = startOfWeek(now);
  const thisWeek = history.filter((w) => w.startedAt >= weekStart && w.startedAt <= now);
  const last = history[history.length - 1];

  const recentRecords = recordsWall(state)
    .filter((r) => r.heaviest && r.heaviest.weight > 0)
    .map((r) => ({ exercise: r.name, kg: r.heaviest!.weight, reps: r.heaviest!.reps, at: r.heaviest!.date }))
    .sort((a, b) => b.at - a.at)
    .slice(0, RECENT_RECORDS)
    .map(({ at, ...r }) => ({ ...r, date: localDate(at) }));

  return {
    version: OVERVIEW_VERSION,
    generatedAt: new Date(now).toISOString(),
    week: {
      workouts: thisWeek.length,
      goal: state.weeklyGoal,
      volumeKg: Math.round(thisWeek.reduce((n, w) => n + workoutVolume(w), 0)),
      minutes: thisWeek.reduce((n, w) => n + minutesOf(w), 0),
    },
    streakWeeks: state.weeklyGoal > 0 ? weekStreak(state, state.weeklyGoal, now).weeks : 0,
    lastWorkout: last
      ? { date: localDate(last.startedAt), title: last.name, minutes: minutesOf(last), volumeKg: Math.round(workoutVolume(last)) }
      : null,
    keyLifts: (state.keyLifts ?? []).map((id) => keyLift(state, id, now)).filter((k) => k !== null),
    recentRecords,
  };
}
