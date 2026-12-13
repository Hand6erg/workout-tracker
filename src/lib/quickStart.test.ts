import { describe, expect, it } from 'vitest';
import { generateWorkout, initialState, quickWorkoutName, reducer } from './logic';

describe('start a quick workout (#596)', () => {
  it('starts a workout with the planned exercises, sets and rep ranges', () => {
    const state = initialState();
    const plan = generateWorkout(state, { minutes: 30, muscles: ['Ben'], now: 0 });
    const next = reducer(state, { type: 'START_QUICK_WORKOUT', plan, name: quickWorkoutName(['Ben'], 30), now: 1000 });
    expect(next.active?.name).toBe('Ben – 30 min');
    expect(next.active?.exercises.map((e) => e.exerciseId)).toEqual(plan.map((p) => p.exerciseId));
    expect(next.active?.exercises[0].sets).toHaveLength(3);
    expect(next.active?.exercises[0].repMin).toBe(plan[0].repMin);
  });

  it('does nothing with an empty plan or during a running workout', () => {
    const state = initialState();
    expect(reducer(state, { type: 'START_QUICK_WORKOUT', plan: [], name: 'x', now: 1 })).toBe(state);
    const running = reducer(state, { type: 'START_WORKOUT', now: 1 });
    const plan = [{ exerciseId: 'squat', sets: 3 }];
    expect(reducer(running, { type: 'START_QUICK_WORKOUT', plan, name: 'x', now: 2 })).toBe(running);
  });

  it('names the workout after the muscles and time', () => {
    expect(quickWorkoutName(['Bryst', 'Arme'], 45)).toBe('Bryst + Arme – 45 min');
  });
});
