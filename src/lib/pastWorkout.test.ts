import { describe, expect, it } from 'vitest';
import { PAST_DEFAULT_MINUTES, canAddPastOnDay, defaultPastStart, pastStartOnDay, initialState, isPastDraft, loadState, pastAddedText, personalRecords, reducer, weekStreak } from './logic';
import type { AppState, Workout } from './types';

/** Thursday 10 Dec 2026 at 14:37, local time */
const NOW = new Date(2026, 11, 10, 14, 37, 12).getTime();
const HOUR = 3_600_000;

const done = (id: string, startedAt: number, weight = '100', reps = '5'): Workout => ({
  id,
  name: 'Gammel',
  startedAt,
  finishedAt: startedAt + HOUR,
  exercises: [{ id: `we-${id}`, exerciseId: 'bench', sets: [{ id: `s-${id}`, weight, reps, rpe: '', done: true }] }],
});

function withHistory(): AppState {
  return { ...initialState(), history: [done('new', NOW - 1 * 86_400_000), done('old', NOW - 5 * 86_400_000)] };
}

/** Fills the first set of the first exercise in the draft */
function fillFirst(s: AppState, weight = '120', reps = '3'): AppState {
  const we = s.editing!.exercises[0];
  return reducer(s, { type: 'UPDATE_SET', weId: we.id, setId: we.sets[0].id, patch: { weight, reps }, edit: true });
}

describe('log a past workout (#637)', () => {
  it('defaults to yesterday at the start of the current hour, 60 minutes', () => {
    expect(defaultPastStart(NOW)).toBe(new Date(2026, 11, 9, 14, 0, 0).getTime());
    const s = reducer(initialState(), { type: 'NEW_PAST_WORKOUT', now: NOW });
    expect(isPastDraft(s.editing)).toBe(true);
    expect(s.editing!.startedAt).toBe(defaultPastStart(NOW));
    expect(s.editing!.finishedAt! - s.editing!.startedAt).toBe(PAST_DEFAULT_MINUTES * 60_000);
    expect(s.editing!.exercises).toEqual([]);
    expect(s.history).toEqual([]);
  });

  it('fills the exercises and planned sets from a template, not ticked off', () => {
    const base = initialState();
    const tpl = base.templates[0];
    const s = reducer(base, { type: 'NEW_PAST_WORKOUT', now: NOW, templateId: tpl.id });
    expect(s.editing!.name).toBe(tpl.name);
    expect(s.editing!.templateId).toBe(tpl.id);
    expect(s.editing!.exercises.map((e) => e.exerciseId)).toEqual(tpl.exercises.map((e) => e.exerciseId));
    expect(s.editing!.exercises.map((e) => e.sets.length)).toEqual(tpl.exercises.map((e) => Math.max(1, e.sets)));
    expect(s.editing!.exercises.every((e) => e.sets.every((x) => !x.done))).toBe(true);
  });

  it('never touches a running workout', () => {
    let s = reducer(initialState(), { type: 'START_WORKOUT', now: NOW - HOUR });
    const active = s.active;
    s = reducer(s, { type: 'NEW_PAST_WORKOUT', now: NOW });
    expect(s.active).toBe(active);
    expect(s.editing!.id).not.toBe(active!.id);
  });

  it('saves into History in date order and counts for records and streak', () => {
    let s = withHistory();
    const at = NOW - 3 * 86_400_000;
    s = reducer(s, { type: 'NEW_PAST_WORKOUT', now: NOW, startedAt: at, durationMin: 45 });
    s = reducer(s, { type: 'ADD_EXERCISES', exerciseIds: ['bench'], edit: true });
    s = fillFirst(s);
    s = reducer(s, { type: 'SAVE_EDIT' });
    expect(s.editing).toBeNull();
    expect(s.history.map((w) => w.startedAt)).toEqual([NOW - 86_400_000, at, NOW - 5 * 86_400_000]);
    const saved = s.history[1];
    expect(saved.pastDraft).toBeUndefined();
    expect(saved.finishedAt).toBe(at + 45 * 60_000);
    expect(saved.exercises[0].sets[0]).toMatchObject({ weight: '120', reps: '3', done: true });
    expect(personalRecords(s, 'bench').heaviest).toMatchObject({ weight: 120, date: at });
    expect(weekStreak(s, 3, NOW).thisWeek).toBe(weekStreak(withHistory(), 3, NOW).thisWeek + 1);
  });

  it('cancel leaves History unchanged', () => {
    const before = withHistory();
    let s = reducer(before, { type: 'NEW_PAST_WORKOUT', now: NOW });
    s = reducer(s, { type: 'ADD_EXERCISES', exerciseIds: ['bench'], edit: true });
    s = fillFirst(s);
    s = reducer(s, { type: 'CANCEL_EDIT' });
    expect(s.editing).toBeNull();
    expect(s.history).toBe(before.history);
  });

  it('an empty past workout is rejected', () => {
    let s = reducer(withHistory(), { type: 'NEW_PAST_WORKOUT', now: NOW });
    expect(reducer(s, { type: 'SAVE_EDIT' })).toBe(s);
    s = reducer(s, { type: 'ADD_EXERCISES', exerciseIds: ['bench'], edit: true });
    expect(reducer(s, { type: 'SAVE_EDIT' })).toBe(s); // no filled sets
  });

  it('rejects a start in the future or a duration outside the limits', () => {
    const s = initialState();
    expect(reducer(s, { type: 'NEW_PAST_WORKOUT', now: NOW, startedAt: NOW + 60_000 })).toBe(s);
    expect(reducer(s, { type: 'NEW_PAST_WORKOUT', now: NOW, durationMin: 0 })).toBe(s);
    expect(reducer(s, { type: 'NEW_PAST_WORKOUT', now: NOW, durationMin: 25 * 60 })).toBe(s);
    let d = reducer(s, { type: 'NEW_PAST_WORKOUT', now: NOW });
    const draft = d.editing;
    d = reducer(d, { type: 'SET_EDIT_TIMING', startedAt: NOW + 1, durationMin: 30, now: NOW });
    expect(d.editing).toBe(draft);
  });

  it('a new date can be set on the draft before saving', () => {
    let s = reducer(withHistory(), { type: 'NEW_PAST_WORKOUT', now: NOW });
    const at = NOW - 10 * 86_400_000;
    s = reducer(s, { type: 'SET_EDIT_TIMING', startedAt: at, durationMin: 30, now: NOW });
    expect(isPastDraft(s.editing)).toBe(true);
    s = reducer(s, { type: 'ADD_EXERCISES', exerciseIds: ['bench'], edit: true });
    s = reducer(fillFirst(s), { type: 'SAVE_EDIT' });
    expect(s.history.at(-1)!.startedAt).toBe(at);
    expect(s.history).toHaveLength(3);
  });

  it('old saved data, also with a draft of an existing workout, still loads unchanged', () => {
    const old = withHistory();
    const saved = { ...old, editing: { ...old.history[0], name: 'Kladde' } };
    const loaded = loadState(JSON.stringify(saved));
    expect(loaded.history).toEqual(old.history);
    expect(loaded.editing).toEqual(saved.editing);
    expect(isPastDraft(loaded.editing)).toBe(false);
    // and a saved past draft survives a reload
    const draft = reducer(old, { type: 'NEW_PAST_WORKOUT', now: NOW });
    expect(isPastDraft(loadState(JSON.stringify(draft)).editing)).toBe(true);
  });
});

