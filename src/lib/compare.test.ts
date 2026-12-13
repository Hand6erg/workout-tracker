import { describe, expect, it } from 'vitest';
import { changeText, compareCandidates, compareWorkouts, defaultCompareWorkout, initialState } from './logic';
import type { SetEntry, Workout } from './types';

const set = (weight: string, reps: string, extra: Partial<SetEntry> = {}): SetEntry => ({ id: Math.random().toString(36), weight, reps, rpe: '', done: true, ...extra });
const DAY = 86_400_000;
const workout = (id: string, day: number, exercises: Workout['exercises'], extra: Partial<Workout> = {}): Workout => ({
  id,
  name: 'Push',
  startedAt: day * DAY,
  finishedAt: day * DAY + 3_600_000,
  exercises,
  ...extra,
});

describe('default workout to compare with (#588)', () => {
  const history = [
    workout('w3', 10, [], { templateId: 't1' }),
    workout('w2', 8, [], { templateId: 't2' }),
    workout('w1', 5, [], { templateId: 't1' }),
    workout('free2', 9, [], { name: 'Ben ' }),
    workout('free1', 4, [], { name: 'ben' }),
  ];
  const state = { ...initialState(), history };

  it('picks the previous workout of the same template, skipping other templates', () => {
    expect(defaultCompareWorkout(state, 'w3')?.id).toBe('w1');
  });

  it('matches workouts without a template by name', () => {
    expect(defaultCompareWorkout(state, 'free2')?.id).toBe('free1');
  });

  it('is null for the very first one and for unknown ids', () => {
    expect(defaultCompareWorkout(state, 'w1')).toBeNull();
    expect(defaultCompareWorkout(state, 'w2')).toBeNull();
    expect(defaultCompareWorkout(state, 'nope')).toBeNull();
  });
});

describe('compare two workouts (#588)', () => {
  const state = initialState();

  it('gives totals, % change and per-exercise differences, with exercises only in one workout', () => {
    const before = workout('b', 1, [
      { id: 'e1', exerciseId: 'bench', sets: [set('20', '10', { warmup: true }), set('80', '5'), set('80', '5')] },
      { id: 'e2', exerciseId: 'squat', sets: [set('100', '5')] },
    ]);
    const after = workout(
      'a',
      8,
      [
        { id: 'e3', exerciseId: 'bench', sets: [set('20', '10', { warmup: true }), set('85', '5'), set('85', '5')] },
        { id: 'e4', exerciseId: 'row', sets: [set('60', '10')] },
      ],
      { finishedAt: 8 * DAY + 4_500_000 },
    );
    const c = compareWorkouts(state, after, before);
    expect(c.a).toEqual({ durationMs: 4_500_000, sets: 3, volume: 1450 });
    expect(c.b).toEqual({ durationMs: 3_600_000, sets: 3, volume: 1300 });
    expect(c.change).toEqual({ durationMs: 25, sets: 0, volume: 12 });
    expect(c.exercises).toHaveLength(1);
    const bench = c.exercises[0];
    expect(bench.exerciseId).toBe('bench');
    expect(bench.a).toEqual({ sets: 2, best: { weight: 85, reps: 5 }, volume: 850, e1rm: 99.2 });
    expect(bench.b.best).toEqual({ weight: 80, reps: 5 });
    expect([bench.sets, bench.best, bench.volume, bench.e1rm]).toEqual(['same', 'up', 'up', 'up']);
    expect(c.onlyA).toEqual(['row']);
    expect(c.onlyB).toEqual(['squat']);
  });

  it('warm-up sets and unticked sets do not count, and an empty workout does not divide by zero', () => {
    const empty = workout('e', 1, [{ id: 'x', exerciseId: 'bench', sets: [set('60', '10', { warmup: true }), set('100', '5', { done: false })] }]);
    const full = workout('f', 2, [{ id: 'y', exerciseId: 'bench', sets: [set('60', '5')] }]);
    const c = compareWorkouts(state, full, empty);
    expect(c.b.sets).toBe(0);
    expect(c.b.volume).toBe(0);
    expect(c.change.sets).toBeNull();
    expect(c.change.volume).toBeNull();
    expect(c.exercises[0].b).toEqual({ sets: 0, best: null, volume: 0, e1rm: 0 });
    expect(c.exercises[0].best).toBe('up');
    expect(compareWorkouts(state, empty, empty).change).toEqual({ durationMs: 0, sets: null, volume: null });
  });

  it('counts body weight on bodyweight exercises', () => {
    const s = { ...state, bodyWeight: 80 };
    const a = workout('a', 2, [{ id: 'y', exerciseId: 'pullup', sets: [set('10', '5')] }]);
    const b = workout('b', 1, [{ id: 'x', exerciseId: 'pullup', sets: [set('', '5')] }]);
    const c = compareWorkouts(s, a, b);
    expect(c.exercises[0].a.best).toEqual({ weight: 90, reps: 5 });
    expect(c.exercises[0].b.best).toEqual({ weight: 80, reps: 5 });
    expect(c.a.volume).toBe(450);
  });
});

describe('change text (#589)', () => {
  it('shows a sign and a percent', () => {
    expect(changeText(12)).toBe('+12 %');
    expect(changeText(-5)).toBe('−5 %');
    expect(changeText(0)).toBe('±0 %');
    expect(changeText(null)).toBe('');
  });
});

describe('workouts to pick for a comparison (#590)', () => {
  const history = [
    workout('w3', 10, [], { templateId: 't1' }),
    workout('w2', 8, [], { templateId: 't2' }),
    workout('w1', 5, [], { templateId: 't1' }),
    workout('w4', 12, [], { templateId: 't1' }),
    workout('open', 13, [], { templateId: 't1', finishedAt: undefined }),
  ];
  const state = { ...initialState(), history };

  it('lists the same template first, then the rest, newest first, without itself or unfinished ones', () => {
    expect(compareCandidates(state, 'w3').map((w) => w.id)).toEqual(['w4', 'w1', 'w2']);
  });

  it('is empty for an unknown workout or a lone one', () => {
    expect(compareCandidates(state, 'nope')).toEqual([]);
    expect(compareCandidates({ history: [workout('x', 1, [])] }, 'x')).toEqual([]);
  });
});
