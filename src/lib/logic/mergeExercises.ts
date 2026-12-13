// Merge exercises 1/3 (#581): move all history and settings from an own exercise to another exercise,
// and spot pairs of exercises whose names are so alike that they are probably the same.

import type { AppState, Exercise, Template, Workout } from '../types';
import { ENGLISH_NAMES, importNameKey } from './importMatch';

/** Hvad en sammenlægning flytter (#581), fx til "12 træninger flyttes til Bænkpres" */
export interface MergePreview {
  workouts: number;
  sets: number;
  templates: number;
  goals: number;
}

/** Kan `fromId` lægges sammen med `intoId`? Kun en egen øvelse kan forsvinde, og ikke ind i sig selv. */
export function canMergeExercises(state: Pick<AppState, 'exercises'>, fromId: string, intoId: string): boolean {
  if (fromId === intoId) return false;
  const from = state.exercises.find((e) => e.id === fromId);
  const into = state.exercises.find((e) => e.id === intoId);
  return !!from?.custom && !!into;
}

const uses = (w: Workout, id: string) => w.exercises.some((e) => e.exerciseId === id);

/** Hvor meget der flyttes, hvis `fromId` lægges sammen med `intoId` (#581) */
export function mergePreview(state: Pick<AppState, 'history' | 'active' | 'templates' | 'goals'>, fromId: string): MergePreview {
  const workouts = [...state.history, ...(state.active ? [state.active] : [])].filter((w) => uses(w, fromId));
  const sets = workouts.reduce(
    (n, w) => n + w.exercises.filter((e) => e.exerciseId === fromId).reduce((m, e) => m + e.sets.length, 0),
    0,
  );
  return {
    workouts: workouts.length,
    sets,
    templates: state.templates.filter((t) => t.exercises.some((e) => e.exerciseId === fromId)).length,
    goals: (state.goals ?? []).filter((g) => g.exerciseId === fromId).length,
  };
}

/** Indstillinger på en øvelse, der følger med, når den beholdte øvelse ikke selv har dem */
const SETTING_KEYS = ['restSeconds', 'testedOneRM', 'cues', 'unilateral', 'weightStep', 'backOffPct'] as const;
/** Kun egne øvelser har eget bevægelsesmønster og egne hjælpemuskler */
const OWN_ONLY_KEYS = ['pattern', 'secondaryMuscles'] as const;

function mergedSettings(from: Exercise, into: Exercise, now: number): Exercise {
  const out: Exercise = { ...into };
  let changed = false;
  const keys: readonly (keyof Exercise)[] = into.custom ? [...SETTING_KEYS, ...OWN_ONLY_KEYS] : SETTING_KEYS;
  for (const key of keys) {
    if (from[key] !== undefined && into[key] === undefined) {
      (out as unknown as Record<string, unknown>)[key] = from[key];
      changed = true;
    }
  }
  return changed ? { ...out, updatedAt: now } : into;
}

function repointWorkout(w: Workout, fromId: string, intoId: string): Workout {
  if (!uses(w, fromId)) return w;
  return { ...w, exercises: w.exercises.map((e) => (e.exerciseId === fromId ? { ...e, exerciseId: intoId } : e)) };
}

function repointTemplate(t: Template, fromId: string, intoId: string, now: number): Template {
  if (!t.exercises.some((e) => e.exerciseId === fromId)) return t;
  return { ...t, updatedAt: now, exercises: t.exercises.map((e) => (e.exerciseId === fromId ? { ...e, exerciseId: intoId } : e)) };
}

function moveKey<T>(record: Record<string, T> | undefined, fromId: string, intoId: string): Record<string, T> {
  const out = { ...(record ?? {}) };
  if (fromId in out) {
    if (!(intoId in out)) out[intoId] = out[fromId];
    delete out[fromId];
  }
  return out;
}

function moveId(list: string[] | undefined, fromId: string, intoId: string): string[] {
  const ids = list ?? [];
  if (!ids.includes(fromId)) return ids;
  const out = ids.map((id) => (id === fromId ? intoId : id));
  return out.filter((id, i) => out.indexOf(id) === i);
}

/**
 * Læg en egen øvelse sammen med en anden (#581): al historik, den aktive træning, skabeloner, mål,
 * favoritter og indstillinger peger bagefter på `intoId`, og den gamle øvelse slettes (med gravsten til synk).
 * En træning med begge øvelser beholder dem som to øvelser, så intet går tabt.
 */