describe('past workout confirmation (#638)', () => {
  it('names the day and short month', () => {
    expect(pastAddedText(new Date(2026, 10, 29, 10).getTime())).toBe('Træning tilføjet 29. nov');
    expect(pastAddedText(new Date(2026, 4, 1, 10).getTime())).toBe('Træning tilføjet 1. maj');
  });
});

describe('past workout from an empty calendar day (#639)', () => {
  it('only days before today can get a past workout', () => {
    expect(canAddPastOnDay(new Date(2026, 11, 9).getTime(), NOW)).toBe(true);
    expect(canAddPastOnDay(new Date(2026, 10, 30).getTime(), NOW)).toBe(true);
    expect(canAddPastOnDay(new Date(2026, 11, 10).getTime(), NOW)).toBe(false);
    expect(canAddPastOnDay(new Date(2026, 11, 11).getTime(), NOW)).toBe(false);
  });

  it('starts on the chosen day at the current hour and saves into History on that day', () => {
    const startedAt = pastStartOnDay(new Date(2026, 11, 3).getTime(), NOW);
    expect(startedAt).toBe(new Date(2026, 11, 3, 14, 0, 0).getTime());
    let s = reducer(initialState(), { type: 'NEW_PAST_WORKOUT', now: NOW, startedAt });
    expect(s.editing?.startedAt).toBe(startedAt);
    s = reducer(s, { type: 'ADD_EXERCISES', exerciseIds: ['bench'], edit: true });
    s = reducer(fillFirst(s), { type: 'SAVE_EDIT' });
    expect(s.history).toHaveLength(1);
    expect(new Date(s.history[0].startedAt).getDate()).toBe(3);
  });
});
