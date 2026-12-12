import { describe, expect, it } from 'vitest';
import {
  activityLine,
  cleanActivities,
  initialState,
  loadState,
  mergeStates,
  personalRecords,
  reducer,
  trackedReducer,
  weekStreak,
  weeklyVolume,
} from './logic';
import type { AppState, Workout } from './types';

const DAY = 86_400_000;
/** Mandag 2 nov 2026 kl. 12, lokal tid */
const monday = (weeksBack: number) => new Date(2026, 10, 2 - 7 * weeksBack, 12).getTime();
const now = monday(0) + 2 * DAY;
const workout = (t: number, id: string): Workout => ({
  id,
  name: 'T',
  startedAt: t,
  finishedAt: t + 3_600_000,
  exercises: [{ id: `${id}-e`, exerciseId: 'squat', sets: [{ id: `${id}-s`, weight: '100', reps: '5', rpe: '', done: true }] }],
});
const add = (s: AppState, id: string, at: number, minutes = 30) =>
  reducer(s, { type: 'ADD_ACTIVITY', id, kind: 'løb', startedAt: at, minutes });

describe('andre aktiviteter (#804)', () => {
  it('tilføjer, retter og sletter en aktivitet', () => {
    let s = add(initialState(), 'a1', monday(1), 30);
    s = reducer(s, { type: 'ADD_ACTIVITY', id: 'a2', kind: 'yoga', startedAt: monday(0), minutes: 45, note: '  hjemme  ' });
    expect(s.activities!.map((a) => a.id)).toEqual(['a2', 'a1']); // nyeste først
    expect(s.activities![0]).toMatchObject({ kind: 'yoga', minutes: 45, note: 'hjemme' });

    s = reducer(s, { type: 'EDIT_ACTIVITY', activityId: 'a1', kind: 'fodbold', startedAt: monday(1), minutes: 90 });
    expect(s.activities!.find((a) => a.id === 'a1')).toMatchObject({ kind: 'fodbold', minutes: 90 });
    expect(activityLine(s.activities![1])).toBe('⚽ Fodbold · 90 min');

    s = reducer(s, { type: 'DELETE_ACTIVITY', activityId: 'a2' });
    expect(s.activities!.map((a) => a.id)).toEqual(['a1']);
  });

  it('ignorerer ugyldige aktiviteter (0 minutter, ukendt slags, dublet-id)', () => {
    const s = add(initialState(), 'a1', monday(0));
    expect(reducer(s, { type: 'ADD_ACTIVITY', id: 'x', kind: 'løb', startedAt: monday(0), minutes: 0 })).toBe(s);
    expect(reducer(s, { type: 'ADD_ACTIVITY', id: 'x', kind: 'tennis' as never, startedAt: monday(0), minutes: 30 })).toBe(s);
    expect(reducer(s, { type: 'ADD_ACTIVITY', id: 'a1', kind: 'løb', startedAt: monday(0), minutes: 30 })).toBe(s);
    expect(reducer(s, { type: 'EDIT_ACTIVITY', activityId: 'a1', kind: 'løb', startedAt: monday(0), minutes: -5 })).toBe(s);
    expect(reducer(s, { type: 'EDIT_ACTIVITY', activityId: 'nope', kind: 'løb', startedAt: monday(0), minutes: 20 })).toBe(s);
    expect(reducer(s, { type: 'DELETE_ACTIVITY', activityId: 'nope' })).toBe(s);
  });

  it('tæller kun med i ugemål og stime, når indstillingen er slået til', () => {
    // Uge 1 tilbage: kun en løbetur. Denne uge: en træning.
    let s: AppState = { ...initialState(), weeklyGoal: 1, history: [workout(monday(0) + DAY, 'w0')] };
    s = add(s, 'run', monday(1) + DAY);
    expect(s.activitiesCount).toBe(false);
    expect(weekStreak(s, 1, now)).toMatchObject({ weeks: 1, thisWeek: 1 });

    s = reducer(s, { type: 'SET_ACTIVITIES_COUNT', on: true });
    expect(weekStreak(s, 1, now)).toMatchObject({ weeks: 2, thisWeek: 1 });

    // En uge med kun en løbetur tæller også for denne uges mål
    const onlyRun = reducer(add({ ...initialState(), activitiesCount: true }, 'r', monday(0) + DAY), { type: 'SET_ACTIVITIES_COUNT', on: true });
    expect(weekStreak(onlyRun, 1, now).thisWeek).toBe(1);
    expect(weekStreak({ ...onlyRun, activitiesCount: false }, 1, now).thisWeek).toBe(0);
  });

  it('ændrer aldrig volumen eller rekorder', () => {
    const base: AppState = { ...initialState(), history: [workout(monday(0) + DAY, 'w0')] };
    const s = reducer(add(base, 'run', monday(0) + DAY, 600), { type: 'SET_ACTIVITIES_COUNT', on: true });
    expect(weeklyVolume(s, 4, now)).toEqual(weeklyVolume(base, 4, now));
    expect(personalRecords(s, 'squat')).toEqual(personalRecords(base, 'squat'));
  });

  it('gamle data uden aktiviteter indlæses, og gemte aktiviteter overlever backup og genindlæsning', () => {
    const old = { ...initialState() } as Record<string, unknown>;
    delete old.activities;
    delete old.activitiesCount;
    const loaded = loadState(JSON.stringify(old));
    expect(loaded.activities).toEqual([]);
    expect(loaded.activitiesCount).toBe(false);

    const s = reducer(add(initialState(), 'a1', monday(0), 30), { type: 'SET_ACTIVITIES_COUNT', on: true });
    const again = loadState(JSON.stringify({ ...s, activities: [...s.activities!, { id: 'bad', kind: 'løb', startedAt: monday(0), minutes: 0 }] }));
    expect(again.activities!.map((a) => a.id)).toEqual(['a1']);
    expect(again.activitiesCount).toBe(true);
    expect(cleanActivities('nonsense')).toEqual([]);
  });

  it('synkronisering samler aktiviteter fra begge enheder og husker sletninger', () => {
    const base = initialState();
    const phone = trackedReducer(base, { type: 'ADD_ACTIVITY', id: 'p', kind: 'løb', startedAt: monday(0), minutes: 30 });
    const tablet = trackedReducer(base, { type: 'ADD_ACTIVITY', id: 't', kind: 'yoga', startedAt: monday(1), minutes: 20 });
    const merged = mergeStates(phone, tablet);
    expect(merged.activities!.map((a) => a.id)).toEqual(['p', 't']);

    // En rettelse på den ene enhed vinder på den anden – også når aktiviteten ligger langt tilbage i tiden
    const edited = trackedReducer(merged, { type: 'EDIT_ACTIVITY', activityId: 't', kind: 'yoga', startedAt: monday(1), minutes: 60, at: Date.now() + 60_000 } as never);
    expect(mergeStates(merged, edited).activities!.find((a) => a.id === 't')!.minutes).toBe(60);

    const deleted = trackedReducer(merged, { type: 'DELETE_ACTIVITY', activityId: 't' });
    expect(mergeStates(deleted, tablet).activities!.map((a) => a.id)).toEqual(['p']);
  });
});
