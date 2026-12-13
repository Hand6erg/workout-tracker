import { describe, expect, it } from 'vitest';
import { checkBackup, initialState, recentActivities, recentActivitiesLine, reducer, weekPlan } from './logic';
import type { AppState, Workout } from './types';

const DAY = 86_400_000;
/** Mandag 2 nov 2026 kl. 12, lokal tid */
const monday = new Date(2026, 10, 2, 12).getTime();
const now = monday + 3 * DAY; // torsdag
const workout = (t: number, id: string): Workout => ({
  id,
  name: 'T',
  startedAt: t,
  finishedAt: t + 3_600_000,
  exercises: [],
});
const base = (): AppState => {
  let s: AppState = { ...initialState(), trainingDays: [0, 2, 4], history: [workout(monday, 'w1')] };
  s = reducer(s, { type: 'ADD_ACTIVITY', id: 'a1', kind: 'løb', startedAt: monday + 2 * DAY, minutes: 30 });
  s = reducer(s, { type: 'ADD_ACTIVITY', id: 'a2', kind: 'yoga', startedAt: monday, minutes: 20 }); // samme dag som en træning
  return s;
};

describe('aktiviteter i ugeplanen (#807)', () => {
  it('tæller kun aktivitetsdage med, når indstillingen er slået til', () => {
    const off = weekPlan(base(), now);
    expect(off.doneCount).toBe(1);
    expect(off.days[2].done).toBe(false);

    const on = weekPlan(reducer(base(), { type: 'SET_ACTIVITIES_COUNT', on: true }), now);
    expect(on.doneCount).toBe(2);
    expect(on.days[2]).toMatchObject({ done: true, activityIcon: '🏃' });
    // En dag med en træning viser ikke aktivitetsikonet
    expect(on.days[0].activityIcon).toBeUndefined();
    expect(on.missing).toBe(1);
  });

  it('ignorerer aktiviteter fra andre uger', () => {
    let s = reducer(base(), { type: 'SET_ACTIVITIES_COUNT', on: true });
    s = reducer(s, { type: 'ADD_ACTIVITY', id: 'old', kind: 'gåtur', startedAt: monday - 2 * DAY, minutes: 30 });
    expect(weekPlan(s, now).doneCount).toBe(2);
  });
});

describe('"Andre aktiviteter" i Profil (#807)', () => {
  it('tæller aktiviteter og tid de seneste 4 uger', () => {
    let s = base();
    s = reducer(s, { type: 'ADD_ACTIVITY', id: 'gammel', kind: 'fodbold', startedAt: now - 40 * DAY, minutes: 90 });
    s = reducer(s, { type: 'ADD_ACTIVITY', id: 'a3', kind: 'cykling', startedAt: now - 10 * DAY, minutes: 85 });
    const r = recentActivities(s, now);
    expect(r).toEqual({ count: 3, minutes: 135 });
    expect(recentActivitiesLine(r)).toBe('3 aktiviteter · 2 t 15 min de seneste 4 uger');
    expect(recentActivitiesLine({ count: 1, minutes: 30 })).toBe('1 aktivitet · 30 min de seneste 4 uger');
    expect(recentActivitiesLine({ count: 1, minutes: 60 })).toBe('1 aktivitet · 1 t de seneste 4 uger');
    expect(recentActivitiesLine({ count: 0, minutes: 0 })).toBe('Ingen aktiviteter de seneste 4 uger');
  });

  it('backup og gendan beholder indstillingen', () => {
    const s = reducer(base(), { type: 'SET_ACTIVITIES_COUNT', on: true });
    const back = checkBackup(JSON.stringify(s));
    if (!back.ok) throw new Error('backup kunne ikke læses');
    expect(back.state.activitiesCount).toBe(true);
    expect(back.state.activities).toHaveLength(2);
  });
});
