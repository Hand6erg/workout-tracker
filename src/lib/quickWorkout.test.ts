import { describe, expect, it } from 'vitest';
import { generateWorkout, initialState, isCompound, quickWorkoutMinutes } from './logic';
import type { AppState, SetEntry, Workout } from './types';

const DAY = 86_400_000;
const NOW = 100 * DAY;
const set = (): SetEntry => ({ id: Math.random().toString(36), weight: '50', reps: '8', rpe: '', done: true });
const workout = (id: string, day: number, exerciseIds: string[], sets = 3): Workout => ({
  id,
  name: 'Træning',
  startedAt: day * DAY,
  finishedAt: day * DAY + 3_600_000,
  exercises: exerciseIds.map((exerciseId, i) => ({ id: `${id}-${i}`, exerciseId, sets: Array.from({ length: sets }, set) })),
});
const byId = (state: AppState, id: string) => state.exercises.find((e) => e.id === id)!;

describe('quick workout generator (#595)', () => {
  it('30 min + Ben gives only leg exercises, a compound lift first, within the time', () => {
    const state = initialState();
    const plan = generateWorkout(state, { minutes: 30, muscles: ['Ben'], now: NOW });
    expect(plan.length).toBeGreaterThanOrEqual(2);
    expect(plan.every((p) => byId(state, p.exerciseId).muscle === 'Ben')).toBe(true);
    expect(isCompound(byId(state, plan[0].exerciseId))).toBe(true);
    expect(new Set(plan.map((p) => p.exerciseId)).size).toBe(plan.length);
    expect(quickWorkoutMinutes(state, plan)).toBeLessThanOrEqual(30);
    expect(plan.every((p) => p.sets === 3)).toBe(true);
  });

  it('gives more exercises for more time, never more than about 6', () => {
    const state = initialState();
    const short = generateWorkout(state, { minutes: 20, muscles: ['Ben', 'Ryg'], now: NOW });
    const long = generateWorkout(state, { minutes: 60, muscles: ['Ben', 'Ryg'], now: NOW });
    expect(short.length).toBeLessThanOrEqual(3);
    expect(long.length).toBeGreaterThan(short.length);
    expect(long.length).toBeLessThanOrEqual(6);
    expect(quickWorkoutMinutes(state, long)).toBeLessThanOrEqual(60);
  });

  it('picks an exercise done often before an equivalent one never used', () => {
    const base = initialState();
    // Roning og Dødløft er begge stangøvelser for ryg; dødløft står først i biblioteket
    const fresh = generateWorkout(base, { minutes: 20, muscles: ['Ryg'], now: NOW });
    expect(fresh[0].exerciseId).toBe('deadlift');
    const state = { ...base, history: [workout('a', 90, ['row']), workout('b', 95, ['row'])] };
    expect(generateWorkout(state, { minutes: 20, muscles: ['Ryg'], now: NOW })[0].exerciseId).toBe('row');
  });

  it('uses favourites to break a tie', () => {
    const state = { ...initialState(), favorites: ['row'] };
    expect(generateWorkout(state, { minutes: 20, muscles: ['Ryg'], now: NOW })[0].exerciseId).toBe('row');
  });

  it('gives the muscle trained least recently at least as many exercises', () => {
    const state = { ...initialState(), history: [workout('a', 95, ['bench', 'incline-db'], 5)] };
    const plan = generateWorkout(state, { minutes: 45, muscles: ['Bryst', 'Ben'], now: NOW });
    const count = (m: string) => plan.filter((p) => byId(state, p.exerciseId).muscle === m).length;
    expect(count('Ben')).toBeGreaterThanOrEqual(count('Bryst'));
    expect(count('Bryst')).toBeGreaterThan(0);
    // Mere end 14 dage gamle træninger tæller ikke: så vælger den første valgte muskel først
    const old = { ...state, history: [workout('a', 50, ['squat', 'rdl', 'leg-press'], 5)] };
    const plan2 = generateWorkout(old, { minutes: 20, muscles: ['Ben', 'Bryst'], now: NOW });
    expect(plan2.filter((p) => byId(old, p.exerciseId).muscle === 'Ben').length).toBeGreaterThanOrEqual(1);
    expect(plan2.map((p) => p.exerciseId)).toContain('squat');
  });

  it('returns an empty list for an empty library or no muscles', () => {
    expect(generateWorkout({ ...initialState(), exercises: [] }, { minutes: 30, muscles: ['Ben'], now: NOW })).toEqual([]);
    expect(generateWorkout(initialState(), { minutes: 30, muscles: [], now: NOW })).toEqual([]);
    expect(quickWorkoutMinutes(initialState(), [])).toBe(0);
  });

  it('skips cardio distance exercises and gives no rep range to timed holds', () => {
    const state = initialState();
    const plan = generateWorkout(state, { minutes: 60, muscles: ['Ryg', 'Mave'], now: NOW });
    expect(plan.some((p) => p.exerciseId === 'rower')).toBe(false);
    const plank = plan.find((p) => p.exerciseId === 'plank');
    if (plank) expect(plank.repMin).toBeUndefined();
  });
});
