import { describe, expect, it } from 'vitest';
import { editDistance, initialState, loadState, mergePreview, reducer, similarExercisePairs, workoutVolume } from './logic';
import { SEED_EXERCISES } from './seed';
import type { AppState, Exercise, SetEntry, Workout } from './types';

const T0 = new Date(2026, 11, 1, 12).getTime();

const set = (weight: string, reps: string, done = true): SetEntry => ({ id: `s${weight}${reps}${Math.random()}`, weight, reps, rpe: '', done });

function workout(id: string, startedAt: number, entries: [string, SetEntry[]][]): Workout {
  return {
    id,
    name: 'Træning',
    startedAt,
    finishedAt: startedAt + 3600_000,
    exercises: entries.map(([exerciseId, sets], i) => ({ id: `${id}-we${i}`, exerciseId, sets })),
  };
}

function setup(): AppState {
  let s = reducer(initialState(), { type: 'ADD_CUSTOM_EXERCISE', id: 'own-bench', name: 'Bench', muscle: 'Bryst', equipment: 'Stang' });
  s = reducer(s, { type: 'SET_EXERCISE_REST', exerciseId: 'own-bench', seconds: 150 });
  s = reducer(s, { type: 'TOGGLE_FAVORITE', exerciseId: 'own-bench' });
  s = {
    ...s,
    history: [
      workout('w2', T0 + 86_400_000, [['own-bench', [set('80', '5'), set('80', '5')]], ['bench', [set('70', '8')]]]),
      workout('w1', T0, [['own-bench', [set('75', '5')]], ['squat', [set('100', '5')]]]),
    ],
    templates: [...s.templates, { id: 't-own', name: 'Bryst', exercises: [{ exerciseId: 'own-bench', sets: 3 }] }],
    goals: [{ id: 'g1', exerciseId: 'own-bench', weight: 100, reps: 1, createdAt: T0 }],
    stallDismissed: { 'own-bench': { best: 90, sessions: 2 } },
  };
  return s;
}

const setsOf = (s: AppState) => s.history.flatMap((w) => w.exercises.flatMap((e) => e.sets));

describe('merge exercises (#581)', () => {
  it('previews what will move', () => {
    expect(mergePreview(setup(), 'own-bench')).toEqual({ workouts: 2, sets: 3, templates: 1, goals: 1 });
  });

  it('moves every set, template, goal, favourite and setting, and removes the old exercise', () => {
    const before = setup();
    const after = reducer(before, { type: 'MERGE_EXERCISES', fromId: 'own-bench', intoId: 'bench', now: T0 + 5 });
    expect(setsOf(after)).toHaveLength(setsOf(before).length);
    expect(after.history.map(workoutVolume)).toEqual(before.history.map(workoutVolume));
    expect(after.history.flatMap((w) => w.exercises.map((e) => e.exerciseId))).not.toContain('own-bench');
    // A workout with both keeps them as two separate entries
    expect(after.history[0].exercises.map((e) => e.exerciseId)).toEqual(['bench', 'bench']);
    expect(after.history[0].updatedAt).toBe(T0 + 5);
    expect(after.templates.find((t) => t.id === 't-own')!.exercises[0].exerciseId).toBe('bench');
    expect(after.goals[0].exerciseId).toBe('bench');
    expect(after.favorites).toEqual(['bench']);
    expect(after.stallDismissed).toEqual({ bench: { best: 90, sessions: 2 } });
    expect(after.exercises.find((e) => e.id === 'bench')!.restSeconds).toBe(150);
    expect(after.exercises.some((e) => e.id === 'own-bench')).toBe(false);
    expect(after.deleted['own-bench']).toBe(T0 + 5);
    expect(mergePreview(after, 'own-bench')).toEqual({ workouts: 0, sets: 0, templates: 0, goals: 0 });
  });

  it("keeps the kept exercise's own settings and moves the active workout", () => {
    let s = setup();
    s = reducer(s, { type: 'SET_EXERCISE_REST', exerciseId: 'bench', seconds: 90 });
    s = reducer(s, { type: 'TOGGLE_FAVORITE', exerciseId: 'bench' });
    s = { ...s, active: { ...workout('a', T0 + 2 * 86_400_000, [['own-bench', [set('82,5', '5', false)]]]), finishedAt: undefined } };
    const after = reducer(s, { type: 'MERGE_EXERCISES', fromId: 'own-bench', intoId: 'bench', now: T0 + 5 });
    expect(after.exercises.find((e) => e.id === 'bench')!.restSeconds).toBe(90);
    expect(after.favorites).toEqual(['bench']);
    expect(after.active!.exercises[0].exerciseId).toBe('bench');
  });

  it("can't merge a built-in exercise away, into itself or into an unknown exercise", () => {
    const s = setup();
    expect(reducer(s, { type: 'MERGE_EXERCISES', fromId: 'bench', intoId: 'own-bench', now: T0 })).toBe(s);
    expect(reducer(s, { type: 'MERGE_EXERCISES', fromId: 'own-bench', intoId: 'own-bench', now: T0 })).toBe(s);
    expect(reducer(s, { type: 'MERGE_EXERCISES', fromId: 'own-bench', intoId: 'nope', now: T0 })).toBe(s);
  });

  it('old saved state still loads unchanged', () => {
    const s = setup();
    const loaded = loadState(JSON.stringify(s));
    expect(loaded.history).toEqual(s.history);
    expect(loaded.exercises).toEqual(s.exercises);
  });
});

describe('similar exercise pairs (#581)', () => {
  const own = (id: string, name: string): Exercise => ({ id, name, muscle: 'Bryst', equipment: 'Stang', custom: true });

  it('finds the same name with other case and spaces, and known English names', () => {
    expect(similarExercisePairs([...SEED_EXERCISES, own('a', 'bænkpres ')])).toEqual([{ fromId: 'a', intoId: 'bench' }]);
    expect(similarExercisePairs([...SEED_EXERCISES, own('b', 'Bench press')])).toEqual([{ fromId: 'b', intoId: 'bench' }]);
    expect(similarExercisePairs([...SEED_EXERCISES, own('c', 'Benchpres')])).toEqual([]);
    expect(similarExercisePairs([...SEED_EXERCISES, own('d', 'Bænkpress')])).toEqual([{ fromId: 'd', intoId: 'bench' }]);
  });

  it('pairs two own exercises with the newest as the one to merge away', () => {
    expect(similarExercisePairs([own('x', 'Hip thrust'), own('y', 'Hip trust')])).toEqual([{ fromId: 'y', intoId: 'x' }]);
  });

  it('does not pair different exercises', () => {
    expect(similarExercisePairs([...SEED_EXERCISES, own('f', 'Front squat')])).toEqual([]);
    expect(similarExercisePairs([own('s', 'Squat'), own('f', 'Front squat')])).toEqual([]);
    expect(similarExercisePairs(SEED_EXERCISES)).toEqual([]);
  });

  it('counts edits', () => {
    expect(editDistance('kitten', 'sitting')).toBe(3);
    expect(editDistance('', 'abc')).toBe(3);
  });
});
