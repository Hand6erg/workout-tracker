// Injury mode 1/4 (#812): spare an exercise or a body part for a while, and find safe swaps.

import type { AppState, Exercise, Injury, InjuryArea, Workout } from '../types';
import { normalizeSupersets } from './rest';
import { LIBRARY_INFO, isLibraryExtra } from '../exerciseLibrary';
import { INJURY_AREAS } from '../types';
import { uid } from './core';
import { DAY_MS, startOfDay } from './calendar';
import { parseDateInput } from './breaks';

/** Højst så mange sikre alternativer */
export const SAFE_SWAPS_MAX = 3;
/** Længste note på en skade */
export const INJURY_NOTE_MAX = 200;

/** Hvilke indbyggede øvelser belaster hver kropsdel. Egne øvelser kan kun skånes direkte. */
export const INJURY_AREA_EXERCISES: Record<InjuryArea, string[]> = {
  Knæ: ['squat', 'leg-press', 'lunge', 'leg-ext', 'leg-curl'],
  Skulder: ['bench', 'incline-db', 'dips', 'cable-fly', 'ohp', 'lateral', 'face-pull', 'pullup', 'lat-pulldown', 'dead-hang'],
  Lænd: ['deadlift', 'rdl', 'row', 'squat', 'farmers-walk', 'rower'],
  Albue: ['curl', 'hammer', 'pushdown', 'skullcrusher', 'dips', 'pullup'],
  Håndled: ['bench', 'ohp', 'curl', 'hammer', 'skullcrusher', 'farmers-walk', 'dead-hang', 'dips'],
  Hofte: ['squat', 'deadlift', 'rdl', 'lunge', 'leg-press'],
};

export function isInjuryArea(v: unknown): v is InjuryArea {
  return typeof v === 'string' && (INJURY_AREAS as readonly string[]).includes(v);
}

/** Skader, der er startet og ikke slut */
export function activeInjuries(state: Pick<AppState, 'injuries'>, now: number): Injury[] {
  return (state.injuries ?? []).filter((i) => i.startAt <= now && (i.endAt == null || now < i.endAt));
}

/** Rammer skaden øvelsen? */
export function injuryAffects(injury: Injury, exerciseId: string): boolean {
  if (injury.exerciseId) return injury.exerciseId === exerciseId;
  return !!injury.area && (INJURY_AREA_EXERCISES[injury.area].includes(exerciseId) || !!LIBRARY_INFO[exerciseId]?.areas.includes(injury.area));
}

/** Den aktive skade, der rammer en øvelse – null hvis ingen. En skade på selve øvelsen går forud for en kropsdel. */
export function injuryFor(state: Pick<AppState, 'injuries'>, exerciseId: string, now: number): Injury | null {
  const hits = activeInjuries(state, now).filter((i) => injuryAffects(i, exerciseId));
  return hits.find((i) => i.exerciseId) ?? hits[0] ?? null;
}

/**
 * Op til 3 øvelser for samme muskelgruppe, som ingen aktiv skade rammer.
 * Øvelser fra historikken først (flest gange), derefter grundøvelserne
 * før resten af biblioteket, alfabetisk. Aldrig øvelsen selv eller skjulte øvelser.
 */
export function safeSwaps(
  state: Pick<AppState, 'injuries' | 'exercises' | 'history'>,
  exerciseId: string,
  now: number,
  /** Øvelser, der ikke må foreslås (fx dem, der allerede er i træningen) */
  exclude: readonly string[] = [],
): Exercise[] {
  const ex = state.exercises.find((e) => e.id === exerciseId);
  if (!ex) return [];
  const active = activeInjuries(state, now);
  const logged = new Map<string, number>();
  for (const w of state.history) {
    for (const id of new Set(w.exercises.map((e) => e.exerciseId))) logged.set(id, (logged.get(id) ?? 0) + 1);
  }
  return state.exercises
    .filter((e) => e.id !== exerciseId && !exclude.includes(e.id) && e.muscle === ex.muscle && !e.hidden && !active.some((i) => injuryAffects(i, e.id)))
    .sort((a, b) => (logged.get(b.id) ?? 0) - (logged.get(a.id) ?? 0) || Number(isLibraryExtra(a)) - Number(isLibraryExtra(b)) || a.name.localeCompare(b.name, 'da'))
    .slice(0, SAFE_SWAPS_MAX);
}

/** Hvad der skal skånes, når en skade oprettes */
export interface NewInjury {
  exerciseId?: string;
  area?: InjuryArea;
  note?: string;
  startAt?: number;
  endAt?: number;
}

/** Tilføj en skade. Ugyldig (ingen/ukendt øvelse eller kropsdel, slut før start) = ingen ændring. */
export function addInjury(state: AppState, input: NewInjury, now: number, id: string = uid()): AppState {
  const startAt = input.startAt ?? now;
  const hasExercise = !!input.exerciseId && state.exercises.some((e) => e.id === input.exerciseId);
  const hasArea = isInjuryArea(input.area);
  if (hasExercise === hasArea) return state;
  if (input.endAt != null && input.endAt <= startAt) return state;
  const note = input.note?.trim().slice(0, INJURY_NOTE_MAX);
  const injury: Injury = {
    id,
    ...(hasExercise ? { exerciseId: input.exerciseId } : { area: input.area }),
    ...(note ? { note } : {}),
    startAt,
    ...(input.endAt != null ? { endAt: input.endAt } : {}),
  };
  return { ...state, injuries: [...(state.injuries ?? []), injury] };
}

