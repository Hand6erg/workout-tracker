import { describe, expect, it } from 'vitest';
import {
  hiddenExercises,
  hideUnlessSearched,
  pickerGroups,
  searchExercises,
  swapSuggestions,
  initialState,
  isExerciseHidden,
  lifetimeStats,
  loadState,
  mergeStates,
  personalRecords,
  reducer,
  trackedReducer,
  visibleExercises,
} from './logic';
import type { AppState } from './types';

const T0 = Date.UTC(2026, 0, 5, 10);

function logged(exerciseId: string, base: AppState = initialState()): AppState {
  let s = reducer(base, { type: 'START_WORKOUT', now: T0 });
  s = reducer(s, { type: 'ADD_EXERCISES', exerciseIds: [exerciseId] });
  const we = s.active!.exercises[0];
  s = reducer(s, { type: 'UPDATE_SET', weId: we.id, setId: we.sets[0].id, patch: { weight: '100', reps: '8' } });
  s = reducer(s, { type: 'TOGGLE_SET', weId: we.id, setId: we.sets[0].id, now: T0 });
  return reducer(s, { type: 'FINISH_WORKOUT', now: T0 });
}

describe('skjul øvelser (#652)', () => {
  it('skjuler Benpres fra den synlige liste, men beholder historik og rekorder; vis igen bringer den tilbage', () => {
    const before = logged('leg-press');
    const recordsBefore = personalRecords(before, 'leg-press');
    const s = reducer(before, { type: 'SET_EXERCISE_HIDDEN', exerciseId: 'leg-press', hidden: true });
    expect(isExerciseHidden(s, 'leg-press')).toBe(true);
    expect(visibleExercises(s).some((e) => e.id === 'leg-press')).toBe(false);
    expect(hiddenExercises(s).map((e) => e.id)).toEqual(['leg-press']);
    expect(s.history).toBe(before.history);
    expect(personalRecords(s, 'leg-press')).toEqual(recordsBefore);
    const shown = reducer(s, { type: 'SET_EXERCISE_HIDDEN', exerciseId: 'leg-press', hidden: false });
    expect(isExerciseHidden(shown, 'leg-press')).toBe(false);
    expect(visibleExercises(shown).length).toBe(before.exercises.length);
    expect(shown.exercises.find((e) => e.id === 'leg-press')).not.toHaveProperty('hidden');
  });

  it('virker også for egne øvelser; ukendt øvelse eller uændret flag ændrer intet', () => {
    let s = reducer(initialState(), { type: 'ADD_CUSTOM_EXERCISE', id: 'mine', name: 'Min', muscle: 'Ben', equipment: 'Stang' });
    s = reducer(s, { type: 'SET_EXERCISE_HIDDEN', exerciseId: 'mine', hidden: true });
    expect(isExerciseHidden(s, 'mine')).toBe(true);
    expect(reducer(s, { type: 'SET_EXERCISE_HIDDEN', exerciseId: 'mine', hidden: true })).toBe(s);
    expect(reducer(s, { type: 'SET_EXERCISE_HIDDEN', exerciseId: 'ukendt', hidden: true })).toBe(s);
    expect(isExerciseHidden(s, 'ukendt')).toBe(false);
  });

  it('en skjult øvelse i en skabelon og i den aktive træning vises stadig og tæller i statistik', () => {
    let s = reducer(initialState(), { type: 'START_WORKOUT', now: T0 });
    s = reducer(s, { type: 'ADD_EXERCISES', exerciseIds: ['leg-press'] });
    const tplBefore = s.templates;
    s = reducer(s, { type: 'SET_EXERCISE_HIDDEN', exerciseId: 'leg-press', hidden: true });
    expect(s.active!.exercises.map((e) => e.exerciseId)).toEqual(['leg-press']);
    expect(s.templates).toBe(tplBefore);
    const we = s.active!.exercises[0];
    s = reducer(s, { type: 'UPDATE_SET', weId: we.id, setId: we.sets[0].id, patch: { weight: '100', reps: '8' } });
    s = reducer(s, { type: 'TOGGLE_SET', weId: we.id, setId: we.sets[0].id, now: T0 });
    s = reducer(s, { type: 'FINISH_WORKOUT', now: T0 });
    expect(lifetimeStats(s.history, 'leg-press', s)?.workouts).toBe(1);
    expect(personalRecords(s, 'leg-press').heaviest?.weight).toBe(100);
  });

  it('flaget flettes mellem to enheder efter updatedAt (nyeste vinder)', () => {
    const base = initialState();
    const phone = trackedReducer(base, { type: 'SET_EXERCISE_HIDDEN', exerciseId: 'leg-press', hidden: true, at: 100 });
    expect(phone.exercises.find((e) => e.id === 'leg-press')?.updatedAt).toBe(100);
    expect(isExerciseHidden(mergeStates(base, phone), 'leg-press')).toBe(true);
    const laptop = trackedReducer(phone, { type: 'SET_EXERCISE_HIDDEN', exerciseId: 'leg-press', hidden: false, at: 200 });
    expect(isExerciseHidden(mergeStates(phone, laptop), 'leg-press')).toBe(false);
    expect(isExerciseHidden(mergeStates(laptop, phone), 'leg-press')).toBe(false);
  });

  it('gamle data uden hidden indlæses uændret med intet skjult, og flaget overlever gem/indlæs', () => {
    const old = loadState(JSON.stringify({ version: 1, exercises: [], templates: [], history: [], active: null, rest: null, restSeconds: 90 }));
    expect(hiddenExercises(old)).toEqual([]);
    const s = reducer(old, { type: 'SET_EXERCISE_HIDDEN', exerciseId: 'leg-press', hidden: true });
    expect(isExerciseHidden(loadState(JSON.stringify(s)), 'leg-press')).toBe(true);
  });
});

describe('skjulte øvelser i vælgerne (#654)', () => {
  it('uden søgning er Benpres væk; søger man "benpres", findes den', () => {
    const s = reducer(initialState(), { type: 'SET_EXERCISE_HIDDEN', exerciseId: 'leg-press', hidden: true });
    expect(hideUnlessSearched(searchExercises(s, ''), '').some((h) => h.exercise.id === 'leg-press')).toBe(false);
    expect(hideUnlessSearched(searchExercises(s, 'benpres'), 'benpres').some((h) => h.exercise.id === 'leg-press')).toBe(true);
  });

  it('"Byt øvelse" foreslår aldrig en skjult øvelse', () => {
    const base = initialState();
    const leg = base.exercises.find((e) => e.id === 'leg-press')!;
    const other = base.exercises.find((e) => e.muscle === leg.muscle && e.id !== 'leg-press')!;
    expect(swapSuggestions(base, other.id, null).some((e) => e.id === 'leg-press')).toBe(true);
    const s = reducer(base, { type: 'SET_EXERCISE_HIDDEN', exerciseId: 'leg-press', hidden: true });
    expect(swapSuggestions(s, other.id, null).some((e) => e.id === 'leg-press')).toBe(false);
  });

  it('skjulte øvelser står hverken under favoritter eller senest brugt', () => {
    let s = logged('leg-press');
    s = { ...s, favorites: ['leg-press'] };
    expect(pickerGroups(s).favorites).toEqual(['leg-press']);
    s = reducer(s, { type: 'SET_EXERCISE_HIDDEN', exerciseId: 'leg-press', hidden: true });
    expect(pickerGroups(s)).toEqual({ favorites: [], recent: [] });
  });
});
