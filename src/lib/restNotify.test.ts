import { describe, expect, it } from 'vitest';
import { REST_NOTIFY_TAG, initialState, loadState, reducer, restNotification, restNotifyHint, sampleRestNotification, shouldNotifyRest } from './logic';
import type { AppState } from './types';

const T0 = new Date(2026, 11, 8, 17).getTime();

/** Active workout: bench with 2 sets (first done) and squat with 1 set */
function active(): AppState {
  let s = reducer(initialState(), { type: 'START_WORKOUT', now: T0 });
  s = reducer(s, { type: 'ADD_EXERCISES', exerciseIds: ['bench', 'squat'] });
  const bench = s.active!.exercises[0];
  s = reducer(s, { type: 'ADD_SET', weId: bench.id });
  for (const we of s.active!.exercises)
    for (const set of we.sets) s = reducer(s, { type: 'UPDATE_SET', weId: we.id, setId: set.id, patch: { weight: '80', reps: '5' } });
  s = reducer(s, { type: 'TOGGLE_SET', weId: bench.id, setId: s.active!.exercises[0].sets[0].id, now: T0 + 60_000 });
  return s;
}

describe('lock-screen rest alert (#883)', () => {
  it('is off by default, also for old data, and can be toggled', () => {
    expect(initialState().restNotify).toBe(false);
    const old = JSON.parse(JSON.stringify(initialState()));
    delete old.restNotify;
    const loaded = loadState(JSON.stringify(old));
    expect(loaded.restNotify).toBe(false);
    const on = reducer(loaded, { type: 'SET_REST_NOTIFY', on: true });
    expect(on.restNotify).toBe(true);
    expect(loadState(JSON.stringify(on)).restNotify).toBe(true);
    expect(reducer(on, { type: 'SET_REST_NOTIFY', on: false }).restNotify).toBe(false);
  });

  it('names the next unfinished set', () => {
    const s = active();
    const bench = s.exercises.find((e) => e.id === 'bench')!.name;
    expect(restNotification(s.active, s.exercises)).toEqual({ title: 'Pausen er slut', body: `${bench} – sæt 2`, tag: REST_NOTIFY_TAG });
  });

  it('names just the exercise when there is no next set, and nothing when nothing is known', () => {
    let s = active();
    for (const we of s.active!.exercises)
      for (const set of we.sets) if (!set.done) s = reducer(s, { type: 'TOGGLE_SET', weId: we.id, setId: set.id, now: T0 + 120_000 });
    const squat = s.exercises.find((e) => e.id === 'squat')!.name;
    expect(restNotification(s.active, s.exercises, 'squat').body).toBe(squat);
    expect(restNotification(null, s.exercises).body).toBe('');
    expect(restNotification(s.active, s.exercises).title).toBe('Pausen er slut');
  });

  it('only notifies when on, allowed, the rest ended and the app is hidden', () => {
    const ok = { enabled: true, permission: 'granted' as const, restEnded: true, hidden: true };
    expect(shouldNotifyRest(ok)).toBe(true);
    expect(shouldNotifyRest({ ...ok, enabled: false })).toBe(false);
    expect(shouldNotifyRest({ ...ok, enabled: undefined })).toBe(false);
    expect(shouldNotifyRest({ ...ok, permission: 'denied' })).toBe(false);
    expect(shouldNotifyRest({ ...ok, permission: 'default' })).toBe(false);
    expect(shouldNotifyRest({ ...ok, permission: 'unsupported' })).toBe(false);
    expect(shouldNotifyRest({ ...ok, restEnded: false })).toBe(false);
    expect(shouldNotifyRest({ ...ok, hidden: false })).toBe(false);
  });
});

describe('hint under "Besked på låseskærmen" (#884)', () => {
  it('no hint when notifications can be used', () => {
    expect(restNotifyHint('granted', 'android')).toBeNull();
    expect(restNotifyHint('default', 'other')).toBeNull();
  });
  it('explains a denied or missing permission, and points iPhone users to the installed app', () => {
    expect(restNotifyHint('denied', 'other')).toMatch(/tillader ikke beskeder – lyd og vibration bruges stadig/);
    expect(restNotifyHint('unsupported', 'other')).toMatch(/understøtter ikke beskeder/);
    expect(restNotifyHint('unsupported', 'ios')).toMatch(/Føj til hjemmeskærm/);
  });
  it('the test notification uses the same tag as the real one', () => {
    expect(sampleRestNotification()).toEqual({ title: 'Pausen er slut', body: 'Bænkpres – sæt 3', tag: REST_NOTIFY_TAG });
  });
});
