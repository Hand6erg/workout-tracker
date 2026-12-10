import { describe, expect, it } from 'vitest';
import { initialState, loadState, parkExercise, reducer, unparkExercise, waitingExercises, waitingReminder } from './logic';
import type { AppState, WorkoutExercise } from './types';

const ex = (id: string, done: boolean[] = [false, false], supersetId?: string): WorkoutExercise => ({
  id,
  exerciseId: `x-${id}`,
  sets: done.map((d, i) => ({ id: `${id}-${i}`, weight: '50', reps: '5', rpe: '', done: d })),
  ...(supersetId ? { supersetId } : {}),
});
const ids = (l: WorkoutExercise[]) => l.map((e) => e.id);

const withActive = (exercises: WorkoutExercise[]): AppState => ({
  ...initialState(),
  active: { id: 'w', name: 'Test', startedAt: 1, exercises },
});

describe('parkExercise (#627)', () => {
  it('moves the exercise to the end and marks it parked', () => {
    const out = parkExercise([ex('a'), ex('b'), ex('c')], 'a');
    expect(ids(out)).toEqual(['b', 'c', 'a']);
    expect(out[2].parked).toBe(true);
    expect(out[0].parked).toBeUndefined();
  });

  it('moves the whole superset together', () => {
    const out = parkExercise([ex('a'), ex('b', [false], 's1'), ex('c', [false], 's1'), ex('d')], 'c');
    expect(ids(out)).toEqual(['a', 'd', 'b', 'c']);
    expect(out.slice(2).every((e) => e.parked)).toBe(true);
  });

  it('returns the same list for an unknown id', () => {
    const list = [ex('a')];
    expect(parkExercise(list, 'nope')).toBe(list);
  });

  it('works through the reducer on the active workout', () => {
    const s = reducer(withActive([ex('a'), ex('b')]), { type: 'PARK_EXERCISE', weId: 'a' });
    expect(ids(s.active!.exercises)).toEqual(['b', 'a']);
    expect(s.active!.exercises[1].parked).toBe(true);
  });
});

describe('unparkExercise (#627)', () => {
  it('puts it right after the last exercise with a ticked set', () => {
    const parked = parkExercise([ex('a'), ex('b', [true, false]), ex('c'), ex('d')], 'a');
    expect(ids(parked)).toEqual(['b', 'c', 'd', 'a']);
    const out = unparkExercise(parked, 'a');
    expect(ids(out)).toEqual(['b', 'a', 'c', 'd']);
    expect('parked' in out[1]).toBe(false);
  });

  it('goes to the top when nothing is ticked yet', () => {
    const parked = parkExercise([ex('a'), ex('b'), ex('c')], 'b');
    expect(ids(unparkExercise(parked, 'b'))).toEqual(['b', 'a', 'c']);
  });

  it('never lands in the middle of a superset and brings a parked superset back whole', () => {
    const list = [ex('a', [true], 's1'), ex('b', [false], 's1'), ex('c'), ex('d', [false], 's2'), ex('e', [false], 's2')];
    const parked = parkExercise(list, 'd');
    expect(ids(parked)).toEqual(['a', 'b', 'c', 'd', 'e']);
    const out = unparkExercise(parked, 'e');
    expect(ids(out)).toEqual(['a', 'b', 'd', 'e', 'c']);
    expect(out.every((e) => !e.parked)).toBe(true);
  });

  it('ignores ticked sets on other parked exercises', () => {
    const list = [ex('a'), ex('b', [true, true]), ex('c')];
    let l = parkExercise(list, 'b');
    l = parkExercise(l, 'a');
    expect(ids(l)).toEqual(['c', 'b', 'a']);
    expect(ids(unparkExercise(l, 'a'))).toEqual(['a', 'c', 'b']);
  });

  it('works through the reducer', () => {
    let s = reducer(withActive([ex('a'), ex('b', [true])]), { type: 'PARK_EXERCISE', weId: 'a' });
    s = reducer(s, { type: 'UNPARK_EXERCISE', weId: 'a' });
    expect(ids(s.active!.exercises)).toEqual(['b', 'a']);
    expect(s.active!.exercises[1].parked).toBeUndefined();
  });
});

describe('waitingExercises (#627)', () => {
  it('lists parked exercises with sets left, in order', () => {
    let l = parkExercise([ex('a'), ex('b', [true, true]), ex('c'), ex('d')], 'c');
    l = parkExercise(l, 'b');
    l = parkExercise(l, 'a');
    expect(ids(waitingExercises({ exercises: l }))).toEqual(['c', 'a']);
    expect(waitingExercises(null)).toEqual([]);
  });

  it('loads old data without parked unchanged', () => {
    const old = withActive([ex('a'), ex('b')]);
    const loaded = loadState(JSON.stringify(old));
    expect(loaded.active!.exercises).toEqual(old.active!.exercises);
    expect(waitingExercises(loaded.active)).toEqual([]);
  });
});

describe('waitingReminder (#629)', () => {
  it('names one waiting exercise', () => {
    expect(waitingReminder(['Bænkpres'])).toBe('Du mangler stadig Bænkpres');
  });
  it('joins several with commas and "og"', () => {
    expect(waitingReminder(['Bænkpres', 'Squat'])).toBe('Du mangler stadig Bænkpres og Squat');
    expect(waitingReminder(['Bænkpres', 'Squat', 'Dødløft'])).toBe('Du mangler stadig Bænkpres, Squat og Dødløft');
  });
  it('is null when nothing waits', () => {
    expect(waitingReminder([])).toBeNull();
  });
});

describe('FINISH_WORKOUT with parked exercises (#629)', () => {
  it('does not keep the parked flag on the finished workout', () => {
    const s = withActive([ex('a', [true, false]), { ...ex('b', [true, false]), parked: true }]);
    const out = reducer(s, { type: 'FINISH_WORKOUT', now: 10_000, includeUnchecked: false });
    const done = out.history[0];
    expect(done.exercises.map((e) => e.id)).toEqual(['a', 'b']);
    expect(done.exercises.some((e) => 'parked' in e)).toBe(false);
  });
});
