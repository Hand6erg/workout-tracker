// Exercise order in a workout and changes vs. the template.

import type { AppState, Energy, SetEntry, SetTag, Workout, WorkoutExercise } from '../types';

/* ---------- Flyt øvelser (#375) ---------- */

/** Deler en liste i blokke: et supersæt (øvelser i træk med samme supersetId) er én blok, ellers én øvelse pr. blok */
function exerciseBlocks<T extends { supersetId?: string }>(list: T[]): T[][] {
  const blocks: T[][] = [];
  for (const e of list) {
    const last = blocks[blocks.length - 1];
    if (last && e.supersetId && last[0].supersetId === e.supersetId) last.push(e);
    else blocks.push([e]);
  }
  return blocks;
}

/**
 * Flytter øvelsen (og hele dens supersæt) én plads op eller ned. Et nabo-supersæt springes over som én blok,
 * så øvelsen aldrig lander midt i det. Første op / sidste ned (eller ukendt id) giver samme liste tilbage.
 */
export function moveExerciseBlock<T extends { id: string; supersetId?: string }>(
  list: T[],
  weId: string,
  direction: 'up' | 'down',
): T[] {
  const blocks = exerciseBlocks(list);
  const i = blocks.findIndex((b) => b.some((e) => e.id === weId));
  const j = direction === 'up' ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= blocks.length) return list;
  [blocks[i], blocks[j]] = [blocks[j], blocks[i]];
  return blocks.flat();
}

/** Kan øvelsen flyttes op/ned? (til at skjule knapperne i kanten) */
export function canMoveExercise(list: { id: string; supersetId?: string }[], weId: string, direction: 'up' | 'down'): boolean {
  return moveExerciseBlock(list, weId, direction) !== list;
}

/* ---------- Hop til næste sæt (#389) ---------- */

/** Et sæt at hoppe til: øvelsen i træningen og sættets id */
export interface SetRef {
  weId: string;
  setId: string;
}

/** Sættene i en blok i den rækkefølge, man tager dem: runde for runde på tværs af et supersæt */
function blockSetOrder(block: WorkoutExercise[]): (SetRef & { done: boolean })[] {
  const out: (SetRef & { done: boolean })[] = [];
  const rounds = Math.max(0, ...block.map((e) => e.sets.length));
  for (let k = 0; k < rounds; k++) {
    for (const e of block) {
      const set = e.sets[k];
      if (set) out.push({ weId: e.id, setId: set.id, done: set.done });
    }
  }
  return out;
}

/** Det første sæt i træningens rækkefølge (blok for blok, supersæt runde for runde), der opfylder `match` (#575) */
export function firstSetInOrder(workout: Pick<Workout, 'exercises'>, match: (s: SetEntry) => boolean): SetRef | null {
  for (const bl of exerciseBlocks(workout.exercises)) {
    const rounds = Math.max(0, ...bl.map((e) => e.sets.length));
    for (let k = 0; k < rounds; k++) {
      for (const e of bl) {
        const set = e.sets[k];
        if (set && match(set)) return { weId: e.id, setId: set.id };
      }
    }
  }
  return null;
}

/**
 * Næste ufærdige sæt efter det sæt, der lige er krydset af (#389): først resten af øvelsen (i et supersæt
 * skiftes der mellem øvelserne runde for runde), så den næste øvelse med ufærdige sæt, og til sidst evt.
 * ufærdige sæt længere oppe. null = alle sæt er færdige (eller sættet findes ikke).
 */
export function nextUnfinishedSet(workout: Pick<Workout, 'exercises'>, weId: string, setId: string): SetRef | null {
  const blocks = exerciseBlocks(workout.exercises);
  const b = blocks.findIndex((bl) => bl.some((e) => e.id === weId));
  if (b < 0) return null;
  const order = blockSetOrder(blocks[b]);
  const i = order.findIndex((r) => r.weId === weId && r.setId === setId);
  if (i < 0) return null;
  const pick = (r: (SetRef & { done: boolean }) | undefined) => (r ? { weId: r.weId, setId: r.setId } : null);
  const sameBlock = order.slice(i + 1).find((r) => !r.done);
  if (sameBlock) return pick(sameBlock);
  for (const bl of [...blocks.slice(b + 1), ...blocks.slice(0, b)]) {
    const r = blockSetOrder(bl).find((x) => !x.done);
    if (r) return pick(r);
  }
  return pick(order.slice(0, i).find((r) => !r.done));
}

