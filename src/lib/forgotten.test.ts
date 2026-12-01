import { describe, expect, it } from 'vitest';
import { forgottenExercises, forgottenNudge, initialState, loadState, mergeStates, reducer } from './logic';
import type { AppState } from './types';

const DAY = 86_400_000;
const WEEK = 7 * DAY;
const T0 = Date.UTC(2026, 0, 5, 10);

/** Logger en færdig træning med øvelserne (ét sæt hver, valgfrit kun opvarmning) */
function logged(base: AppState, exerciseIds: string[], at: number, warmup = false): AppState {
  let s = reducer(base, { type: 'START_WORKOUT', now: at });
  s = reducer(s, { type: 'ADD_EXERCISES', exerciseIds });
  for (const we of s.active!.exercises) {
    const set = we.sets[0];
    s = reducer(s, { type: 'UPDATE_SET', weId: we.id, setId: set.id, patch: { weight: '50', reps: '8' } });
    if (warmup) s = reducer(s, { type: 'SET_SET_WARMUP', weId: we.id, setId: set.id, warmup: true });
    s = reducer(s, { type: 'TOGGLE_SET', weId: we.id, setId: set.id, now: at });
  }
  return reducer(s, { type: 'FINISH_WORKOUT', now: at + 3_600_000 });
}

/** 3× bench + squat, 2× row, og deadlift 3× hvor den sidste er i sidste uge */
function history(): AppState {
  let s = initialState();
  s = logged(s, ['bench', 'squat', 'row', 'deadlift'], T0);
  s = logged(s, ['bench', 'squat', 'row', 'deadlift'], T0 + 2 * DAY);
  s = logged(s, ['bench'], T0 + 4 * DAY);
  s = logged(s, ['squat'], T0 + 9 * DAY);
  s = logged(s, ['deadlift'], T0 + 9 * DAY + 6 * WEEK - DAY);
  return s;
}
const NOW = T0 + 4 * DAY + 6 * WEEK + DAY;

describe('forgottenExercises (#450)', () => {
  it('lists staples not done for 4+ weeks, but not rare or recent ones', () => {
    const list = forgottenExercises(history(), NOW);
    expect(list.map((x) => x.exerciseId)).toEqual(['bench', 'squat']);
    const bench = list[0];
    expect(bench.weeksAgo).toBe(6);
    expect(bench.times).toBe(3);
    expect(bench.lastAt).toBe(T0 + 4 * DAY + 3_600_000);
    // row: kun 2 gange; deadlift: lavet i sidste uge
    expect(list.some((x) => x.exerciseId === 'row' || x.exerciseId === 'deadlift')).toBe(false);
  });

  it('needs 4 full weeks', () => {
    const s = history();
    expect(forgottenExercises(s, T0 + 4 * DAY + 3_600_000 + 4 * WEEK - 1).map((x) => x.exerciseId)).toEqual([]);
    expect(forgottenExercises(s, T0 + 4 * DAY + 3_600_000 + 4 * WEEK).map((x) => x.exerciseId)).toEqual(['bench']);
  });

  it('ignores warm-up-only workouts and unfinished workouts', () => {
    let s = initialState();
    s = logged(s, ['bench'], T0);
    s = logged(s, ['bench'], T0 + DAY);
    s = logged(s, ['bench'], T0 + 2 * DAY, true);
    expect(forgottenExercises(s, T0 + 10 * WEEK)).toEqual([]);
    s = logged(s, ['bench'], T0 + 3 * DAY);
    expect(forgottenExercises(s, T0 + 10 * WEEK).map((x) => x.times)).toEqual([3]);
    const active = reducer(reducer(s, { type: 'START_WORKOUT', now: T0 + 10 * WEEK }), { type: 'ADD_EXERCISES', exerciseIds: ['bench'] });
    expect(forgottenExercises(active, T0 + 10 * WEEK)).toHaveLength(1);
  });

  it('sorts longest ago first and leaves dropped exercises out until they are un-dropped', () => {
    let s = history();
    expect(forgottenExercises(s, NOW)[0].lastAt).toBeLessThan(forgottenExercises(s, NOW)[1].lastAt);
    s = reducer(s, { type: 'DROP_EXERCISE', exerciseId: 'bench' });
    expect(s.droppedExercises).toEqual(['bench']);
    expect(forgottenExercises(s, NOW).map((x) => x.exerciseId)).toEqual(['squat']);
    expect(reducer(s, { type: 'DROP_EXERCISE', exerciseId: 'bench' })).toBe(s);
    expect(reducer(s, { type: 'DROP_EXERCISE', exerciseId: 'nope' })).toBe(s);
    s = reducer(s, { type: 'UNDROP_EXERCISE', exerciseId: 'bench' });
    expect(s.droppedExercises).toEqual([]);
    expect(forgottenExercises(s, NOW).map((x) => x.exerciseId)).toEqual(['bench', 'squat']);
  });
});

