// Notes, exercise picker and history search.

import type { AppState, SetEntry, Workout } from '../types';
import { bestSet } from './core';
import { searchExercises } from './search';

/* ---------- Noter (#81) ---------- */

/** Højeste antal tegn i en note */
export const NOTE_MAX = 300;

/** Renser en note: fjerner mellemrum i enderne og afkorter. Tom streng = ingen note. */
export function cleanNote(note: string): string {
  return note.trim().slice(0, NOTE_MAX).trim();
}

/** Sætter eller fjerner (tom) noten på en træning eller øvelse */
export function withNote<T extends { note?: string }>(item: T, note: string): T {
  const clean = cleanNote(note);
  if (clean === (item.note ?? '')) return item;
  const { note: _old, ...rest } = item;
  return (clean ? { ...rest, note: clean } : rest) as T;
}

/** Den seneste note til en øvelse fra afsluttede træninger (historikken er nyeste først) */
/**
 * De senest brugte øvelser (#190): de sidste `n` forskellige øvelser fra afsluttede træninger, nyeste først.
 * Den igangværende træning tæller ikke med.
 */
export function recentExercises(state: Pick<AppState, 'history' | 'exercises'>, n = 5): string[] {
  const known = new Set(state.exercises.map((e) => e.id));
  const out: string[] = [];
  const workouts = [...state.history].sort((a, b) => (b.finishedAt ?? b.startedAt) - (a.finishedAt ?? a.startedAt));
  for (const w of workouts) {
    for (const we of w.exercises) {
      if (out.length >= n) return out;
      if (known.has(we.exerciseId) && !out.includes(we.exerciseId)) out.push(we.exerciseId);
    }
  }
  return out;
}

/**
 * Grupperne øverst i øvelsesvælgeren (#192): favoritter (i den rækkefølge de blev stjernemarkeret)
 * og de senest brugte øvelser uden dem, der allerede står under favoritter.
 */
export function pickerGroups(
  state: Pick<AppState, 'history' | 'exercises' | 'favorites'>,
  n = 5,
): { favorites: string[]; recent: string[] } {
  const known = new Set(state.exercises.map((e) => e.id));
  // Skjulte øvelser står hverken under favoritter eller senest brugt (#654)
  const hidden = new Set(state.exercises.filter((e) => e.hidden).map((e) => e.id));
  const favorites = (state.favorites ?? []).filter((id) => known.has(id) && !hidden.has(id));
  const recent = recentExercises(state, n + favorites.length + hidden.size)
    .filter((id) => !favorites.includes(id) && !hidden.has(id))
    .slice(0, n);
  return { favorites, recent };
}

export function lastExerciseNote(history: Workout[], exerciseId: string): { note: string; date: number } | null {
  let best: { note: string; date: number } | null = null;
  for (const w of history) {
    for (const ex of w.exercises) {
      const note = ex.exerciseId === exerciseId ? ex.note?.trim() : '';
      if (note && (!best || w.startedAt > best.date)) best = { note, date: w.startedAt };
    }
  }
  return best;
}

/* ---------- Søg i historik (#230) ---------- */

/** Normaliserer søgetekst: små bogstaver (også ÆØÅ), ét mellemrum mellem ord */
export function normalizeSearch(text: string): string {
  return text.toLocaleLowerCase('da-DK').normalize('NFC').replace(/\s+/g, ' ').trim();
}

export interface HistoryMatchExercise {
  /** Id på øvelsen i træningen (WorkoutExercise.id) */
  weId: string;
  exerciseId: string;
  /** Bedste arbejdssæt (opvarmning tæller ikke) – null hvis ingen */
  best: SetEntry | null;
}

export interface HistoryMatch {
  workout: Workout;
  /** Øvelser, hvis navn matcher søgningen (tom, hvis der ikke søges på tekst, eller kun navn/note matcher) */
  matched: HistoryMatchExercise[];
}

/**
 * Filtrerer afsluttede træninger (#230): søgeteksten matcher træningens navn, træningens note,
 * en øvelsesnote eller navnet på en af øvelserne. `templateId` beholder kun træninger startet fra den skabelon.
 * Tom søgning giver alle. Nyeste først.
 */
export function searchHistory(
  state: Pick<AppState, 'history' | 'exercises'>,
  opts: { query?: string; templateId?: string | null } = {},
): HistoryMatch[] {
  const q = normalizeSearch(opts.query ?? '');
  const names = new Map(state.exercises.map((e) => [e.id, normalizeSearch(e.name)]));
  // Tilgivende søgning (#612): engelske navne, kælenavne og én tastefejl finder også øvelsen
  const forgiving = new Set(
    q ? searchExercises(state, q).filter((h) => h.reason === 'alias' || h.reason === 'typo').map((h) => h.exercise.id) : [],
  );
  const has = (text: string | undefined) => !!text && normalizeSearch(text).includes(q);
  const out: HistoryMatch[] = [];
  const workouts = [...state.history].sort((a, b) => b.startedAt - a.startedAt);
  for (const w of workouts) {
    if (opts.templateId && w.templateId !== opts.templateId) continue;
    if (!q) {
      out.push({ workout: w, matched: [] });
      continue;
    }
    const matched: HistoryMatchExercise[] = w.exercises
      .filter((we) => (names.get(we.exerciseId) ?? '').includes(q) || forgiving.has(we.exerciseId))
      .map((we) => ({ weId: we.id, exerciseId: we.exerciseId, best: bestSet(we.sets) }));
    if (matched.length || has(w.name) || has(w.note) || w.exercises.some((we) => has(we.note))) {
      out.push({ workout: w, matched });
    }
  }
  return out;
}

/** Skabeloner med mindst én afsluttet træning i historikken, i skabelonernes rækkefølge (filterknapper, #232) */
export function historyTemplates(state: Pick<AppState, 'history' | 'templates'>): { id: string; name: string }[] {
  const used = new Set(state.history.map((w) => w.templateId).filter(Boolean));
  return state.templates.filter((t) => used.has(t.id)).map((t) => ({ id: t.id, name: t.name }));
}
