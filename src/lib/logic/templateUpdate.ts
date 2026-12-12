// Update template 1/3 (#488): find what changed between a finished workout and the template it
// was started from, and save the chosen changes back into the template.

import type { AppState, Template, TemplateExercise, Workout } from '../types';
import { isWorkSet } from './core';

export type TemplateChange =
  /** En øvelse lavet i træningen, men ikke i skabelonen, fx "+ Face pull (3 sæt)" */
  | { id: string; kind: 'add'; exerciseId: string; sets: number }
  /** En øvelse i skabelonen, der slet ikke blev lavet, fx "− Dips" */
  | { id: string; kind: 'remove'; exerciseId: string }
  /** Et andet antal udførte sæt, fx "Bænkpres 3 → 4 sæt" */
  | { id: string; kind: 'sets'; exerciseId: string; from: number; to: number };

/** Udførte arbejdssæt (ikke opvarmning, ikke tomme) pr. øvelse, i træningens rækkefølge */
function doneSets(w: Workout): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of w.exercises) {
    const n = e.sets.filter(isWorkSet).length;
    if (n > 0) out.set(e.exerciseId, (out.get(e.exerciseId) ?? 0) + n);
  }
  return out;
}

function findWorkout(state: AppState, workoutId: string): Workout | undefined {
  return state.history.find((w) => w.id === workoutId) ?? (state.active?.id === workoutId ? state.active : undefined);
}

function templateOf(state: AppState, w: Workout | undefined): Template | undefined {
  return w?.templateId ? state.templates.find((t) => t.id === w.templateId) : undefined;
}

/**
 * Forskelle mellem en træning og skabelonen, den blev startet fra (#488): tilføjede øvelser, øvelser der
 * ikke blev lavet, og et andet antal sæt. Byt og ny rækkefølge er ikke med (de har deres egne knapper).
 * En træning uden (eksisterende) skabelon giver en tom liste.
 */
export function templateChanges(state: AppState, workoutId: string): TemplateChange[] {
  const w = findWorkout(state, workoutId);
  const tpl = templateOf(state, w);
  if (!w || !tpl) return [];
  const done = doneSets(w);
  const planned = new Map<string, number>();
  for (const e of tpl.exercises) planned.set(e.exerciseId, (planned.get(e.exerciseId) ?? 0) + e.sets);
  const changes: TemplateChange[] = [];
  for (const [exerciseId, from] of planned) {
    const to = done.get(exerciseId);
    if (to === undefined) changes.push({ id: `remove:${exerciseId}`, kind: 'remove', exerciseId });
    else if (to !== from) changes.push({ id: `sets:${exerciseId}`, kind: 'sets', exerciseId, from, to });
  }
  for (const [exerciseId, sets] of done) {
    if (!planned.has(exerciseId)) changes.push({ id: `add:${exerciseId}`, kind: 'add', exerciseId, sets });
  }
  return changes;
}

/** Skabelonen med de valgte ændringer – eller null, hvis intet ændres (#488) */
export function applyTemplateChanges(state: AppState, workoutId: string, changeIds: string[]): Template | null {
  const w = findWorkout(state, workoutId);
  const tpl = templateOf(state, w);
  if (!w || !tpl) return null;
  const wanted = new Set(changeIds);
  const chosen = templateChanges(state, workoutId).filter((c) => wanted.has(c.id));
  if (!chosen.length) return null;
  let exercises: TemplateExercise[] = tpl.exercises;
  for (const c of chosen) {
    if (c.kind === 'remove') exercises = exercises.filter((e) => e.exerciseId !== c.exerciseId);
    else if (c.kind === 'add') {
      const we = w.exercises.find((e) => e.exerciseId === c.exerciseId);
      exercises = [
        ...exercises,
        {
          exerciseId: c.exerciseId,
          sets: c.sets,
          ...(we?.repMin !== undefined && we?.repMax !== undefined ? { repMin: we.repMin, repMax: we.repMax } : {}),
          ...(we?.variation ? { variation: we.variation } : {}),
        },
      ];
    } else {
      // Flere forekomster af samme øvelse: den sidste får forskellen, men aldrig under 1 sæt
      const idx = exercises.map((e) => e.exerciseId).lastIndexOf(c.exerciseId);
      const others = c.from - exercises[idx].sets;
      exercises = exercises.map((e, k) => (k === idx ? { ...e, sets: Math.max(1, c.to - others) } : e));
    }
  }
  return { ...tpl, exercises };
}

/** En ændring i almindeligt dansk (#489): "+ Face pull (3 sæt)", "Bænkpres 3 → 4 sæt", "− Dips" */
export function templateChangeText(c: TemplateChange, name: string): string {
  if (c.kind === 'add') return `+ ${name} (${c.sets} sæt)`;
  if (c.kind === 'remove') return `− ${name}`;
  return `${name} ${c.from} → ${c.to} sæt`;
}
