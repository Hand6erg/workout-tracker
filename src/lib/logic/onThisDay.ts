// On this day (#672): the workout from one year or one month ago, and how its main lift compares with now.

import type { AppState, SetEntry, WeightUnit, Workout } from '../types';
import { estimate1RM, exerciseKind, isMainSet, num } from './core';
import { displayNumber, toDisplay } from './format';
import { startOfDay } from './calendar';
import { isBodyweight } from './milestones';

const DAY = 86_400_000;
/** "I dag" = det bedste sæt i så mange dage tilbage */
export const ON_THIS_DAY_RECENT_DAYS = 28;
/** En træning tæller som "på denne dag", hvis den ligger højst så mange dage fra datoen */
export const ON_THIS_DAY_SLACK_DAYS = 1;

export type OnThisDayAgo = 'year' | 'month';

/** Et sæt i sammenligningen: vægt i kg (0 for kropsvægt) og reps */
export interface OnThisDaySet {
  weight: number;
  reps: number;
}

export interface OnThisDayMatch {
  workoutId: string;
  name: string;
  /** Starttidspunktet for den gamle træning */
  date: number;
  ago: OnThisDayAgo;
  /** Hovedløftet i den gamle træning */
  exerciseId: string;
  /** Kropsvægtsøvelse: sammenlignes på reps i stedet for kg */
  bodyweight: boolean;
  /** Det bedste sæt dengang */
  old: OnThisDaySet;
  /** Det bedste sæt af samme øvelse de seneste 4 uger (null = ikke lavet for nylig) */
  recent: OnThisDaySet | null;
  /** Forskel i kg (eller reps for kropsvægt); null uden et nyligt sæt */
  diff: number | null;
}

/** Samme dato en måned eller et år før (den 31. → sidste dag i en kortere måned) */
function sameDateBefore(now: number, ago: OnThisDayAgo): number {
  const d = new Date(startOfDay(now));
  const day = d.getDate();
  d.setDate(1);
  if (ago === 'year') d.setFullYear(d.getFullYear() - 1);
  else d.setMonth(d.getMonth() - 1);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return d.getTime();
}

/** Hele dage mellem to datoer (også hen over sommertid) */
function daysBetween(a: number, b: number): number {
  return Math.round((startOfDay(a) - startOfDay(b)) / DAY);
}

/** Point for et sæt: estimeret 1RM for vægtøvelser, reps for kropsvægtsøvelser */
function score(s: OnThisDaySet, bodyweight: boolean): number {
  return bodyweight ? s.reps : estimate1RM(s.weight, s.reps);
}

function toSet(s: SetEntry, bodyweight: boolean): OnThisDaySet {
  return { weight: bodyweight ? 0 : num(s.weight), reps: num(s.reps) };
}

/** Bedste udførte hovedsæt (ikke opvarmning/drop) af øvelsen i træningerne */
function bestSet(workouts: Workout[], exerciseId: string, bodyweight: boolean): OnThisDaySet | null {
  let best: OnThisDaySet | null = null;
  for (const w of workouts) {
    for (const we of w.exercises) {
      if (we.exerciseId !== exerciseId) continue;
      for (const s of we.sets) {
        if (!isMainSet(s)) continue;
        const set = toSet(s, bodyweight);
        const sc = score(set, bodyweight);
        if (sc > 0 && (!best || sc > score(best, bodyweight))) best = set;
      }
    }
  }
  return best;
}

/**
 * Hovedløftet i en træning: øvelsen med det tungeste arbejdssæt målt på estimeret 1RM.
 * Kropsvægtsøvelser (målt på reps) bruges kun, hvis der ingen vægtøvelser er. Tids- og distanceøvelser tæller ikke.
 */
