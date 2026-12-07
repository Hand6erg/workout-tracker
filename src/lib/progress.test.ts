import { describe, expect, it } from 'vitest';
import { firstUnfinishedSet, initialState, loadState, progressSummaryText, reducer, workoutProgress } from './logic';
import type { SetEntry, Workout, WorkoutExercise } from './types';

const T0 = new Date(2026, 11, 1, 12).getTime();

const set = (id: string, done: boolean, extra: Partial<SetEntry> = {}): SetEntry => ({ id, weight: '50', reps: '8', rpe: '', done, ...extra });
const ex = (id: string, sets: SetEntry[], supersetId?: string): WorkoutExercise => ({ id, exerciseId: id, sets, ...(supersetId ? { supersetId } : {}) });
const workout = (exercises: WorkoutExercise[], extra: Partial<Workout> = {}): Workout => ({ id: 'w', name: 'Test', startedAt: T0, exercises, ...extra });

describe('workout progress (#575)', () => {
  it('counts ticked work sets vs. all work sets, without warm-ups and with drop sets', () => {
    const w = workout([
      ex('a', [set('a0', true, { warmup: true }), set('a1', true), set('a2', false), set('a3', true, { tag: 'drop' })]),
      ex('b', [set('b1', false, { warmup: true }), set('b2', false, { seconds: '60', weight: '', reps: '' })]),
    ]);
    expect(workoutProgress(w)).toEqual({ done: 2, total: 4 });
  });

  it('follows added and removed sets, and an empty workout is 0 of 0', () => {
    expect(workoutProgress(workout([]))).toEqual({ done: 0, total: 0 });
    let s = reducer(initialState(), { type: 'START_WORKOUT', now: T0 });
    s = reducer(s, { type: 'ADD_EXERCISES', exerciseIds: ['bench'] });
    const we = s.active!.exercises[0];
    const before = workoutProgress(s.active!);
    s = reducer(s, { type: 'ADD_SET', weId: we.id });
    expect(workoutProgress(s.active!).total).toBe(before.total + 1);
    s = reducer(s, { type: 'REMOVE_SET', weId: we.id, setId: s.active!.exercises[0].sets[0].id });
    expect(workoutProgress(s.active!).total).toBe(before.total);
  });

  it('finds the first unfinished work set in workout order', () => {
    const w = workout([ex('a', [set('a0', false, { warmup: true }), set('a1', true), set('a2', false)]), ex('b', [set('b1', false)])]);
    expect(firstUnfinishedSet(w)).toEqual({ weId: 'a', setId: 'a2' });
  });

  it('goes round by round through a superset', () => {
    const w = workout([ex('a', [set('a1', true), set('a2', false)], 's'), ex('b', [set('b1', false), set('b2', false)], 's')]);
    expect(firstUnfinishedSet(w)).toEqual({ weId: 'b', setId: 'b1' });
  });

  it('returns null when every work set is done', () => {
    const w = workout([ex('a', [set('a0', false, { warmup: true }), set('a1', true)])]);
    expect(firstUnfinishedSet(w)).toBeNull();
    expect(firstUnfinishedSet(workout([]))).toBeNull();
  });

  it('stores the planned sets on finish, also when only ticked sets are saved', () => {
    let s = reducer(initialState(), { type: 'START_WORKOUT', now: T0 });
    s = reducer(s, { type: 'ADD_EXERCISES', exerciseIds: ['bench'] });
    const we = s.active!.exercises[0];
    s = reducer(s, { type: 'ADD_SET', weId: we.id });
    s = reducer(s, { type: 'ADD_SET', weId: we.id });
    const sets = s.active!.exercises[0].sets;
    const planned = workoutProgress(s.active!).total;
    expect(planned).toBe(sets.length);
    s = reducer(s, { type: 'UPDATE_SET', weId: we.id, setId: sets[0].id, patch: { weight: '60', reps: '5' } });
    s = reducer(s, { type: 'TOGGLE_SET', weId: we.id, setId: sets[0].id, now: T0 + 60_000 });
    s = reducer(s, { type: 'FINISH_WORKOUT', now: T0 + 3_600_000 });
    const done = s.history[0];
    expect(done.plannedSets).toBe(planned);
    expect(done.exercises[0].sets).toHaveLength(1);
    expect(progressSummaryText(done)).toBe(`Du nåede 1 af ${planned} planlagte sæt`);
  });

  it('writes the summary for all sets done, and nothing for old workouts', () => {
    const all = workout([ex('a', [set('a1', true), set('a2', true)])], { plannedSets: 2, finishedAt: T0 + 1 });
    expect(progressSummaryText(all)).toBe('Du nåede alle 2 planlagte sæt 💪');
    const some = workout([ex('a', [set('a1', true)])], { plannedSets: 3, finishedAt: T0 + 1 });
    expect(progressSummaryText(some)).toBe('Du nåede 1 af 3 planlagte sæt');
    expect(progressSummaryText(workout([ex('a', [set('a1', true)])], { finishedAt: T0 + 1 }))).toBeNull();
    expect(progressSummaryText({ ...all, plannedSets: 'x' as unknown as number })).toBeNull();
  });

  it('loads old saved workouts without planned sets unchanged', () => {
    const old = workout([ex('bench', [set('a1', true)])], { finishedAt: T0 + 3_600_000 });
    const raw = JSON.stringify({ ...initialState(), history: [old] });
    const loaded = loadState(raw);
    expect(loaded.history[0]).toEqual(old);
    expect(loaded.history[0].plannedSets).toBeUndefined();
  });
});
