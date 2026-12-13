import { describe, expect, it } from 'vitest';
import { generateWorkout, initialState, loadState, reducer, rerollWorkout, swapQuickExercise } from './logic';
import type { AppState } from './types';

const byId = (state: AppState, id: string) => state.exercises.find((e) => e.id === id)!;
const opts = { minutes: 30, muscles: ['Ben' as const], now: 0 };

describe('swap and save a quick workout (#597)', () => {
  it('swapping gives a different exercise for the same muscle and never a duplicate', () => {
    const state = initialState();
    const plan = generateWorkout(state, opts);
    let current = plan;
    const seen = new Set<string>();
    for (let i = 0; i < 10; i++) {
      const next = swapQuickExercise(state, current, 0);
      expect(next[0].exerciseId).not.toBe(current[0].exerciseId);
      expect(byId(state, next[0].exerciseId).muscle).toBe('Ben');
      expect(new Set(next.map((p) => p.exerciseId)).size).toBe(next.length);
      expect(next.slice(1)).toEqual(current.slice(1));
      expect(next[0].sets).toBe(current[0].sets);
      seen.add(next[0].exerciseId);
      current = next;
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it('keeps the plan when there is no other exercise for the muscle', () => {
    const state = initialState();
    const legs = state.exercises.filter((e) => e.muscle === 'Ben' && e.kind !== 'distance').map((e) => ({ exerciseId: e.id, sets: 3 }));
    expect(swapQuickExercise(state, legs, 0)).toBe(legs);
    expect(swapQuickExercise(state, legs, 99)).toBe(legs);
  });

  it('"Ny plan" prefers exercises not shown yet, keeps the plan full, and starts over when all are shown', () => {
    const state = initialState();
    const o = { ...opts, minutes: 45 };
    const first = generateWorkout(state, o);
    const second = rerollWorkout(state, o, first.map((p) => p.exerciseId));
    expect(second).toHaveLength(first.length);
    expect(second.some((p) => !first.some((f) => f.exerciseId === p.exerciseId))).toBe(true);
    expect(second.every((p) => byId(state, p.exerciseId).muscle === 'Ben')).toBe(true);
    expect(new Set(second.map((p) => p.exerciseId)).size).toBe(second.length);
    const all = state.exercises.map((e) => e.id);
    expect(rerollWorkout(state, o, all)).toEqual(first);
  });

  it('saves the plan as a template with sets and rep ranges', () => {
    const state = initialState();
    const plan = generateWorkout(state, opts);
    const next = reducer(state, { type: 'SAVE_QUICK_TEMPLATE', plan, name: ' Ben – 30 min ' });
    const tpl = next.templates.at(-1)!;
    expect(next.templates).toHaveLength(state.templates.length + 1);
    expect(tpl.name).toBe('Ben – 30 min');
    expect(tpl.exercises.map((e) => e.exerciseId)).toEqual(plan.map((p) => p.exerciseId));
    expect(tpl.exercises[0]).toMatchObject({ sets: 3, repMin: plan[0].repMin, repMax: plan[0].repMax });
    expect(reducer(state, { type: 'SAVE_QUICK_TEMPLATE', plan, name: '  ' })).toBe(state);
    expect(reducer(state, { type: 'SAVE_QUICK_TEMPLATE', plan: [], name: 'x' })).toBe(state);
  });

  it('remembers the last time and muscles, and old data without them still loads', () => {
    const state = reducer(initialState(), { type: 'SET_QUICK_PREFS', prefs: { minutes: 45, muscles: ['Bryst', 'Arme'] } });
    expect(state.quickPrefs).toEqual({ minutes: 45, muscles: ['Bryst', 'Arme'] });
    expect(loadState(JSON.stringify(state))!.quickPrefs).toEqual({ minutes: 45, muscles: ['Bryst', 'Arme'] });
    const { quickPrefs: _q, ...old } = state;
    const loaded = loadState(JSON.stringify(old))!;
    expect(loaded.quickPrefs).toBeNull();
    expect(loaded.history).toEqual(state.history);
    expect(loadState(JSON.stringify({ ...old, quickPrefs: { minutes: 7, muscles: ['Ben'] } }))!.quickPrefs).toBeNull();
    expect(loadState(JSON.stringify({ ...old, quickPrefs: { minutes: 20, muscles: ['Ben', 'x'] } }))!.quickPrefs).toEqual({ minutes: 20, muscles: ['Ben'] });
  });
});
