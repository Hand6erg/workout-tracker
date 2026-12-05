// Forgot to finish (#526): spot a workout left running long after the last set, and finished workouts that ran far too long.

import type { Workout } from '../types';

/** Minutes after the last ticked-off set before a running workout counts as forgotten */
export const FORGOT_AFTER_MIN = 60;
/** Hours after the start before a workout with no ticked-off sets counts as forgotten */
export const FORGOT_EMPTY_AFTER_H = 3;

export interface EndSuggestion {
  /** When the last set was ticked off (ms), or null when no set has a time */
  lastSetAt: number | null;
  /** Suggested end time: the last set + 1 minute, never before the start */
  endAt: number;
}

/** Time of the last ticked-off set (ms), or null. Times before the start are ignored. */
export function lastSetAt(w: Workout): number | null {
  let last: number | null = null;
  for (const e of w.exercises)
    for (const s of e.sets)
      if (s.done && typeof s.doneAt === 'number' && Number.isFinite(s.doneAt) && s.doneAt >= w.startedAt && (last === null || s.doneAt > last))
        last = s.doneAt;
  return last;
}

function suggestedEnd(w: Workout, last: number | null): number {
  return Math.max(w.startedAt, (last ?? w.startedAt) + 60_000);
}

/**
 * Does the running workout look forgotten? Not when it is paused. Forgotten = more than 60 min since the last
 * ticked-off set (or 3 h since the start when no set has been ticked off), counted from "Fortsæt træningen" if that came later.
 */
export function forgottenWorkout(w: Workout | null | undefined, now: number): EndSuggestion | null {
  if (!w || w.finishedAt || w.pausedAt) return null;
  const last = lastSetAt(w);
  const kept = typeof w.keptGoingAt === 'number' ? w.keptGoingAt : 0;
  const anchor = Math.max(last ?? w.startedAt, kept);
  const limit = last === null && kept <= w.startedAt ? FORGOT_EMPTY_AFTER_H * 3_600_000 : FORGOT_AFTER_MIN * 60_000;
  if (now - anchor <= limit) return null;
  return { lastSetAt: last, endAt: Math.min(now, suggestedEnd(w, last)) };
}

/** "Fortsæt træningen": don't ask again until 60 more minutes pass without a new set */
export function keepWorkoutGoing(w: Workout, now: number): Workout {
  return { ...w, keptGoingAt: now };
}

/** A finished workout that looks far too long: it ended more than 60 min after its last set. Old data without set times → null. */
export function overlongWorkout(w: Workout): EndSuggestion | null {
  if (!w.finishedAt) return null;
  const last = lastSetAt(w);
  if (last === null) return null;
  const endAt = suggestedEnd(w, last);
  if (w.finishedAt - last <= FORGOT_AFTER_MIN * 60_000 || endAt >= w.finishedAt) return null;
  return { lastSetAt: last, endAt };
}

/** The finished workouts that look far too long, newest first */
export function overlongWorkouts(history: Workout[]): { workout: Workout; suggestion: EndSuggestion }[] {
  return history.flatMap((workout) => {
    const suggestion = overlongWorkout(workout);
    return suggestion ? [{ workout, suggestion }] : [];
  });
}

/** Sets a finished workout's end to the suggested one (pause time can't exceed the new length). Stamped as an edit for sync. */
export function fixWorkoutEnd(w: Workout, now: number): Workout {
  const s = overlongWorkout(w);
  if (!s) return w;
  const span = s.endAt - w.startedAt;
  return {
    ...w,
    finishedAt: s.endAt,
    ...(w.pausedMs !== undefined ? { pausedMs: Math.min(w.pausedMs, span) } : {}),
    updatedAt: now,
  };
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** A time of day as "18:42" (local time) */
export function clockOfDay(t: number): string {
  const d = new Date(t);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/**
 * "Ret sluttid" (#527): turns "18:43" into an end time for a workout. Uses the start's day, or the next day when
 * the time lies before the start (a workout past midnight). Invalid text → null.
 */
export function endAtFromClock(startedAt: number, text: string): number | null {
  const m = /^\s*(\d{1,2})[:.](\d{2})\s*$/.exec(text);
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 23 || mi > 59) return null;
  const d = new Date(startedAt);
  let t = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, mi).getTime();
  if (t < startedAt - 60_000) t = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, h, mi).getTime();
  return t;
}

/** A length as words for the "Varede den virkelig …?" hint (#528): "9 t", "1 t 40 min", "50 min" */
export function durationWords(ms: number): string {
  const total = Math.max(0, Math.round(ms / 60_000));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return `${m} min`;
  return m ? `${h} t ${m} min` : `${h} t`;
}
