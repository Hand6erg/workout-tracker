import { describe, expect, it } from 'vitest';
import { activityDays, historyTimeline, initialState, reducer } from './logic';
import type { Activity } from './types';

const at = (d: number, h = 12) => new Date(2026, 11, d, h).getTime();
const act = (id: string, t: number, minutes = 30): Activity => ({ id, kind: 'løb', startedAt: t, minutes });

describe('aktiviteter i Historik (#806)', () => {
  it('aktiviteter pr. dag i måneden', () => {
    const state = { activities: [act('a', at(3, 18)), act('b', at(3, 7)), act('c', at(10)), act('old', new Date(2026, 10, 3).getTime())] };
    const days = activityDays(state, 2026, 11);
    expect(Object.keys(days).map(Number)).toEqual([3, 10]);
    expect(days[3].map((a) => a.id)).toEqual(['b', 'a']);
    expect(activityDays({}, 2026, 11)).toEqual({});
  });

  it('listen fletter træninger og aktiviteter, nyeste først', () => {
    const workouts = [{ id: 'w2', startedAt: at(9) }, { id: 'w1', startedAt: at(2) }];
    const list = historyTimeline(workouts, [act('a', at(5)), act('b', at(9))]);
    expect(list.map((x) => (x.kind === 'workout' ? x.workout.id : x.activity.id))).toEqual(['w2', 'b', 'a', 'w1']);
    expect(historyTimeline(workouts, [])).toHaveLength(2);
  });

  it('ret og slet en aktivitet; antallet af træninger påvirkes ikke', () => {
    let s = reducer(initialState(), { type: 'ADD_ACTIVITY', id: 'a', kind: 'løb', startedAt: at(3), minutes: 30 });
    s = reducer(s, { type: 'EDIT_ACTIVITY', activityId: 'a', kind: 'løb', startedAt: at(4), minutes: 45 });
    expect(s.activities).toMatchObject([{ id: 'a', minutes: 45, startedAt: at(4) }]);
    expect(s.history).toHaveLength(0);
    s = reducer(s, { type: 'DELETE_ACTIVITY', activityId: 'a' });
    expect(s.activities).toEqual([]);
  });
});
