// Exercise variations 1/4 (#479): "Pause", "Smalt greb" … on a workout exercise without creating a new exercise.

import type { AppState, WorkoutExercise } from '../types';

/** Indbyggede varianter, der vises som hurtigvalg */
export const VARIATION_PRESETS = ['Pause', 'Smalt greb', 'Bredt greb', 'Bred stand', 'Tempo'] as const;

/** Længste tilladte variant-tekst */
export const VARIATION_MAX = 24;

/** Rens en variant: trim, saml mellemrum, maks. længde. Tom tekst (eller ikke-tekst) = ingen variant. */
export function cleanVariation(v: unknown): string {
  if (typeof v !== 'string') return '';
  return v.replace(/\s+/g, ' ').trim().slice(0, VARIATION_MAX).trim();
}

/** "Bænkpres · Pause" – uden variant blot navnet */
export function exerciseLabel(name: string, variation?: string): string {
  const v = cleanVariation(variation);
  return v ? `${name} · ${v}` : name;
}

/** Sæt eller fjern varianten på en øvelse i træningen. Samme værdi giver samme objekt. */
export function withVariation(we: WorkoutExercise, variation: string): WorkoutExercise {
  const clean = cleanVariation(variation);
  if (clean === (we.variation ?? '')) return we;
  const { variation: _old, ...rest } = we;
  return clean ? { ...rest, variation: clean } : rest;
}

/**
 * Varianterne du har brugt til en øvelse i afsluttede træninger, mest brugt først
 * (ved lige mange: senest brugt først). Store/små bogstaver tæller som samme variant.
 */
export function variationsUsed(state: Pick<AppState, 'history'>, exerciseId: string): string[] {
  const seen = new Map<string, { label: string; count: number; last: number }>();
  for (const w of state.history) {
    for (const e of w.exercises) {
      if (e.exerciseId !== exerciseId) continue;
      const v = cleanVariation(e.variation);
      if (!v) continue;
      const key = v.toLowerCase();
      const hit = seen.get(key);
      if (hit) {
        hit.count++;
        if (w.startedAt > hit.last) {
          hit.last = w.startedAt;
          hit.label = v;
        }
      } else seen.set(key, { label: v, count: 1, last: w.startedAt });
    }
  }
  return [...seen.values()].sort((a, b) => b.count - a.count || b.last - a.last).map((x) => x.label);
}

/** Rens varianter i gemte træninger (#479): ugyldige eller tomme varianter fjernes. Uændrede træninger beholdes som de er. */
export function cleanWorkoutVariations<W extends { exercises: WorkoutExercise[] }>(w: W): W {
  if (!Array.isArray(w?.exercises) || !w.exercises.some((e) => e && 'variation' in e)) return w;
  return { ...w, exercises: w.exercises.map((e) => (e && 'variation' in e ? withVariation(e, String(cleanVariation(e.variation))) : e)) };
}
