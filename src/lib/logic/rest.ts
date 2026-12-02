// Supersets and rest times.

import type { AppState, Exercise, Workout, WorkoutExercise } from '../types';
import { isDropSet, uid } from './core';

/* ---------- Supersæt ---------- */

/**
 * Rydder op i supersæt: en gruppe er øvelser i træk med samme supersetId.
 * Grupper der er blevet delt får nyt id, og grupper med kun én øvelse opløses.
 */
export function normalizeSupersets<T extends { supersetId?: string }>(list: T[]): T[] {
  const out = list.map((e) => ({ ...e }));
  const seen = new Set<string>();
  let i = 0;
  while (i < out.length) {
    const id = out[i].supersetId;
    let j = i + 1;
    while (id && j < out.length && out[j].supersetId === id) j++;
    if (id) {
      const runId = seen.has(id) ? uid() : id;
      seen.add(runId);
      for (let k = i; k < j; k++) {
        if (j - i < 2) delete out[k].supersetId;
        else out[k].supersetId = runId;
      }
    }
    i = j;
  }
  return out;
}

/** Bygger nye øvelser og giver hvert supersæt et nyt id (så to træninger fra samme skabelon ikke deler id) */
export function withFreshSupersetIds<T extends { supersetId?: string }, R extends object>(list: T[], make: (e: T) => R): R[] {
  const ids = new Map<string, string>();
  return list.map((e) => {
    const r = make(e);
    if (!e.supersetId) return r;
    if (!ids.has(e.supersetId)) ids.set(e.supersetId, uid());
    return { ...r, supersetId: ids.get(e.supersetId) };
  });
}

/** Øvelserne grupperet i rækkefølge: hvert supersæt er én gruppe, andre øvelser står alene */
export function supersetGroups<T extends { supersetId?: string }>(list: T[]): T[][] {
  const groups: T[][] = [];
  for (const e of list) {
    const last = groups[groups.length - 1];
    if (last && e.supersetId && last[0].supersetId === e.supersetId) last.push(e);
    else groups.push([e]);
  }
  return groups;
}

/** Nummer blandt arbejdssættene (opvarmning og drop-sæt tæller ikke, #243) for sættet på plads `idx` */
export function workIdxOf(we: WorkoutExercise, idx: number): number {
  return we.sets.slice(0, idx).filter((x) => !x.warmup && !isDropSet(x)).length;
}

/**
 * Er runden færdig? For en øvelse uden supersæt altid ja. I et supersæt først når
 * arbejdssæt nr. `k` er udført i alle øvelserne (øvelser med færre sæt tæller som færdige).
 */
export function roundComplete(w: Workout, we: WorkoutExercise, k: number): boolean {
  if (!we.supersetId) return true;
  return w.exercises
    .filter((e) => e.supersetId === we.supersetId)
    .every((e) => {
      const work = e.sets.filter((x) => !x.warmup && !isDropSet(x));
      return k >= work.length || work[k].done;
    });
}

/* ---------- Pausetid pr. øvelse (#119) ---------- */

export const DEFAULT_REST = 90;
export const MAX_REST = 600;

/** Fornuftigt forslag ud fra øvelsestypen: tunge stangløft længst, isolation/kabel/maskine kortest. */
export function suggestedRest(ex: Pick<Exercise, 'muscle' | 'equipment'>): number {
  if (ex.equipment === 'Stang' && (ex.muscle === 'Ben' || ex.muscle === 'Ryg' || ex.muscle === 'Bryst')) return 180;
  if (ex.muscle === 'Arme' || ex.muscle === 'Mave' || ex.equipment === 'Kabel' || ex.equipment === 'Maskine') return 60;
  return 120;
}

/** Hvor pausetiden for en øvelse kommer fra */
export type RestSource = 'own' | 'suggested' | 'global';

/**
 * Pausetiden for en øvelse: øvelsens egen tid, ellers et forslag (kun så længe den fælles
 * pausetid i Profil står på standard), ellers den fælles pausetid.
 */
export function restInfo(state: AppState, exerciseId: string): { seconds: number; source: RestSource } {
  const ex = state.exercises.find((e) => e.id === exerciseId);
  if (ex?.restSeconds !== undefined) return { seconds: ex.restSeconds, source: 'own' };
  if (ex && state.restSeconds === DEFAULT_REST) return { seconds: suggestedRest(ex), source: 'suggested' };
  return { seconds: state.restSeconds, source: 'global' };
}

export function restFor(state: AppState, exerciseId: string): number {
  return restInfo(state, exerciseId).seconds;
}

/**
 * Pausen efter et udført sæt: længste pause i supersættet. Opvarmning beholder en kort pause
 * (højst den fælles pausetid, som før #119).
 */
