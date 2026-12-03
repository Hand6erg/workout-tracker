import { describe, expect, it } from 'vitest';
import { VARIATION_MAX, VARIATION_PRESETS, cleanVariation, exerciseLabel, formatTemplateLine, initialState, loadState, mergeStates, reducer, variationChoices, variationOf, variationsUsed, workoutSummary, workoutVariation } from './logic';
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

/** Bænkpres med ét afkrydset sæt og en variant, afsluttet */
function finishedBench(s0: AppState | null, variation: string, weight = '60', at = T0): AppState {
  let s = reducer(s0 ?? initialState(), { type: 'START_WORKOUT', now: at });
  s = reducer(s, { type: 'ADD_EXERCISES', exerciseIds: ['bench'] });
  const weId = s.active!.exercises[0].id;
  const setId = s.active!.exercises[0].sets[0].id;
  s = reducer(s, { type: 'UPDATE_SET', weId, setId, patch: { weight, reps: '5' } });
  s = reducer(s, { type: 'TOGGLE_SET', weId, setId, now: at + 60_000 });
  s = reducer(s, { type: 'SET_EXERCISE_VARIATION', weId, variation });
  return reducer(s, { type: 'FINISH_WORKOUT', now: at + 3_600_000 });
}

describe('øvelsesvarianter – vælg og behold (#480)', () => {
  it('variationOf giver et renset felt eller intet', () => {
    expect(variationOf({ variation: ' Pause ' })).toEqual({ variation: 'Pause' });
    expect(variationOf({ variation: '' })).toEqual({});
    expect(variationOf({})).toEqual({});
    expect(variationOf({ variation: 7 })).toEqual({});
  });

  it('variationChoices viser brugte varianter først og derefter hurtigvalg uden dubletter', () => {
    const s = { history: [done('a', T0, 'Fodstøtte'), done('b', T0 + 1, 'pause'), done('c', T0 + 2, 'pause')] };
    const c = variationChoices(s, 'bench');
    expect(c.slice(0, 2)).toEqual(['pause', 'Fodstøtte']);
    expect(c.filter((v) => v.toLowerCase() === 'pause')).toHaveLength(1);
    expect(c).toContain('Smalt greb');
    expect(variationChoices({ history: [] }, 'bench')).toEqual([...VARIATION_PRESETS]);
  });

  it('workoutVariation giver varianten, når alle forekomster har samme', () => {
    const w = done('a', T0, 'Pause');
    expect(workoutVariation(w, 'bench')).toBe('Pause');
    expect(workoutVariation(done('b', T0), 'bench')).toBe('');
    const mixed = { exercises: [...w.exercises, { ...done('c', T0).exercises[0] }] };
    expect(workoutVariation(mixed, 'bench')).toBe('');
  });

  it('"Gentag" og "Gem som skabelon" beholder varianten, og en skabelon starter med den', () => {
    let s = finishedBench(null, 'Pause');
    const id = s.history[0].id;
    expect(s.history[0].exercises[0].variation).toBe('Pause');

    const repeated = reducer(s, { type: 'REPEAT_WORKOUT', workoutId: id, now: T0 + 86_400_000 });
    expect(repeated.active!.exercises[0].variation).toBe('Pause');

    s = reducer(s, { type: 'SAVE_TEMPLATE_FROM_WORKOUT', workoutId: id, name: 'Pausebænk' });
    const tpl = s.templates.find((t) => t.name === 'Pausebænk')!;
    expect(tpl.exercises[0].variation).toBe('Pause');
    expect(formatTemplateLine({ name: 'Bænkpres' }, tpl.exercises[0])).toBe('Bænkpres · Pause 1 sæt');

    s = reducer({ ...s, lastFinishedId: null }, { type: 'START_WORKOUT', templateId: tpl.id, now: T0 + 2 * 86_400_000 });
    expect(s.active!.exercises[0].variation).toBe('Pause');
  });

  it('en skabelon uden variant starter som før (standardudgaven)', () => {
    let s = initialState();
    s = { ...s, templates: [{ id: 't', name: 'A', exercises: [{ exerciseId: 'bench', sets: 3 }] }] };
    s = reducer(s, { type: 'START_WORKOUT', templateId: 't', now: T0 });
    expect('variation' in s.active!.exercises[0]).toBe(false);
  });

  it('opsummeringens rekorder viser varianten', () => {
    const first = finishedBench(null, 'Pause', '50');
    const s = finishedBench({ ...first, lastFinishedId: null }, 'Pause', '60', T0 + 86_400_000);
    const sum = workoutSummary(s, s.history[0].id)!;
    expect(sum.records.map((r) => r.name)).toContain('Bænkpres · Pause');
  });
});
