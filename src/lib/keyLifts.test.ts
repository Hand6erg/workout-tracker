import { describe, expect, it } from 'vitest';
import type { AppState, Workout } from './types';
import { estimate1RM, initialState, keyLiftChangeText, keyLiftStats, keyLiftTrendText, keyLiftsOf, loadState, mergeExercises, reducer } from './logic';

const DAY = 86_400_000;
const NOW = new Date(2026, 10, 20, 12).getTime();
const workout = (id: string, at: number, weight: string, reps = '5', exerciseId = 'bench'): Workout => ({
  id,
  name: 'Pres',
  startedAt: at,
  finishedAt: at + 3_600_000,
  exercises: [{ id: `${id}-e`, exerciseId, sets: [{ id: `${id}-s`, weight, reps, rpe: '', done: true }] }],
});

describe('pinning key lifts (#683)', () => {
  it('pins up to 3 lifts in order and ignores a 4th, duplicates and unknown exercises', () => {
    let s = initialState();
    for (const id of ['squat', 'bench', 'deadlift']) s = reducer(s, { type: 'PIN_KEY_LIFT', exerciseId: id });
    expect(keyLiftsOf(s)).toEqual(['squat', 'bench', 'deadlift']);
    expect(reducer(s, { type: 'PIN_KEY_LIFT', exerciseId: 'ohp' })).toBe(s);
    expect(reducer(s, { type: 'PIN_KEY_LIFT', exerciseId: 'bench' })).toBe(s);
    const one = reducer(initialState(), { type: 'PIN_KEY_LIFT', exerciseId: 'nope' });
    expect(keyLiftsOf(one)).toEqual([]);
  });

  it('unpins and keeps the order of the rest', () => {
    let s = initialState();
    for (const id of ['squat', 'bench', 'deadlift']) s = reducer(s, { type: 'PIN_KEY_LIFT', exerciseId: id });
    s = reducer(s, { type: 'UNPIN_KEY_LIFT', exerciseId: 'bench' });
    expect(keyLiftsOf(s)).toEqual(['squat', 'deadlift']);
    expect(reducer(s, { type: 'UNPIN_KEY_LIFT', exerciseId: 'bench' })).toBe(s);
    s = reducer(s, { type: 'PIN_KEY_LIFT', exerciseId: 'ohp' });
    expect(keyLiftsOf(s)).toEqual(['squat', 'deadlift', 'ohp']);
  });

  it('moves the pin when an own exercise is merged into another', () => {
    let s: AppState = { ...initialState(), exercises: [...initialState().exercises, { id: 'own', name: 'Min bænk', muscle: 'Bryst', custom: true } as AppState['exercises'][number]] };
    s = reducer(s, { type: 'PIN_KEY_LIFT', exerciseId: 'own' });
    const merged = mergeExercises(s, 'own', 'bench', NOW);
    expect(keyLiftsOf(merged)).toEqual(['bench']);
  });

  it('loads old saved state without key lifts unchanged, and cleans bad lists', () => {
    const old = { ...initialState(), history: [workout('w1', NOW, '80')] } as Partial<AppState>;
    delete old.keyLifts;
    const loaded = loadState(JSON.stringify(old))!;
    expect(loaded.keyLifts).toEqual([]);
    expect(loaded.history).toEqual(old.history);
    const bad = loadState(JSON.stringify({ ...old, keyLifts: ['bench', 'bench', 'nope', 'squat', 'deadlift', 'ohp'] }))!;
    expect(bad.keyLifts).toEqual(['bench', 'squat', 'deadlift']);
  });
});

describe('keyLiftStats (#683)', () => {
  it('returns null without logged sets', () => {
    expect(keyLiftStats(initialState(), 'bench', NOW)).toBeNull();
  });

  it('shows the current estimate and the change since 4 weeks ago', () => {
    const s = { ...initialState(), history: [workout('w2', NOW - DAY / 2, '105'), workout('w1', NOW - 28 * DAY, '100')] };
    const k = keyLiftStats(s, 'bench', NOW)!;
    const now1rm = Math.round(estimate1RM(105, 5) * 10) / 10;
    const then1rm = Math.round(estimate1RM(100, 5) * 10) / 10;
    expect(k.estimate).toBe(now1rm);
    expect(k.change).toBeGreaterThan(0);
    expect(k.change).toBeCloseTo(now1rm - then1rm, 1);
    expect(k.sinceMonth).toBe('oktober');
    expect(keyLiftChangeText(k)).toMatch(/^\+[\d,]+ kg siden oktober$/);
    expect(k.points.map((p) => p.estimate)).toEqual([then1rm, now1rm]);
  });

  it('has no change when nothing was logged 4 weeks ago, and at most 12 weekly points', () => {
    const recent = { ...initialState(), history: [workout('w1', NOW - DAY, '80')] };
    const k = keyLiftStats(recent, 'bench', NOW)!;
    expect(k.change).toBeUndefined();
    expect(keyLiftChangeText(k)).toBe('');
    const many = { ...initialState(), history: Array.from({ length: 20 }, (_, i) => workout(`w${i}`, NOW - i * 7 * DAY - DAY, String(60 + i))) };
    expect(keyLiftStats(many, 'bench', NOW)!.points).toHaveLength(12);
  });
});

describe('keyLiftTrendText (#685)', () => {
  const base = { exerciseId: 'bench', estimate: 100, sinceMonth: 'oktober', points: [] };
  it('shows ▲ / ▼ / = with the amount in the chosen unit', () => {
    expect(keyLiftTrendText({ ...base, change: 5 })).toBe('▲ +5 kg siden oktober');
    expect(keyLiftTrendText({ ...base, change: -2.5 })).toBe('▼ −2,5 kg siden oktober');
    expect(keyLiftTrendText({ ...base, change: 0 })).toBe('= uændret siden oktober');
    expect(keyLiftTrendText({ ...base, change: 4.5 }, 'lb')).toMatch(/^▲ \+[\d,]+ lb siden oktober$/);
    expect(keyLiftTrendText(base)).toBe('');
  });
});