export function restAfterSet(state: AppState, w: Workout, we: WorkoutExercise, warmup: boolean): number {
  const group = we.supersetId ? w.exercises.filter((e) => e.supersetId === we.supersetId) : [we];
  const longest = Math.max(...group.map((e) => restFor(state, e.exerciseId)));
  return warmup ? Math.min(longest, state.restSeconds) : longest;
}

/* ---------- Reelle pauser (#315) ---------- */

/** Huller over 15 min mellem to afkrydsede sæt er ikke en pause (fx en glemt træning) */
export const MAX_REAL_REST_SECONDS = 15 * 60;
/** Sæt krydset af med under 5 s imellem er krydset af samlet bagefter – heller ikke en pause (#316) */
export const MIN_REAL_REST_SECONDS = 5;

export interface ActualRest {
  /** Sættet, pausen gik forud for */
  weId: string;
  setId: string;
  exerciseId: string;
  /** Pausen i sekunder (tid sat på pause er trukket fra) */
  seconds: number;
}

/**
 * Den reelle pause før hvert afkrydset sæt: tiden siden det forrige afkrydsede sæt i træningen,
 * minus tid træningen var sat på pause. Træningens første sæt og huller over 15 min giver ingen pause.
 * Sæt uden tidsstempel (ældre træninger) springes over.
 */
export function actualRests(w: Workout): ActualRest[] {
  const sets = w.exercises
    .flatMap((e) => e.sets.filter((s) => s.done && typeof s.doneAt === 'number').map((s) => ({ e, s })))
    .sort((a, b) => a.s.doneAt! - b.s.doneAt!);
  const out: ActualRest[] = [];
  for (let i = 1; i < sets.length; i++) {
    const a = sets[i - 1].s;
    const { e, s: b } = sets[i];
    const ms = b.doneAt! - a.doneAt! - Math.max(0, (b.donePausedMs ?? 0) - (a.donePausedMs ?? 0));
    const seconds = Math.max(0, Math.round(ms / 1000));
    // Under 5 s = sættene blev krydset af i ét hug (ikke en pause); over 15 min = ikke en pause
    if (seconds < MIN_REAL_REST_SECONDS || seconds > MAX_REAL_REST_SECONDS) continue;
    out.push({ weId: e.id, setId: b.id, exerciseId: e.exerciseId, seconds });
  }
  return out;
}

/** Den reelle pause før ét sæt, eller null (#316) */
export function actualRestBefore(w: Workout, setId: string): number | null {
  return actualRests(w).find((r) => r.setId === setId)?.seconds ?? null;
}

export interface RestSummary {
  /** Gennemsnitlig reel pause i sekunder */
  average: number;
  /** Gennemsnitlig planlagt pause (pausetimeren) for de samme sæt */
  planned: number;
  /** Antal pauser */
  count: number;
  /** Øvelsen med den længste gennemsnitlige pause */
  longest: { exerciseId: string; seconds: number };
}

/** Pauser i en træning: gennemsnit, planlagt gennemsnit og øvelsen med længst pause. null uden pauser. */
export function restSummary(w: Workout, state: AppState): RestSummary | null {
  const rests = actualRests(w);
  if (rests.length === 0) return null;
  const avg = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) / xs.length);
  const per = new Map<string, number[]>();
  for (const r of rests) per.set(r.exerciseId, [...(per.get(r.exerciseId) ?? []), r.seconds]);
  let longest = { exerciseId: rests[0].exerciseId, seconds: -1 };
  for (const [exerciseId, xs] of per) {
    const seconds = avg(xs);
    if (seconds > longest.seconds) longest = { exerciseId, seconds };
  }
  return {
    average: avg(rests.map((r) => r.seconds)),
    planned: avg(rests.map((r) => restFor(state, r.exerciseId))),
    count: rests.length,
    longest,
  };
}

/** Typisk (median) reel pause før sæt i en øvelse over de seneste op til 5 træninger. null ved under 3 pauser. */
export function typicalRest(state: AppState, exerciseId: string): number | null {
  const xs: number[] = [];
  let workouts = 0;
  for (const w of [...state.history].sort((a, b) => b.startedAt - a.startedAt)) {
    const rests = actualRests(w).filter((r) => r.exerciseId === exerciseId);
    if (rests.length === 0) continue;
    xs.push(...rests.map((r) => r.seconds));
    if (++workouts >= 5) break;
  }
  if (xs.length < 3) return null;
  xs.sort((a, b) => a - b);
  const mid = Math.floor(xs.length / 2);
  return Math.round(xs.length % 2 ? xs[mid] : (xs[mid - 1] + xs[mid]) / 2);
}

/** Pausetid afrundet til nærmeste 15 s inden for 0–MAX_REST, til "Brug 2:30" på øvelsessiden (#317) */
export function roundRestTo15(seconds: number): number {
  return Math.max(0, Math.min(MAX_REST, Math.round(seconds / 15) * 15));
}
