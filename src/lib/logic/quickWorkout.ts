// Quick workout generator (#595): build a workout from the time you have and the muscles you pick.

import { isLibraryExtra } from '../exerciseLibrary';
import { MUSCLES, type AppState, type Equipment, type Exercise, type Muscle } from '../types';
import { DAY_MS } from './calendar';
import { SET_WORK_SECONDS, roundTo5 } from './interval';
import { muscleDistribution } from './muscles';
import { restFor } from './rest';

/** Tider man kan vælge i "Lav en træning" */
export const QUICK_MINUTES = [20, 30, 45, 60] as const;

/** Sæt pr. øvelse i en genereret træning */
export const QUICK_SETS = 3;

/** Hvor langt tilbage "trænet mindst" kigger */
export const QUICK_RECENT_DAYS = 14;

export interface QuickWorkoutOptions {
  minutes: number;
  muscles: Muscle[];
  now: number;
  /** Øvelser, der kun vælges, når der ikke er andre (bruges af "Ny plan", #597) */
  avoid?: string[];
}

/** Sidst valgte tid og muskler i "Lav en træning" (#597) */
export interface QuickWorkoutPrefs {
  minutes: number;
  muscles: Muscle[];
}

/** En øvelse i den genererede plan – samme form som en skabelonøvelse */
export interface QuickExercise {
  exerciseId: string;
  sets: number;
  repMin?: number;
  repMax?: number;
}

/** Højst så mange øvelser for den valgte tid (≈3 for 20 min, op til 6 for 60 min) */
export function maxQuickExercises(minutes: number): number {
  if (minutes <= 20) return 3;
  if (minutes <= 30) return 4;
  if (minutes <= 45) return 5;
  return 6;
}

/** Flerleddet (stang, håndvægt, kropsvægt) før isolation (kabel, maskine) */
const EQUIPMENT_RANK: Record<Equipment, number> = { Stang: 0, Håndvægt: 1, Kropsvægt: 1, Kabel: 2, Maskine: 2 };

export function isCompound(ex: Pick<Exercise, 'equipment'>): boolean {
  return EQUIPMENT_RANK[ex.equipment] < 2;
}

/** Ca. sekunder for én øvelse i planen: sæt × (≈40 sek + øvelsens pausetid) – samme regel som skabelonestimatet */
function exerciseSeconds(state: AppState, e: QuickExercise): number {
  return e.sets * (SET_WORK_SECONDS + restFor(state, e.exerciseId));
}

/** Ca. minutter for en plan (rundet til nærmeste 5, mindst 5). 0 for en tom plan. */
export function quickWorkoutMinutes(state: AppState, plan: QuickExercise[]): number {
  if (!plan.length) return 0;
  return roundTo5(plan.reduce((n, e) => n + exerciseSeconds(state, e), 0) / 60);
}

/** Antal træninger hver øvelse er brugt i */
function usageCounts(state: AppState): Map<string, number> {
  const out = new Map<string, number>();
  for (const w of state.history) {
    for (const id of new Set(w.exercises.map((e) => e.exerciseId))) out.set(id, (out.get(id) ?? 0) + 1);
  }
  return out;
}

function planEntry(ex: Exercise): QuickExercise {
  if (ex.kind === 'time') return { exerciseId: ex.id, sets: QUICK_SETS };
  return isCompound(ex) && ex.muscle !== 'Arme' && ex.muscle !== 'Mave'
    ? { exerciseId: ex.id, sets: QUICK_SETS, repMin: 6, repMax: 10 }
    : { exerciseId: ex.id, sets: QUICK_SETS, repMin: 10, repMax: 15 };
}

/**
 * De bedste øvelser for én muskelgruppe i den rækkefølge, de bør vælges:
 * flerleddet før isolation, derefter mest brugt, så favoritter, så biblioteket.
 * Øvelser fra det udvidede bibliotek, man hverken har brugt eller gjort til favorit, kommer sidst. Distanceøvelser (kardio) er udeladt.
 */
export function quickCandidates(state: AppState, muscle: Muscle): Exercise[] {
  const used = usageCounts(state);
  const favs = new Set(state.favorites ?? []);
  const unknown = (ex: Exercise) => isLibraryExtra(ex) && !used.has(ex.id) && !favs.has(ex.id);
  return state.exercises
    .map((ex, i) => ({ ex, i }))
    .filter(({ ex }) => ex.muscle === muscle && ex.kind !== 'distance')
    .sort(
      (a, b) =>
        Number(unknown(a.ex)) - Number(unknown(b.ex)) ||
        Number(!isCompound(a.ex)) - Number(!isCompound(b.ex)) ||
        (used.get(b.ex.id) ?? 0) - (used.get(a.ex.id) ?? 0) ||
        Number(favs.has(b.ex.id)) - Number(favs.has(a.ex.id)) ||
        a.i - b.i,
    )
    .map(({ ex }) => ex);
}

