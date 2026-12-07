// Workout progress: sets done vs. planned (#575).

import type { SetEntry, Workout } from '../types';
import { firstSetInOrder, type SetRef } from './order';

export interface WorkoutProgress {
  done: number;
  total: number;
}

/** Arbejdssæt: opvarmning tæller ikke med, drop-sæt, tids- og distancesæt gør */
const isWorkSet = (s: SetEntry) => !s.warmup;

/** Afkrydsede sæt ud af alle sæt i træningen – uden opvarmningssæt */
export function workoutProgress(workout: Pick<Workout, 'exercises'>): WorkoutProgress {
  let done = 0;
  let total = 0;
  for (const e of workout.exercises) {
    for (const s of e.sets) {
      if (!isWorkSet(s)) continue;
      total++;
      if (s.done) done++;
    }
  }
  return { done, total };
}

/** Det første ufærdige arbejdssæt i træningens rækkefølge (supersæt runde for runde), eller null */
export function firstUnfinishedSet(workout: Pick<Workout, 'exercises'>): SetRef | null {
  return firstSetInOrder(workout, (s) => isWorkSet(s) && !s.done);
}

/** Antal planlagte sæt gemt på en afsluttet træning – kun et gyldigt heltal, ellers undefined (gamle data) */
export function plannedSetsOf(workout: Pick<Workout, 'plannedSets'>): number | undefined {
  const n = workout.plannedSets;
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 ? n : undefined;
}

/** "Du nåede 18 af 20 planlagte sæt" / "Du nåede alle 20 planlagte sæt 💪" – null uden planlagte sæt */
export function progressSummaryText(workout: Pick<Workout, 'exercises' | 'plannedSets'>): string | null {
  const planned = plannedSetsOf(workout);
  if (!planned) return null;
  const done = workoutProgress(workout).done;
  if (done >= planned) return `Du nåede alle ${planned} planlagte sæt 💪`;
  return `Du nåede ${done} af ${planned} planlagte sæt`;
}
