import type { AppState, Exercise } from '../types';

// Skjul øvelser (#652): en øvelse, man aldrig bruger, kan skjules fra lister og vælgere.
// Skjul rører aldrig historik, rekorder, skabeloner eller den aktive træning – det er kun et flag på øvelsen.

/** Er øvelsen skjult? Ukendt øvelse = ikke skjult. */
export function isExerciseHidden(state: Pick<AppState, 'exercises'>, exerciseId: string): boolean {
  return state.exercises.find((e) => e.id === exerciseId)?.hidden === true;
}

/** Øvelseslisten uden skjulte øvelser */
export function visibleExercises(state: Pick<AppState, 'exercises'>): Exercise[] {
  return state.exercises.filter((e) => !e.hidden);
}

/** Kun de skjulte øvelser */
export function hiddenExercises(state: Pick<AppState, 'exercises'>): Exercise[] {
  return state.exercises.filter((e) => e.hidden);
}

/** Sætter eller fjerner skjul-flaget. Samme øvelse tilbage, hvis intet ændres. */
export function withHidden(ex: Exercise, hidden: boolean): Exercise {
  if (!!ex.hidden === hidden) return ex;
  const { hidden: _old, ...base } = ex;
  return hidden ? { ...base, hidden: true } : base;
}

/**
 * Vælgerne "Tilføj øvelser" og "Byt øvelse" (#654): uden søgning er skjulte øvelser ude af listen;
 * søger man på navnet, findes de stadig (markeret "skjult"), så de kan tilføjes alligevel.
 */
export function hideUnlessSearched<T extends { exercise: Exercise }>(hits: T[], query: string): T[] {
  return query.trim() ? hits : hits.filter((h) => !h.exercise.hidden);
}