/** Afslut en skade nu */
export function endInjury(state: AppState, id: string, now: number): AppState {
  const list = state.injuries ?? [];
  const inj = list.find((i) => i.id === id);
  if (!inj || (inj.endAt != null && inj.endAt <= now)) return state;
  return { ...state, injuries: list.map((i) => (i === inj ? { ...i, endAt: Math.max(now, i.startAt) } : i)) };
}

/** Slet en skade helt */
export function deleteInjury(state: AppState, id: string): AppState {
  const list = state.injuries ?? [];
  if (!list.some((i) => i.id === id)) return state;
  return { ...state, injuries: list.filter((i) => i.id !== id) };
}

/** Læser gemte skader; ugyldige rækker springes over (gamle data har ingen) */
export function cleanInjuries(v: unknown): Injury[] {
  if (!Array.isArray(v)) return [];
  const out: Injury[] = [];
  for (const r of v) {
    if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !r.id) continue;
    if (typeof r.startAt !== 'number' || !Number.isFinite(r.startAt)) continue;
    const hasExercise = typeof r.exerciseId === 'string' && !!r.exerciseId;
    const hasArea = isInjuryArea(r.area);
    if (hasExercise === hasArea) continue;
    const endAt = typeof r.endAt === 'number' && Number.isFinite(r.endAt) && r.endAt >= r.startAt ? r.endAt : undefined;
    out.push({
      id: r.id,
      ...(hasExercise ? { exerciseId: r.exerciseId } : { area: r.area }),
      ...(typeof r.note === 'string' && r.note.trim() ? { note: r.note.trim().slice(0, INJURY_NOTE_MAX) } : {}),
      startAt: r.startAt,
      ...(endAt != null ? { endAt } : {}),
      ...(typeof r.updatedAt === 'number' ? { updatedAt: r.updatedAt } : {}),
    });
  }
  return out;
}

// Injury mode 2/4 (#813): texts and dates for "Skånes" in Profile and on the exercise page.

/** Hvad skaden skåner: kropsdelen eller øvelsens navn */
export function injuryName(state: Pick<AppState, 'exercises'>, injury: Injury): string {
  if (injury.area) return injury.area;
  return state.exercises.find((e) => e.id === injury.exerciseId)?.name ?? 'Ukendt øvelse';
}

/** "til 20. dec." (sidste dag, skaden gælder) eller "ingen slutdato" */
export function injuryEndText(injury: Injury): string {
  if (injury.endAt == null) return 'ingen slutdato';
  return `til ${new Date(injury.endAt - 1).toLocaleDateString('da-DK', { day: 'numeric', month: 'short' })}`;
}

/** Slut-tidspunkt for en valgt sidste dag ("2026-12-20"): midnat efter den dag. Tom/ugyldig = ingen slutdato. */
export function injuryEndFromDate(v: string): number | undefined {
  const day = parseDateInput(v);
  return day == null ? undefined : startOfDay(day + DAY_MS * 1.5);
}

/** Aktive skader, der slutter først (uden slutdato sidst) */
export function activeInjuriesSorted(state: Pick<AppState, 'injuries'>, now: number): Injury[] {
  return activeInjuries(state, now).sort((a, b) => (a.endAt ?? Infinity) - (b.endAt ?? Infinity) || a.startAt - b.startAt);
}

/** Den aktive skade på netop denne øvelse (ikke via kropsdel) – til "Skån øvelsen"-knappen */
export function exerciseInjury(state: Pick<AppState, 'injuries'>, exerciseId: string, now: number): Injury | null {
  return activeInjuries(state, now).find((i) => i.exerciseId === exerciseId) ?? null;
}

// Injury mode 3/4 (#814): flag spared exercises in the workout, with a swap or a skip.

/** Flaget på en øvelse i træningen: skaden, hvad den hedder ("Knæ"), og det første sikre alternativ */
export interface InjuryFlag {
  injury: Injury;
  label: string;
  swap: Exercise | null;
}

/** null når ingen aktiv skade rammer øvelsen */
export function injuryFlag(
  state: Pick<AppState, 'injuries' | 'exercises' | 'history'>,
  exerciseId: string,
  now: number,
  /** Øvelser, der allerede er i træningen, foreslås ikke */
  inWorkout: readonly string[] = [],
): InjuryFlag | null {
  const injury = injuryFor(state, exerciseId, now);
  if (!injury) return null;
  return { injury, label: injuryName(state, injury), swap: safeSwaps(state, exerciseId, now, inWorkout)[0] ?? null };
}

/** Fjern en skånet øvelse fra denne træning og husk, at den blev sprunget over (tæller ikke som missede sæt) */
export function skipInjuredExercise(w: Workout, weId: string): Workout {
  const we = w.exercises.find((e) => e.id === weId);
  if (!we) return w;
  const skipped = w.injurySkipped ?? [];
  return {
    ...w,
    exercises: normalizeSupersets(w.exercises.filter((e) => e !== we)),
    injurySkipped: skipped.includes(we.exerciseId) ? skipped : [...skipped, we.exerciseId],
  };
}
