// Progression hints and RPE.

import type { AppState, Equipment, SetEntry, WorkoutExercise } from '../types';
import { exerciseKind, num } from './core';
import { previousSetsOfVariation } from './format';
import { validRepRange } from './reducer';
import { weightStep } from './weightStep';

/* ---------- Forslag til progression ---------- */

export interface ProgressionHint {
  /** Sidste gang: antal arbejdssæt, reps i første sæt og tungeste vægt */
  last: { sets: number; reps: number; weight: number; repsList: number[] };
  /** Forslag til i dag */
  next: { weight: number; reps: number };
  /** true hvis forslaget er et skridt op */
  increase: boolean;
  /** Kropsvægtsøvelse (#209): vægten er ekstra vægt (+) eller assistance (−) oven på kropsvægten */
  bodyweight?: boolean;
  /** RPE på sidste gangs tungeste sæt, når den ændrede forslaget (#237) */
  rpe?: number;
  /** Dobbelt progression (#259): rep-intervallet og om alle sæt sidst nåede toppen */
  range?: { min: number; max: number; topReached: boolean };
  /** Tids- og distanceøvelser (#136): sidste og foreslåede sekunder/meter */
  timed?: { kind: 'time' | 'distance'; last: { seconds: number; meters: number }; next: { seconds: number; meters: number } };
}

/** Forslag for tids- og distanceøvelser: +5 sek. på holdet, eller samme distance lidt hurtigere. Hellere intet forslag end et forkert. */
function timedHint(state: AppState, exerciseId: string, kind: 'time' | 'distance', variation?: string): ProgressionHint | null {
  const sets = previousSetsOfVariation(state.history, exerciseId, variation, { fallback: false });
  const empty = { sets: 0, reps: 0, weight: 0, repsList: [] };
  if (kind === 'time') {
    const best = Math.max(0, ...sets.map((s) => num(s.seconds ?? '')));
    if (!best) return null;
    const last = { seconds: best, meters: 0 };
    return { last: empty, next: { weight: 0, reps: 0 }, increase: true, timed: { kind, last, next: { seconds: best + 5, meters: 0 } } };
  }
  const timed = sets.filter((s) => num(s.meters ?? '') > 0 && num(s.seconds ?? '') > 0);
  if (!timed.length) return null;
  const longest = timed.reduce((a, b) => (num(b.meters!) > num(a.meters!) ? b : a));
  const meters = num(longest.meters!);
  const seconds = num(longest.seconds!);
  const faster = Math.max(1, Math.round(seconds * 0.02));
  if (seconds - faster < 1) return null;
  return {
    last: empty,
    next: { weight: 0, reps: 0 },
    increase: true,
    timed: { kind, last: { seconds, meters }, next: { seconds: seconds - faster, meters } },
  };
}

/** Kropsvægtsøvelser (#209): ved så mange reps på alle sæt foreslås +2,5 kg ekstra (eller 2,5 kg mindre assistance) */
export const BODYWEIGHT_REPS_TARGET = 12;

/**
 * Enkel progression: nåede alle sæt sidst mindst samme reps som første sæt, foreslås et skridt op
 * (øvelsens vægtspring, #437: fx +2,5 kg for stang, +2 kg for håndvægt, +5 kg for maskine). Kropsvægtsøvelser (#209): +1 rep, indtil alle
 * sæt har 12+ reps – så +2,5 kg ekstra vægt (for assisterede sæt: 2,5 kg mindre assistance). Ellers samme igen.
 */