describe('forgottenNudge (#450)', () => {
  it('picks the most-done forgotten exercise, or null', () => {
    let s = history();
    s = logged(s, ['squat'], T0 + 10 * DAY);
    // squat: 4 gange, bench: 3 gange
    expect(forgottenNudge(s, NOW + WEEK)?.exerciseId).toBe('squat');
    expect(forgottenNudge(initialState(), NOW)).toBeNull();
    expect(forgottenNudge(history(), T0 + 5 * DAY)).toBeNull();
  });
});

describe('droppedExercises in saved data (#450)', () => {
  it('loads old data without droppedExercises as an empty list', () => {
    const { droppedExercises: _d, ...old } = history();
    const loaded = loadState(JSON.stringify(old))!;
    expect(loaded.droppedExercises).toEqual([]);
    expect(loaded.history).toHaveLength(5);
    expect(forgottenExercises(loaded, NOW).map((x) => x.exerciseId)).toEqual(['bench', 'squat']);
  });

  it('keeps dropped exercises after a reload and removes unknown ids', () => {
    const s = { ...reducer(history(), { type: 'DROP_EXERCISE', exerciseId: 'bench' }) };
    const loaded = loadState(JSON.stringify({ ...s, droppedExercises: ['bench', 'ghost', 'bench', 7] }))!;
    expect(loaded.droppedExercises).toEqual(['bench']);
  });

  it('syncs as a setting between devices', () => {
    const local = history();
    const remote = { ...reducer(history(), { type: 'DROP_EXERCISE', exerciseId: 'squat' }), settingsAt: 10 };
    expect(mergeStates({ ...local, settingsAt: 5 }, remote).droppedExercises).toEqual(['squat']);
    expect(mergeStates({ ...local, settingsAt: 50 }, remote).droppedExercises).toEqual([]);
  });
});

describe('start screen nudge "Skjul" and "Træn den nu" (#452)', () => {
  it('"Skjul" hides the exercise from the nudge for 2 weeks, then it returns', () => {
    const s0 = history();
    expect(forgottenNudge(s0, NOW)?.exerciseId).toBe('bench');
    const s = reducer(s0, { type: 'SNOOZE_FORGOTTEN', exerciseId: 'bench', now: NOW });
    expect(s.forgottenSnoozed).toEqual({ bench: NOW + 14 * DAY });
    // Den næste glemte øvelse vises i stedet
    expect(forgottenNudge(s, NOW + DAY)?.exerciseId).toBe('squat');
    expect(forgottenNudge(s, NOW + 14 * DAY)?.exerciseId).toBe('bench');
    // Stadig synlig i listen i Øvelser
    expect(forgottenExercises(s, NOW + DAY).map((x) => x.exerciseId)).toContain('bench');
  });

  it('nothing is shown when every forgotten exercise is hidden', () => {
    let s = reducer(history(), { type: 'SNOOZE_FORGOTTEN', exerciseId: 'bench', now: NOW });
    s = reducer(s, { type: 'SNOOZE_FORGOTTEN', exerciseId: 'squat', now: NOW });
    expect(forgottenNudge(s, NOW)).toBeNull();
  });

  it('START_WORKOUT with exerciseIds starts an empty workout with that exercise', () => {
    const s = reducer(history(), { type: 'START_WORKOUT', now: NOW, exerciseIds: ['bench', 'ghost'] });
    expect(s.active!.exercises.map((e) => e.exerciseId)).toEqual(['bench']);
    expect(s.active!.exercises[0].sets.length).toBeGreaterThan(0);
  });

  it('old data without forgottenSnoozed loads as empty, and junk is cleaned', () => {
    const { forgottenSnoozed: _f, ...old } = history();
    expect(loadState(JSON.stringify(old))!.forgottenSnoozed).toEqual({});
    const loaded = loadState(JSON.stringify({ ...history(), forgottenSnoozed: { bench: NOW, ghost: NOW, squat: 'x' } }))!;
    expect(loaded.forgottenSnoozed).toEqual({ bench: NOW });
    expect(loadState(JSON.stringify({ ...history(), forgottenSnoozed: [1] }))!.forgottenSnoozed).toEqual({});
  });
});
