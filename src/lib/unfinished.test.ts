import { describe, expect, it } from 'vitest';
import { clockOfDay, durationWords, endAtFromClock, forgottenWorkout, templateDurationEstimate, initialState, loadState, overlongWorkout, overlongWorkouts, reducer, workoutDuration } from './logic';
import type { AppState, SetEntry, Workout } from './types';

const at = (h: number, m: number) => new Date(2026, 11, 5, h, m).getTime();
const set = (doneAt?: number): SetEntry => ({ id: `s${doneAt}`, weight: '100', reps: '5', rpe: '', done: true, ...(doneAt ? { doneAt } : {}) });
const workout = (extra: Partial<Workout> = {}, sets: SetEntry[] = [set(at(18, 0)), set(at(18, 42))]): Workout => ({
  id: 'w1',
  name: 'Push',
  startedAt: at(17, 50),
  exercises: [{ id: 'e1', exerciseId: 'bench', sets }],
  ...extra,
});
const withActive = (w: Workout): AppState => ({ ...initialState(), active: w });

describe('forgot to finish (#526)', () => {
  it('flags a workout 60+ min after the last set and suggests the last set + 1 min', () => {
    expect(forgottenWorkout(workout(), at(20, 0))).toEqual({ lastSetAt: at(18, 42), endAt: at(18, 43) });
    expect(forgottenWorkout(workout(), at(19, 30))).toBeNull();
    expect(forgottenWorkout(workout({ pausedAt: at(18, 45) }), at(22, 0))).toBeNull();
    expect(forgottenWorkout(null, at(22, 0))).toBeNull();
  });

  it('uses the start and a 3-hour limit when no set is ticked off', () => {
    const w = workout({}, [{ id: 's', weight: '', reps: '', rpe: '', done: false }]);
    expect(forgottenWorkout(w, at(20, 0))).toBeNull();
    expect(forgottenWorkout(w, at(21, 0))).toEqual({ lastSetAt: null, endAt: at(17, 51) });
  });

  it('saves the workout with endAt as its end time when finishing', () => {
    const s = reducer(withActive(workout()), { type: 'FINISH_WORKOUT', now: at(20, 0), endAt: at(18, 43) });
    const done = s.history[0];
    expect(done.finishedAt).toBe(at(18, 43));
    expect(workoutDuration(done, at(23, 0))).toBe(53 * 60_000);
    expect(done.keptGoingAt).toBeUndefined();
    // never before the start, never after now
    expect(reducer(withActive(workout()), { type: 'FINISH_WORKOUT', now: at(20, 0), endAt: at(10, 0) }).history[0].finishedAt).toBe(at(17, 50));
    expect(reducer(withActive(workout()), { type: 'FINISH_WORKOUT', now: at(20, 0), endAt: at(23, 0) }).history[0].finishedAt).toBe(at(20, 0));
  });

  it('does not count a pause after the chosen end time', () => {
    const s = reducer(withActive(workout({ pausedAt: at(19, 0) })), { type: 'FINISH_WORKOUT', now: at(21, 0), endAt: at(18, 43) });
    expect(workoutDuration(s.history[0], at(23, 0))).toBe(53 * 60_000);
    const before = reducer(withActive(workout({ pausedMs: 10 * 60_000 })), { type: 'FINISH_WORKOUT', now: at(21, 0), endAt: at(18, 43) });
    expect(workoutDuration(before.history[0], at(23, 0))).toBe(43 * 60_000);
  });

  it('"Fortsæt træningen" hides the question until 60 min after the dismissal with no new set', () => {
    const s = reducer(withActive(workout()), { type: 'KEEP_WORKOUT_GOING', now: at(20, 0) });
    expect(forgottenWorkout(s.active, at(20, 30))).toBeNull();
    expect(forgottenWorkout(s.active, at(21, 0))).toBeNull();
    expect(forgottenWorkout(s.active, at(21, 1))).toEqual({ lastSetAt: at(18, 42), endAt: at(18, 43) });
    // a new set after the dismissal moves the clock again
    const more = { ...s.active!, exercises: [{ ...s.active!.exercises[0], sets: [...s.active!.exercises[0].sets, set(at(20, 30))] }] };
    expect(forgottenWorkout(more, at(21, 1))).toBeNull();
    expect(reducer(initialState(), { type: 'KEEP_WORKOUT_GOING', now: 1 }).active).toBeNull();
  });

  it('flags a 9-hour workout whose last set was after 50 min, and the fix sets the end to the last set', () => {
    const start = at(9, 0);
    const w = workout({ startedAt: start, finishedAt: at(18, 0) }, [set(at(9, 20)), set(at(9, 50))]);
    expect(overlongWorkout(w)).toEqual({ lastSetAt: at(9, 50), endAt: at(9, 51) });
    const ok = workout({ finishedAt: at(19, 0) });
    expect(overlongWorkout(ok)).toBeNull();
    expect(overlongWorkouts([ok, w]).map((x) => x.workout.id)).toEqual(['w1']);

    const s = reducer({ ...initialState(), history: [w, { ...ok, id: 'w2' }] }, { type: 'FIX_WORKOUT_END', workoutId: 'w1', now: at(20, 0) });
    expect(s.history[0].finishedAt).toBe(at(9, 51));
    expect(s.history[0].updatedAt).toBe(at(20, 0));
    expect(workoutDuration(s.history[0], at(23, 0))).toBe(51 * 60_000);
    expect(overlongWorkout(s.history[0])).toBeNull();
    expect(reducer(s, { type: 'FIX_WORKOUT_END', workoutId: 'w1', now: at(21, 0) })).toBe(s);
    expect(reducer(s, { type: 'FIX_WORKOUT_END', workoutId: 'w2', now: at(21, 0) })).toBe(s);
  });

  it('never flags old workouts without set times, and they load unchanged', () => {
    const old = workout({ startedAt: at(9, 0), finishedAt: at(18, 0) }, [set(), set()]);
    expect(overlongWorkout(old)).toBeNull();
    const raw = JSON.stringify({ ...initialState(), history: [old], active: null });
    const loaded = loadState(raw);
    expect(loaded.history[0]).toEqual(old);
    expect(overlongWorkouts(loaded.history)).toEqual([]);
  });
});

