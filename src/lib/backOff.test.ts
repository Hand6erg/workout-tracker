import { describe, expect, it } from 'vitest';
import { backOffFill, backOffPct, floorLoadableKg, initialState, loadState, reducer } from './logic';
import type { AppState } from './types';

const T0 = Date.UTC(2026, 0, 5, 10);

/** Aktiv træning med én øvelse og `n` tomme sæt */
function started(exerciseId: string, n: number, base: AppState = initialState()): { s: AppState; weId: string } {
  let s = reducer(base, { type: 'START_WORKOUT', now: T0 });
  s = reducer(s, { type: 'ADD_EXERCISES', exerciseIds: [exerciseId] });
  const weId = s.active!.exercises[0].id;
  while (s.active!.exercises[0].sets.length < n) s = reducer(s, { type: 'ADD_SET', weId });
  while (s.active!.exercises[0].sets.length > n) s = reducer(s, { type: 'REMOVE_SET', weId, setId: s.active!.exercises[0].sets.at(-1)!.id });
  return { s, weId };
}

function fillSet(s: AppState, weId: string, i: number, weight: string, reps: string, done: boolean): AppState {
  const set = s.active!.exercises.find((e) => e.id === weId)!.sets[i];
  s = reducer(s, { type: 'UPDATE_SET', weId, setId: set.id, patch: { weight, reps } });
  return done ? reducer(s, { type: 'TOGGLE_SET', weId, setId: set.id, now: T0 }) : s;
}

const sets = (s: AppState) => s.active!.exercises[0].sets.map((x) => [x.weight, x.reps, x.done]);

describe('back-off-sæt (#465)', () => {
  it('topsæt 100 kg × 3 med 10 % → de tomme sæt får 90 kg × 3', () => {
    let { s, weId } = started('squat', 3);
    s = fillSet(s, weId, 0, '100', '3', true);
    expect(backOffFill(s, weId)).toMatchObject({ weight: 90, reps: '3', pct: 10, topIdx: 0 });
    s = reducer(s, { type: 'FILL_BACK_OFF', weId });
    expect(sets(s)).toEqual([
      ['100', '3', true],
      ['90', '3', false],
      ['90', '3', false],
    ]);
  });

  it('rører aldrig afkrydsede sæt eller sæt med en indtastet vægt', () => {
    let { s, weId } = started('squat', 4);
    s = fillSet(s, weId, 0, '100', '3', true);
    s = fillSet(s, weId, 1, '95', '3', true);
    s = fillSet(s, weId, 2, '85', '5', false);
    s = reducer(s, { type: 'FILL_BACK_OFF', weId });
    expect(sets(s)).toEqual([
      ['100', '3', true],
      ['95', '3', true],
      ['85', '5', false],
      ['90', '3', false],
    ]);
  });

  it('5 % af 102,5 kg runder ned til en vægt man kan lægge på stangen', () => {
    let { s, weId } = started('bench', 2);
    s = reducer(s, { type: 'SET_BACK_OFF_PCT', exerciseId: 'bench', pct: 5 });
    s = fillSet(s, weId, 0, '102,5', '2', true);
    // 97,375 kg → 97,5 er over målet, så 95 kg (mindste skive 1,25 kg pr. side)
    expect(backOffFill(s, weId)!.weight).toBe(95);
    s = reducer(s, { type: 'FILL_BACK_OFF', weId });
    expect(sets(s)[1]).toEqual(['95', '2', false]);
  });

  it('håndvægte runder ned til øvelsens vægtspring', () => {
    const s = initialState();
    expect(floorLoadableKg(25.2, s, 'curl')).toBe(24);
    expect(floorLoadableKg(26, s, 'curl')).toBe(26);
  });

  it('intet topsæt eller ingen tomme sæt → ingen ændring', () => {
    let { s, weId } = started('squat', 3);
    expect(backOffFill(s, weId)).toBeNull();
    expect(reducer(s, { type: 'FILL_BACK_OFF', weId })).toBe(s);
    s = fillSet(s, weId, 0, '100', '3', false);
    expect(reducer(s, { type: 'FILL_BACK_OFF', weId })).toBe(s);
    s = fillSet(s, weId, 0, '100', '3', true);
    s = fillSet(s, weId, 1, '90', '3', false);
    s = fillSet(s, weId, 2, '90', '3', false);
    expect(backOffFill(s, weId)).toBeNull();
    expect(reducer(s, { type: 'FILL_BACK_OFF', weId })).toBe(s);
  });

  it('procenten gemmes pr. øvelse; ugyldige værdier ignoreres', () => {
    let s = initialState();
    expect(backOffPct(s, 'squat')).toBe(10);
    s = reducer(s, { type: 'SET_BACK_OFF_PCT', exerciseId: 'squat', pct: 15 });
    expect(backOffPct(s, 'squat')).toBe(15);
    expect(reducer(s, { type: 'SET_BACK_OFF_PCT', exerciseId: 'squat', pct: 12 })).toBe(s);
    expect(reducer(s, { type: 'SET_BACK_OFF_PCT', exerciseId: 'squat', pct: 50 })).toBe(s);
    expect(reducer(s, { type: 'SET_BACK_OFF_PCT', exerciseId: 'squat', pct: NaN })).toBe(s);
    s = reducer(s, { type: 'SET_BACK_OFF_PCT', exerciseId: 'squat' });
    expect(backOffPct(s, 'squat')).toBe(10);
    expect(s.exercises.find((e) => e.id === 'squat')).not.toHaveProperty('backOffPct');
  });

  it('gamle data uden back-off indlæses uændret; ugyldig gemt procent giver 10 %', () => {
    const old = initialState();
    const loaded = loadState(JSON.stringify(old))!;
    expect(loaded.exercises).toEqual(old.exercises);
    expect(backOffPct(loaded, 'squat')).toBe(10);
    const bad = { ...old, exercises: old.exercises.map((e) => (e.id === 'squat' ? { ...e, backOffPct: 13 } : e)) };
    expect(backOffPct(loadState(JSON.stringify(bad))!, 'squat')).toBe(10);
    const good = { ...old, exercises: old.exercises.map((e) => (e.id === 'squat' ? { ...e, backOffPct: 20 } : e)) };
    expect(backOffPct(loadState(JSON.stringify(good))!, 'squat')).toBe(20);
  });
});