export function progressionHint(
  state: AppState,
  exerciseId: string,
  range?: Pick<WorkoutExercise, 'repMin' | 'repMax' | 'variation'>,
): ProgressionHint | null {
  const kind = exerciseKind(state, exerciseId);
  // Variant (#481): sammenlign kun med samme variant, så en pausebænk ikke måles mod almindelig bænk
  if (kind !== 'reps') return timedHint(state, exerciseId, kind, range?.variation);
  const sets = previousSetsOfVariation(state.history, exerciseId, range?.variation, { skipDeload: true, fallback: false }).filter((s) => num(s.reps) > 0);
  if (!sets.length) return null;
  const reps = num(sets[0].reps);
  const weight = Math.max(...sets.map((s) => num(s.weight)));
  const last = { sets: sets.length, reps, weight, repsList: sets.map((s) => num(s.reps)) };
  const allHit = sets.every((s) => num(s.reps) >= reps);
  const equipment = state.exercises.find((e) => e.id === exerciseId)?.equipment;
  // Øvelsens eget vægtspring (#437), ellers forslaget ud fra udstyret
  const step = weightStep(state, exerciseId);
  const up = (w: number, n = 1) => Math.round((w + n * step) * 100) / 100;
  if (range && validRepRange(range.repMin, range.repMax)) {
    return doubleProgression(last, sets, { min: range.repMin!, max: range.repMax! }, equipment, step);
  }
  if (equipment !== 'Kropsvægt' && !allHit) return { last, next: { weight, reps }, increase: false };
  if (equipment === 'Kropsvægt') {
    const bw = { bodyweight: true as const };
    if (!allHit) return { last, next: { weight, reps }, increase: false, ...bw };
    if (sets.every((s) => num(s.reps) >= BODYWEIGHT_REPS_TARGET)) {
      return { last, next: { weight: up(weight), reps }, increase: true, ...bw };
    }
    return { last, next: { weight, reps: reps + 1 }, increase: true, ...bw };
  }
  if (weight === 0) return { last, next: { weight, reps: reps + 1 }, increase: true };
  // RPE på det tungeste sæt (#237): meget hårdt (9,5–10) → samme igen; let (≤ 7) → dobbelt skridt.
  // Flere sæt på topvægten: den højeste RPE tæller (det forsigtige valg).
  const rpes = sets.filter((s) => num(s.weight) === weight).map((s) => parseRpe(s.rpe)).filter((r): r is number => r !== null);
  const rpe = rpes.length ? Math.max(...rpes) : null;
  if (rpe !== null && rpe >= 9.5) return { last, next: { weight, reps }, increase: false, rpe };
  if (rpe !== null && rpe <= 7) return { last, next: { weight: up(weight, 2), reps }, increase: true, rpe };
  return { last, next: { weight: up(weight), reps }, increase: true };
}

/**
 * Dobbelt progression (#259): nåede alle arbejdssæt sidst toppen af intervallet, foreslås et skridt op i vægt
 * og bunden af intervallet. Ellers samme vægt og én rep mere end sidste gangs laveste sæt (aldrig over toppen).
 */
function doubleProgression(
  last: ProgressionHint['last'],
  sets: SetEntry[],
  range: { min: number; max: number },
  equipment: Equipment | undefined,
  step: number,
): ProgressionHint {
  const bw = equipment === 'Kropsvægt' ? { bodyweight: true as const } : {};
  const lowest = Math.min(...sets.map((s) => num(s.reps)));
  if (lowest >= range.max) {
    return {
      last,
      next: { weight: Math.round((last.weight + step) * 100) / 100, reps: range.min },
      increase: true,
      range: { ...range, topReached: true },
      ...bw,
    };
  }
  return {
    last,
    next: { weight: last.weight, reps: Math.min(range.max, Math.max(range.min, lowest + 1)) },
    increase: true,
    range: { ...range, topReached: false },
    ...bw,
  };
}

/** Læser en RPE-værdi (#237): 6–10 i halve trin, med komma eller punktum. Alt andet → null (ingen RPE). */
export function parseRpe(v: string | undefined): number | null {
  const t = (v ?? '').trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return n >= 6 && n <= 10 && Number.isInteger(n * 2) ? n : null;
}

/** RPE som dansk tekst (#238): "8.5" → "8,5". Ugyldig eller tom RPE → '' (vises ikke). */
export function formatRpe(v: string | undefined): string {
  const n = parseRpe(v);
  return n === null ? '' : String(n).replace('.', ',');
}