function mainLift(state: Pick<AppState, 'exercises'>, w: Workout): { exerciseId: string; bodyweight: boolean; set: OnThisDaySet } | null {
  let weighted: { exerciseId: string; set: OnThisDaySet; sc: number } | null = null;
  let bw: { exerciseId: string; set: OnThisDaySet; sc: number } | null = null;
  for (const we of w.exercises) {
    if (exerciseKind(state, we.exerciseId) !== 'reps') continue;
    const isBw = isBodyweight(state, we.exerciseId);
    const set = bestSet([{ ...w, exercises: [we] }], we.exerciseId, isBw);
    if (!set) continue;
    const sc = score(set, isBw);
    if (isBw) {
      if (!bw || sc > bw.sc) bw = { exerciseId: we.exerciseId, set, sc };
    } else if (!weighted || sc > weighted.sc) weighted = { exerciseId: we.exerciseId, set, sc };
  }
  if (weighted) return { exerciseId: weighted.exerciseId, bodyweight: false, set: weighted.set };
  if (bw) return { exerciseId: bw.exerciseId, bodyweight: true, set: bw.set };
  return null;
}

/**
 * "På denne dag" (#672): en afsluttet træning fra for et år eller en måned siden (samme dato ±1 dag).
 * Et år siden vinder over en måned siden; ved flere vinder den nærmeste dato (så den seneste).
 * Træninger uden et sammenligneligt arbejdssæt (fx kun opvarmning) og den skjulte træning springes over.
 */
export function onThisDay(
  state: Pick<AppState, 'history' | 'exercises'> & Partial<Pick<AppState, 'onThisDayHidden'>>,
  now: number,
): OnThisDayMatch | null {
  const hidden = state.onThisDayHidden ?? null;
  for (const ago of ['year', 'month'] as const) {
    const target = sameDateBefore(now, ago);
    const candidates = state.history
      .filter((w) => w.finishedAt && w.id !== hidden && Math.abs(daysBetween(w.startedAt, target)) <= ON_THIS_DAY_SLACK_DAYS)
      .map((w) => ({ w, lift: mainLift(state, w), off: Math.abs(daysBetween(w.startedAt, target)) }))
      .filter((c) => c.lift)
      .sort((a, b) => a.off - b.off || b.w.startedAt - a.w.startedAt);
    const hit = candidates[0];
    if (!hit || !hit.lift) continue;
    const { w, lift } = hit;
    const since = now - ON_THIS_DAY_RECENT_DAYS * DAY;
    const recentWorkouts = state.history.filter((x) => x.finishedAt && x.startedAt >= since && x.startedAt <= now);
    const recent = bestSet(recentWorkouts, lift.exerciseId, lift.bodyweight);
    const diff = recent ? (lift.bodyweight ? recent.reps - lift.set.reps : Math.round((recent.weight - lift.set.weight) * 10) / 10) : null;
    return {
      workoutId: w.id,
      name: w.name,
      date: w.startedAt,
      ago,
      exerciseId: lift.exerciseId,
      bodyweight: lift.bodyweight,
      old: lift.set,
      recent,
      diff,
    };
  }
  return null;
}

function setText(s: OnThisDaySet, bodyweight: boolean, unit: WeightUnit): string {
  return bodyweight ? `${displayNumber(s.reps)} reps` : `${displayNumber(toDisplay(s.weight, unit))}×${displayNumber(s.reps)}`;
}

function diffText(m: OnThisDayMatch, unit: WeightUnit): string {
  const d = m.diff ?? 0;
  const amount = m.bodyweight ? `${displayNumber(Math.abs(d))} reps` : `${displayNumber(toDisplay(Math.abs(d), unit))} ${unit}`;
  if (d === 0) return m.bodyweight ? 'samme antal' : 'samme vægt';
  return `${d > 0 ? '+' : '−'}${amount}`;
}

/** Fx "For et år siden: Squat 80×5 – i dag 110×5 (+30 kg)" */
export function onThisDayText(m: OnThisDayMatch, exerciseName: string, unit: WeightUnit = 'kg'): string {
  const when = m.ago === 'year' ? 'For et år siden' : 'For en måned siden';
  const then = `${when}: ${exerciseName} ${setText(m.old, m.bodyweight, unit)}`;
  if (!m.recent) return then;
  return `${then} – i dag ${setText(m.recent, m.bodyweight, unit)} (${diffText(m, unit)})`;
}

/** Renser det skjulte "På denne dag"-id fra gemte data (mangler før #672 = null) */
export function cleanOnThisDayHidden(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null;
}
