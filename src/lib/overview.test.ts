import { describe, expect, it } from 'vitest';
import type { AppState, Workout } from './types';
import { buildOverview, initialState, localDate, overviewState } from './logic';

const DAY = 86_400_000;
// Wednesday 16 Dec 2026, noon local time
const NOW = new Date(2026, 11, 16, 12).getTime();

const workout = (id: string, at: number, sets: [string, string][], exerciseId = 'bench', name = 'Push'): Workout => ({
  id,
  name,
  startedAt: at,
  finishedAt: at + 60 * 60_000,
  pausedMs: 5 * 60_000,
  exercises: [
    {
      id: `${id}-e`,
      exerciseId,
      sets: sets.map(([weight, reps], i) => ({ id: `${id}-s${i}`, weight, reps, rpe: '', done: true })),
    },
  ],
});

function state(history: Workout[], extra: Partial<AppState> = {}): AppState {
  return { ...initialState(), history, weeklyGoal: 2, ...extra };
}

describe('OverView summary (#1089)', () => {
  it('is empty but valid without workouts', () => {
    const o = buildOverview(state([]), NOW);
    expect(o).toMatchObject({
      version: 1,
      week: { workouts: 0, goal: 2, volumeKg: 0, minutes: 0 },
      streakWeeks: 0,
      lastWorkout: null,
      keyLifts: [],
      recentRecords: [],
    });
    expect(o.generatedAt).toBe(new Date(NOW).toISOString());
  });

  it('counts this week, the streak and the last workout', () => {
    const history = [
      workout('a', NOW - 14 * DAY, [['80', '5']]),
      workout('b', NOW - 13 * DAY, [['80', '5']]),
      workout('c', NOW - 8 * DAY, [['85', '5']]),
      workout('d', NOW - 7 * DAY, [['85', '5']]),
      workout('e', NOW - 1 * DAY, [['90', '5'], ['90', '5']]),
      workout('f', NOW - 2 * 3_600_000, [['100', '3']], 'bench', 'Pres'),
    ];
    const o = buildOverview(state(history), NOW);
    expect(o.week).toEqual({ workouts: 2, goal: 2, volumeKg: 90 * 5 * 2 + 300, minutes: 110 });
    expect(o.streakWeeks).toBe(3);
    expect(o.lastWorkout).toEqual({ date: localDate(NOW), title: 'Pres', minutes: 55, volumeKg: 300 });
  });

  it('shows pinned key lifts with the change over 4 weeks', () => {
    const history = [workout('old', NOW - 35 * DAY, [['100', '1']]), workout('new', NOW - DAY, [['105', '1']])];
    const o = buildOverview(state(history, { keyLifts: ['bench', 'squat'] }), NOW);
    const bench = initialState().exercises.find((e) => e.id === 'bench')!;
    // Squat has no sets, so only bench is listed
    expect(o.keyLifts).toEqual([{ name: bench.name, e1rmKg: 105, change4wKg: 5 }]);
  });

  it('has no 4-week change when there were no sets back then', () => {
    const o = buildOverview(state([workout('new', NOW - DAY, [['105', '1']])], { keyLifts: ['bench'] }), NOW);
    expect(o.keyLifts[0].change4wKg).toBeNull();
  });

  it('lists the newest heaviest-weight records first, at most 3', () => {
    const history = [
      workout('a', NOW - 10 * DAY, [['60', '5']], 'bench'),
      workout('b', NOW - 9 * DAY, [['100', '5']], 'squat'),
      workout('c', NOW - 8 * DAY, [['120', '5']], 'deadlift'),
      workout('d', NOW - 7 * DAY, [['40', '5']], 'ohp'),
      workout('e', NOW - DAY, [['110', '3']], 'squat'),
    ];
    const o = buildOverview(state(history), NOW);
    expect(o.recentRecords.map((r) => [r.kg, r.reps, r.date])).toEqual([
      [110, 3, localDate(NOW - DAY)],
      [40, 5, localDate(NOW - 7 * DAY)],
      [120, 5, localDate(NOW - 8 * DAY)],
    ]);
  });

  it('turns odd stored data into an empty summary instead of crashing', () => {
    for (const raw of [null, 'x', [], { history: 'nope' }, { workouts: [{ id: 'w1', name: 'Backup-test' }] }]) {
      const o = buildOverview(overviewState(raw), NOW);
      expect(o.week.workouts).toBe(0);
      expect(o.lastWorkout).toBeNull();
    }
    const kept = overviewState({ ...state([workout('a', NOW - DAY, [['50', '5']])]), history: [{ bad: true }, workout('a', NOW - DAY, [['50', '5']])] });
    expect(kept.history).toHaveLength(1);
  });
});