/**
 * Byg en træning (#595) for `minutes` og én eller flere muskelgrupper.
 * Musklerne skiftes til at vælge en øvelse – den muskel, der har fået færrest sæt de seneste 14 dage, vælger først,
 * så den aldrig får færre øvelser end de andre. Hver gang vælges den bedste øvelse, der stadig kan nås inden for tiden;
 * kan den næste muskel ikke få en øvelse ind, stopper planen. Samme øvelse kommer aldrig to gange.
 * Resultatet er sorteret med flerleddede øvelser først. Tomt bibliotek eller ingen muskler giver en tom liste.
 */
export function generateWorkout(state: AppState, opts: QuickWorkoutOptions): QuickExercise[] {
  const muscles = [...new Set(opts.muscles)];
  if (!muscles.length || !state.exercises.length || !(opts.minutes > 0)) return [];
  const recent = new Map(muscleDistribution(state, opts.now - QUICK_RECENT_DAYS * DAY_MS).map((m) => [m.muscle, m.sets]));
  const order = muscles
    .map((m, i) => ({ m, i, sets: recent.get(m) ?? 0 }))
    .sort((a, b) => a.sets - b.sets || a.i - b.i)
    .map((x) => x.m);
  const avoid = new Set(opts.avoid ?? []);
  const pools = new Map(
    order.map((m) => {
      const pool = quickCandidates(state, m);
      return [m, [...pool.filter((ex) => !avoid.has(ex.id)), ...pool.filter((ex) => avoid.has(ex.id))]];
    }),
  );
  const active = order.filter((m) => pools.get(m)!.length > 0); // muskler uden øvelser springes over
  const budget = opts.minutes * 60;
  const cap = maxQuickExercises(opts.minutes);
  const picked: { ex: Exercise; entry: QuickExercise }[] = [];
  let used = 0;
  outer: while (picked.length < cap) {
    let addedThisRound = false;
    for (const m of active) {
      if (picked.length >= cap) break outer;
      const pool = pools.get(m)!;
      const idx = pool.findIndex((ex) => used + exerciseSeconds(state, planEntry(ex)) <= budget);
      if (idx < 0) break outer;
      const [ex] = pool.splice(idx, 1);
      const entry = planEntry(ex);
      used += exerciseSeconds(state, entry);
      picked.push({ ex, entry });
      addedThisRound = true;
    }
    if (!addedThisRound) break;
  }
  return picked
    .map((p, i) => ({ ...p, i }))
    .sort((a, b) => EQUIPMENT_RANK[a.ex.equipment] - EQUIPMENT_RANK[b.ex.equipment] || a.i - b.i)
    .map((p) => p.entry);
}

/** Navn til en genereret træning, fx "Ben – 30 min" eller "Bryst + Arme – 45 min" */
export function quickWorkoutName(muscles: Muscle[], minutes: number): string {
  const list = [...new Set(muscles)];
  return list.length ? `${list.join(' + ')} – ${minutes} min` : `Træning – ${minutes} min`;
}

/**
 * "Byt" (#597): skift øvelse nr. `index` i planen ud med den næste bedste øvelse for samme muskelgruppe,
 * som ikke allerede er i planen. Listen fortsætter fra den nuværende øvelse og starter forfra, når den er brugt op.
 * Antal sæt beholdes; rep-intervallet følger den nye øvelse. Ingen anden øvelse = planen uændret.
 */
export function swapQuickExercise(state: AppState, plan: QuickExercise[], index: number): QuickExercise[] {
  const current = plan[index];
  const ex = current && state.exercises.find((e) => e.id === current.exerciseId);
  if (!ex) return plan;
  const inPlan = new Set(plan.map((p) => p.exerciseId));
  const pool = quickCandidates(state, ex.muscle);
  const at = pool.findIndex((c) => c.id === ex.id);
  const ordered = at < 0 ? pool : [...pool.slice(at + 1), ...pool.slice(0, at)];
  const next = ordered.find((c) => !inPlan.has(c.id));
  if (!next) return plan;
  const { repMin, repMax, ...entry } = planEntry(next);
  const swapped: QuickExercise = { ...entry, sets: current.sets, ...(repMin !== undefined ? { repMin, repMax } : {}) };
  return plan.map((p, i) => (i === index ? swapped : p));
}

/**
 * "Ny plan" (#597): en ny plan, der foretrækker øvelser, som ikke er vist endnu (`seen`), og fylder op med
 * de viste, så planen stadig passer til tiden. Er alle øvelser vist, kommer den normale plan igen.
 */
export function rerollWorkout(state: AppState, opts: QuickWorkoutOptions, seen: string[]): QuickExercise[] {
  return generateWorkout(state, { ...opts, avoid: [...(opts.avoid ?? []), ...seen] });
}

/** Læs de huskede valg (#597) – gamle data uden dem og ugyldige værdier giver null */
export function cleanQuickPrefs(v: unknown): QuickWorkoutPrefs | null {
  if (!v || typeof v !== 'object') return null;
  const { minutes, muscles } = v as Record<string, unknown>;
  if (typeof minutes !== 'number' || !(QUICK_MINUTES as readonly number[]).includes(minutes)) return null;
  const list = Array.isArray(muscles) ? [...new Set(muscles.filter((m): m is Muscle => (MUSCLES as readonly unknown[]).includes(m)))] : [];
  return { minutes, muscles: list };
}
