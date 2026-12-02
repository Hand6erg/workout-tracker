import { describe, expect, it } from 'vitest';
import { VARIATION_MAX, VARIATION_PRESETS, cleanVariation, exerciseLabel, initialState, loadState, mergeStates, reducer, variationsUsed } from './logic';
import type { AppState, Workout } from './types';

const T0 = new Date('2026-11-15T10:00:00').getTime();

function withBench(): { s: AppState; weId: string } {
  let s = reducer(initialState(), { type: 'START_WORKOUT', now: T0 });
  s = reducer(s, { type: 'ADD_EXERCISES', exerciseIds: ['bench'] });
  return { s, weId: s.active!.exercises[0].id };
}

const done = (id: string, at: number, variation?: string, exerciseId = 'bench'): Workout => ({
  id,
  name: 'Bryst',
  startedAt: at,
  finishedAt: at + 3_600_000,
  exercises: [{ id: `${id}-e`, exerciseId, sets: [{ id: `${id}-s`, weight: '80', reps: '5', rpe: '', done: true }], ...(variation !== undefined ? { variation } : {}) }],
});

describe('øvelsesvarianter – logik (#479)', () => {
  it('har danske hurtigvalg', () => {
    expect(VARIATION_PRESETS).toEqual(['Pause', 'Smalt greb', 'Bredt greb', 'Bred stand', 'Tempo']);
  });

  it('cleanVariation trimmer, samler mellemrum, forkorter og afviser ikke-tekst', () => {
    expect(cleanVariation('  Smalt   greb ')).toBe('Smalt greb');
    expect(cleanVariation('   ')).toBe('');
    expect(cleanVariation(42)).toBe('');
    expect(cleanVariation(undefined)).toBe('');
    expect(cleanVariation('x'.repeat(60))).toHaveLength(VARIATION_MAX);
  });

  it('exerciseLabel viser "Bænkpres · Pause" og blot navnet uden variant', () => {
    expect(exerciseLabel('Bænkpres', 'Pause')).toBe('Bænkpres · Pause');
    expect(exerciseLabel('Bænkpres')).toBe('Bænkpres');
    expect(exerciseLabel('Bænkpres', '  ')).toBe('Bænkpres');
  });

  it('sætter, renser og fjerner varianten i den aktive træning', () => {
    const { s, weId } = withBench();
    const a = reducer(s, { type: 'SET_EXERCISE_VARIATION', weId, variation: '  Pause ' });
    expect(a.active!.exercises[0].variation).toBe('Pause');
    expect(reducer(a, { type: 'SET_EXERCISE_VARIATION', weId, variation: 'Pause' }).active!.exercises[0]).toBe(a.active!.exercises[0]);
    const b = reducer(a, { type: 'SET_EXERCISE_VARIATION', weId, variation: '' });
    expect('variation' in b.active!.exercises[0]).toBe(false);
    expect(reducer(initialState(), { type: 'SET_EXERCISE_VARIATION', weId, variation: 'Pause' }).active).toBeNull();
  });

  it('sætter og fjerner varianten i en træning, der rettes', () => {
    let s: AppState = { ...initialState(), history: [done('w1', T0)] };
    s = reducer(s, { type: 'EDIT_WORKOUT', workoutId: 'w1' });
    s = reducer(s, { type: 'SET_EXERCISE_VARIATION', weId: 'w1-e', variation: 'Smalt greb', edit: true });
    expect(s.editing!.exercises[0].variation).toBe('Smalt greb');
    expect(s.history[0].exercises[0].variation).toBeUndefined();
    expect(s.active).toBeNull();
    s = reducer(s, { type: 'SAVE_EDIT' });
    expect(s.editing).toBeNull();
    expect(s.history[0].exercises[0].variation).toBe('Smalt greb');
    s = reducer(s, { type: 'EDIT_WORKOUT', workoutId: 'w1' });
    s = reducer(s, { type: 'SET_EXERCISE_VARIATION', weId: 'w1-e', variation: ' ', edit: true });
    expect('variation' in s.editing!.exercises[0]).toBe(false);
  });

  it('variationsUsed: mest brugt først, så senest brugt; kun den valgte øvelse og afsluttede træninger', () => {
    const s = {
      ...initialState(),
      history: [done('w4', T0 + 4, 'Tempo'), done('w3', T0 + 3, 'pause'), done('w2', T0 + 2, 'Smalt greb'), done('w1', T0 + 1, 'Pause'), done('w0', T0, undefined), done('w5', T0 + 5, 'Bred stand', 'squat')],
    };
    expect(variationsUsed(s, 'bench')).toEqual(['pause', 'Tempo', 'Smalt greb']);
    expect(variationsUsed(s, 'squat')).toEqual(['Bred stand']);
    expect(variationsUsed(s, 'deadlift')).toEqual([]);
  });

  it('gamle data uden varianter indlæses uændret; ugyldige varianter fjernes', () => {
    const old = { ...initialState(), history: [done('w1', T0)] };
    const loaded = loadState(JSON.stringify(old));
    expect(loaded.history[0]).toEqual(old.history[0]);
    const bad = { ...initialState(), history: [done('w1', T0, 'Pause'), { ...done('w2', T0 + 1), exercises: [{ ...done('w2', T0 + 1).exercises[0], variation: 7 }] }] };
    const l2 = loadState(JSON.stringify(bad));
    expect(l2.history[0].exercises[0].variation).toBe('Pause');
    expect('variation' in l2.history[1].exercises[0]).toBe(false);
  });

  it('varianter overlever fletning mellem enheder', () => {
    const local = { ...initialState(), history: [done('w1', T0, 'Pause')] };
    const remote = { ...initialState(), history: [done('w2', T0 + 10, 'Smalt greb')] };
    const merged = mergeStates(local, remote);
    const byId = Object.fromEntries(merged.history.map((w) => [w.id, w.exercises[0].variation]));
    expect(byId).toEqual({ w1: 'Pause', w2: 'Smalt greb' });
  });
});