/**
 * Er øvelsernes rækkefølge i træningen en anden end i dens skabelon? (#375)
 * Kun øvelser, der findes begge steder, sammenlignes – tilføjede eller fjernede øvelser tæller ikke som flytning.
 */
export function orderDiffersFromTemplate(state: AppState, workout: Workout): boolean {
  const tpl = workout.templateId ? state.templates.find((t) => t.id === workout.templateId) : undefined;
  if (!tpl) return false;
  const inTpl = new Set(tpl.exercises.map((e) => e.exerciseId));
  const inWorkout = new Set(workout.exercises.map((e) => e.exerciseId));
  const a = workout.exercises.map((e) => e.exerciseId).filter((id) => inTpl.has(id));
  const b = tpl.exercises.map((e) => e.exerciseId).filter((id) => inWorkout.has(id));
  return a.length !== b.length || a.some((id, k) => id !== b[k]);
}

/**
 * Skabelonens øvelses-id'er i træningens rækkefølge (#377) – klar til REORDER_TEMPLATE.
 * Øvelser, der findes begge steder, bytter plads, så de følger træningen; øvelser kun i skabelonen bliver,
 * hvor de er, og øvelser kun i træningen ignoreres. null = ingen skabelon eller ingen ændring.
 */
export function templateOrderFromWorkout(state: AppState, workout: Workout): string[] | null {
  const tpl = workout.templateId ? state.templates.find((t) => t.id === workout.templateId) : undefined;
  if (!tpl) return null;
  const left = new Map<string, number>();
  for (const e of tpl.exercises) left.set(e.exerciseId, (left.get(e.exerciseId) ?? 0) + 1);
  const seq: string[] = [];
  for (const e of workout.exercises) {
    const n = left.get(e.exerciseId) ?? 0;
    if (n > 0) {
      seq.push(e.exerciseId);
      left.set(e.exerciseId, n - 1);
    }
  }
  const take = new Map<string, number>();
  for (const id of seq) take.set(id, (take.get(id) ?? 0) + 1);
  let k = 0;
  const out = tpl.exercises.map((e) => {
    const n = take.get(e.exerciseId) ?? 0;
    if (n <= 0) return e.exerciseId;
    take.set(e.exerciseId, n - 1);
    return seq[k++];
  });
  return out.some((id, i) => id !== tpl.exercises[i].exerciseId) ? out : null;
}

/* ---------- Reducer ---------- */