export function mergeExercises(state: AppState, fromId: string, intoId: string, now: number): AppState {
  if (!canMergeExercises(state, fromId, intoId)) return state;
  const from = state.exercises.find((e) => e.id === fromId)!;
  const workout = (w: Workout | null) => (w ? repointWorkout(w, fromId, intoId) : w);
  const stamp = (w: Workout) => {
    const next = repointWorkout(w, fromId, intoId);
    return next === w ? w : { ...next, updatedAt: now };
  };
  return {
    ...state,
    exercises: state.exercises.filter((e) => e.id !== fromId).map((e) => (e.id === intoId ? mergedSettings(from, e, now) : e)),
    history: state.history.map(stamp),
    active: workout(state.active),
    editing: workout(state.editing),
    templates: state.templates.map((t) => repointTemplate(t, fromId, intoId, now)),
    goals: (state.goals ?? []).map((g) => (g.exerciseId === fromId ? { ...g, exerciseId: intoId, updatedAt: now } : g)),
    ...(state.challenges
      ? { challenges: state.challenges.map((c) => (c.exerciseId === fromId ? { ...c, exerciseId: intoId, updatedAt: now } : c)) }
      : {}),
    ...(state.injuries
      ? { injuries: state.injuries.map((i) => (i.exerciseId === fromId ? { ...i, exerciseId: intoId, updatedAt: now } : i)) }
      : {}),
    favorites: moveId(state.favorites, fromId, intoId),
    keyLifts: moveId(state.keyLifts, fromId, intoId),
    droppedExercises: moveId(state.droppedExercises, fromId, intoId),
    stallDismissed: moveKey(state.stallDismissed, fromId, intoId),
    forgottenSnoozed: moveKey(state.forgottenSnoozed, fromId, intoId),
    importMatches: Object.fromEntries(Object.entries(state.importMatches ?? {}).map(([name, id]) => [name, id === fromId ? intoId : id])),
    deleted: { ...(state.deleted ?? {}), [fromId]: now },
    settingsAt: now,
  };
}

/** Navn → sammenligningsnøgle uden store bogstaver, accenter og ekstra mellemrum */
export function similarityKey(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9æøå]+/g, ' ')
    .trim();
}

/** Antal ændringer (indsæt, slet, byt et tegn) fra a til b */
export function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[b.length];
}

/** Tilladte tastefejl efter navnets længde: korte navne skal være ens */
const allowedTypos = (len: number) => (len >= 10 ? 2 : len >= 6 ? 1 : 0);

function looksAlike(a: Exercise, b: Exercise): boolean {
  const ka = similarityKey(a.name);
  const kb = similarityKey(b.name);
  if (!ka || !kb) return false;
  if (ka === kb) return true;
  // Kendte engelske navne ("Bench press") ↔ den indbyggede øvelse ("Bænkpres")
  if (ENGLISH_NAMES[importNameKey(a.name)] === b.id || ENGLISH_NAMES[importNameKey(b.name)] === a.id) return true;
  return editDistance(ka, kb) <= allowedTypos(Math.min(ka.length, kb.length));
}

/** Et par øvelser, der nok er den samme (#581): `fromId` er den egne øvelse, der kan lægges sammen med `intoId` */
export interface SimilarPair {
  fromId: string;
  intoId: string;
}

/**
 * Par af øvelser med næsten samme navn (#581) – mindst én skal være en egen øvelse. Den egne øvelse er `fromId`;
 * er begge egne, er den nyeste (senest i listen) `fromId`.
 */
export function similarExercisePairs(exercises: Exercise[]): SimilarPair[] {
  const pairs: SimilarPair[] = [];
  for (let i = 0; i < exercises.length; i++) {
    for (let j = i + 1; j < exercises.length; j++) {
      const a = exercises[i];
      const b = exercises[j];
      if (!a.custom && !b.custom) continue;
      if (!looksAlike(a, b)) continue;
      pairs.push(b.custom ? { fromId: b.id, intoId: a.id } : { fromId: a.id, intoId: b.id });
    }
  }
  return pairs;
}

/** Fast nøgle for et par øvelser, uanset rækkefølge (#583) */
export function duplicatePairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/** Det par, "Mulig dublet"-kortet skal vise (#583): det første, brugeren ikke har afvist. null = intet kort. */
export function suggestedDuplicatePair(state: Pick<AppState, 'exercises' | 'notDuplicates'>): SimilarPair | null {
  const hidden = new Set(state.notDuplicates ?? []);
  return similarExercisePairs(state.exercises).find((p) => !hidden.has(duplicatePairKey(p.fromId, p.intoId))) ?? null;
}

/** Ryd afviste par fra gamle eller ødelagte data: kun tekster, ingen dubletter (#583) */
export function cleanNotDuplicates(raw: unknown): string[] {
  return Array.isArray(raw) ? [...new Set(raw.filter((k): k is string => typeof k === 'string' && k.includes('|')))] : [];
}
