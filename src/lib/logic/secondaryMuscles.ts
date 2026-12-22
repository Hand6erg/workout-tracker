// Secondary (helper) muscles per exercise (#568).

import { LIBRARY_INFO } from '../exerciseLibrary';
import { MUSCLES } from '../types';
import type { Exercise, Muscle } from '../types';

/** Faste hjælpemuskler for de indbyggede øvelser. Den primære muskel står aldrig her. */
const SEED_SECONDARY: Record<string, Muscle[]> = {
  bench: ['Arme', 'Skuldre'],
  'incline-db': ['Skuldre', 'Arme'],
  dips: ['Arme', 'Skuldre'],
  'cable-fly': ['Skuldre'],
  deadlift: ['Ben'],
  pullup: ['Arme'],
  row: ['Arme'],
  'lat-pulldown': ['Arme'],
  'face-pull': ['Ryg'],
  squat: ['Mave'],
  rdl: ['Ryg'],
  'leg-press': [],
  lunge: ['Mave'],
  'leg-curl': [],
  'leg-ext': [],
  calf: [],
  ohp: ['Arme'],
  lateral: [],
  curl: [],
  hammer: [],
  pushdown: [],
  skullcrusher: [],
  plank: ['Skuldre'],
  'dead-hang': ['Arme'],
  'farmers-walk': ['Ryg', 'Mave'],
  rower: ['Ben', 'Arme'],
  crunch: [],
};

export function isMuscle(m: unknown): m is Muscle {
  return typeof m === 'string' && (MUSCLES as string[]).includes(m);
}

/** Musklerne i alfabetisk rækkefølge (Arme, Ben, Bryst, Mave, Ryg, Skuldre) */
const SORTED_MUSCLES = [...MUSCLES].sort((a, b) => a.localeCompare(b, 'da'));

/** Kendte muskler uden dubletter og uden den primære, i alfabetisk rækkefølge */
export function cleanSecondaryMuscles(list: unknown, primary: Muscle): Muscle[] {
  if (!Array.isArray(list)) return [];
  const wanted = new Set(list.filter(isMuscle));
  return SORTED_MUSCLES.filter((m) => m !== primary && wanted.has(m));
}

export interface ExerciseMuscles {
  primary: Muscle;
  secondary: Muscle[];
}

/** Primær og sekundære muskler for en øvelse. Indbyggede har en fast liste; egne bruger det valgte. */
export function musclesOf(ex: Pick<Exercise, 'id' | 'muscle' | 'custom' | 'secondaryMuscles'>): ExerciseMuscles {
  const primary = ex.muscle;
  const list = ex.custom ? ex.secondaryMuscles : (SEED_SECONDARY[ex.id] ?? LIBRARY_INFO[ex.id]?.secondary ?? ex.secondaryMuscles);
  return { primary, secondary: cleanSecondaryMuscles(list, primary) };
}

/** Fx "Primær: Bryst · Sekundær: Arme, Skuldre" (uden sekundære: kun "Primær: Bryst") */
export function musclesText(ex: Pick<Exercise, 'id' | 'muscle' | 'custom' | 'secondaryMuscles'>): string {
  const { primary, secondary } = musclesOf(ex);
  return secondary.length ? `Primær: ${primary} · Sekundær: ${secondary.join(', ')}` : `Primær: ${primary}`;
}