/** Handlinger på en træning, der også virker på kladden (`edit: true`) i stedet for den aktive træning */
export type WorkoutChange =
  | { type: 'CONFIRM_SET'; weId: string; setId: string; workoutId?: string }
  | { type: 'BUMP_WEIGHT'; weId: string; setId: string; dir: 1 | -1 }
  /** Back-off (#466): udfyld de tomme sæt efter topsættet med topvægten − øvelsens procent */
  | { type: 'FILL_BACK_OFF'; weId: string }
  | { type: 'RENAME_WORKOUT'; name: string }
  | { type: 'SET_EXERCISE_NOTE'; weId: string; note: string }
  /** Variant af en øvelse i træningen (#479); tom tekst = ingen variant */
  | { type: 'SET_EXERCISE_VARIATION'; weId: string; variation: string }
  /** Løftetempo på en øvelse i træningen (#561), fx "3-1-1-0"; null = intet tempo. Ugyldigt tempo ignoreres. */
  | { type: 'SET_EXERCISE_TEMPO'; weId: string; tempo: string | null }
  /** Metronomens talte reps (#562) i øvelsens næste ikke-afkrydsede sæt */
  | { type: 'FILL_TEMPO_REPS'; weId: string; reps: number }
  | { type: 'SET_WORKOUT_NOTE'; note: string }
  | { type: 'ADD_EXERCISES'; exerciseIds: string[] }
  | { type: 'REMOVE_EXERCISE'; weId: string }
  | { type: 'SWAP_EXERCISE'; weId: string; exerciseId: string }
  | { type: 'LINK_SUPERSET'; weId: string }
  | { type: 'UNLINK_SUPERSET'; weId: string }
  /** Flyt en øvelse (eller hele dens supersæt) én plads op eller ned (#375) */
  | { type: 'MOVE_EXERCISE'; weId: string; direction: 'up' | 'down' }
  | { type: 'ADD_SET'; weId: string }
  | { type: 'ADD_WARMUP_SETS'; weId: string; barWeight?: number }
  | { type: 'APPLY_HINT'; weId: string; weight: number; reps: number; seconds?: number; meters?: number }
  /** "Let uge" (#361): fyld de tomme arbejdssæt med den lette vægt (kg-tekst) og markér træningen som let uge */
  | { type: 'APPLY_DELOAD'; weId: string; weight: string; reps: number }
  | { type: 'REMOVE_SET'; weId: string; setId: string }
  | { type: 'UPDATE_SET'; weId: string; setId: string; patch: Partial<Omit<SetEntry, 'id'>> }
  | { type: 'TOGGLE_SET'; weId: string; setId: string; now: number }
  | { type: 'START_SET_TIMER'; weId: string; setId: string; now: number }
  | { type: 'STOP_SET_TIMER'; weId: string; setId: string; now: number }
  /** Sæt-mærke (#243): sæt eller fjern (tag: null) drop/failure/AMRAP på et sæt */
  | { type: 'SET_SET_TAG'; weId: string; setId: string; tag: SetTag | null }
  /** Note on a single set (#644); empty text removes it, max 80 characters */
  | { type: 'SET_SET_NOTE'; weId: string; setId: string; note: string }
  /** Indsætter et drop-sæt lige under sættet med ~20 % lettere vægt (#243) */
  | { type: 'ADD_DROP_SET'; weId: string; setId: string }
  /** Gør et sæt til opvarmning eller tilbage til arbejdssæt (#244). Opvarmning fjerner et evt. mærke. */
  | { type: 'SET_SET_WARMUP'; weId: string; setId: string; warmup: boolean }
  /** Slå "Let uge" til/fra på træningen (#362) */
  | { type: 'SET_DELOAD'; on: boolean }
  /**
   * Hvordan træningen føltes (#381). `undefined` = uændret, `null` = ryd. Ugyldige værdier ignoreres.
   * Med `workoutId` rettes en afsluttet træning i historikken; ellers den aktive træning (eller kladden med `edit`).
   */
  | { type: 'SET_WORKOUT_FEELING'; workoutId?: string; feeling?: number | null; energy?: Energy | null };

export const WORKOUT_CHANGES = new Set<string>([
  'RENAME_WORKOUT',
  'SET_EXERCISE_NOTE',
  'SET_EXERCISE_VARIATION',
  'SET_EXERCISE_TEMPO',
  'FILL_TEMPO_REPS',
  'SET_WORKOUT_NOTE',
  'ADD_EXERCISES',
  'REMOVE_EXERCISE',
  'SWAP_EXERCISE',
  'LINK_SUPERSET',
  'UNLINK_SUPERSET',
  'MOVE_EXERCISE',
  'ADD_SET',
  'ADD_WARMUP_SETS',
  'APPLY_HINT',
  'REMOVE_SET',
  'UPDATE_SET',
  'BUMP_WEIGHT',
  'FILL_BACK_OFF',
  'CONFIRM_SET',
  'TOGGLE_SET',
  'START_SET_TIMER',
  'STOP_SET_TIMER',
  'SET_SET_TAG',
  'SET_SET_NOTE',
  'ADD_DROP_SET',
  'SET_SET_WARMUP',
  'SET_DELOAD',
  'SET_WORKOUT_FEELING',
] satisfies WorkoutChange['type'][]);