describe('"Ret sluttid" helpers (#527)', () => {
  it('formats a time of day', () => {
    expect(clockOfDay(at(18, 42))).toBe('18:42');
    expect(clockOfDay(at(7, 5))).toBe('07:05');
  });

  it('reads an end time on the start day, or the next day past midnight', () => {
    expect(endAtFromClock(at(17, 50), '18:43')).toBe(at(18, 43));
    expect(endAtFromClock(at(17, 50), '18.43')).toBe(at(18, 43));
    expect(endAtFromClock(at(17, 50), '17:50')).toBe(at(17, 50));
    expect(endAtFromClock(at(23, 30), '00:15')).toBe(new Date(2026, 11, 6, 0, 15).getTime());
    expect(endAtFromClock(at(17, 50), '')).toBeNull();
    expect(endAtFromClock(at(17, 50), '25:00')).toBeNull();
    expect(endAtFromClock(at(17, 50), 'abc')).toBeNull();
  });
});

describe('"Ret sluttid" in History (#528)', () => {
  it('words a duration', () => {
    expect(durationWords(9 * 3_600_000)).toBe('9 t');
    expect(durationWords(100 * 60_000)).toBe('1 t 40 min');
    expect(durationWords(50 * 60_000)).toBe('50 min');
  });

  it('the template time estimate uses the corrected duration', () => {
    const base = initialState();
    const tpl = { id: 't1', name: 'Push', exercises: [{ exerciseId: 'bench', sets: 3 }] };
    const long: Workout = { ...workout({ templateId: 't1', finishedAt: at(17, 50) + 9 * 3_600_000 }), startedAt: at(17, 50) };
    const state: AppState = { ...base, templates: [tpl as AppState['templates'][number]], history: [long] };
    // 9 hours is ignored as unreal, so the estimate falls back to the template's sets
    expect(templateDurationEstimate(state, 't1')?.basis).toBe('estimate');
    const fixed = reducer(state, { type: 'FIX_WORKOUT_END', workoutId: 'w1', now: at(23, 0) });
    expect(fixed.history[0].finishedAt).toBe(at(18, 43));
    expect(templateDurationEstimate(fixed, 't1')).toEqual({ minutes: 55, basis: 'history' });
  });
});
