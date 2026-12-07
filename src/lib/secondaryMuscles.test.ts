import { describe, expect, it } from 'vitest';
import { cleanSecondaryMuscles, initialState, loadState, musclesOf, musclesText, reducer } from './logic';
import { SEED_EXERCISES } from './seed';
import type { AppState, Muscle } from './types';
import { MUSCLES } from './types';

const T0 = new Date(2026, 11, 1, 12).getTime();

function withOwn(): AppState {
  return reducer(initialState(), { type: 'ADD_CUSTOM_EXERCISE', id: 'own', name: 'Hip thrust', muscle: 'Ben', equipment: 'Stang' });
}

describe('secondary muscles (#568)', () => {
  it('gives every built-in exercise a primary and a secondary list without its primary', () => {
    for (const ex of SEED_EXERCISES) {
      const { primary, secondary } = musclesOf(ex);
      expect(primary).toBe(ex.muscle);
      expect(secondary).not.toContain(primary);
      for (const m of secondary) expect(MUSCLES).toContain(m);
      expect(new Set(secondary).size).toBe(secondary.length);
    }
  });

  it('knows the common helper muscles', () => {
    const byId = (id: string) => SEED_EXERCISES.find((e) => e.id === id)!;
    expect(musclesOf(byId('bench')).secondary).toEqual(['Arme', 'Skuldre']);
    expect(musclesOf(byId('deadlift')).secondary).toEqual(['Ben']);
    expect(musclesOf(byId('squat')).secondary).toEqual(['Mave']);
    expect(musclesOf(byId('curl')).secondary).toEqual([]);
    expect(musclesText(byId('bench'))).toBe('Primær: Bryst · Sekundær: Arme, Skuldre');
    expect(musclesText(byId('curl'))).toBe('Primær: Arme');
  });

  it('cleans input: unknown, duplicate and primary muscles are dropped', () => {
    expect(cleanSecondaryMuscles(['Mave', 'Ben', 'Fod', 'Mave', 7], 'Ben')).toEqual(['Mave']);
    expect(cleanSecondaryMuscles('Mave', 'Ben')).toEqual([]);
  });

  it('sets, cleans and clears secondary muscles on own exercises and bumps updatedAt', () => {
    let s = withOwn();
    s = reducer(s, { type: 'SET_SECONDARY_MUSCLES', exerciseId: 'own', muscles: ['Mave', 'Ben', 'Ryg', 'Ryg', 'X' as Muscle], now: T0 });
    let own = s.exercises.find((e) => e.id === 'own')!;
    expect(own.secondaryMuscles).toEqual(['Mave', 'Ryg']);
    expect(own.updatedAt).toBe(T0);
    expect(musclesText(own)).toBe('Primær: Ben · Sekundær: Mave, Ryg');
    // Uændret → samme state
    expect(reducer(s, { type: 'SET_SECONDARY_MUSCLES', exerciseId: 'own', muscles: ['Mave', 'Ryg'], now: T0 + 1 })).toBe(s);
    s = reducer(s, { type: 'SET_SECONDARY_MUSCLES', exerciseId: 'own', muscles: [], now: T0 + 2 });
    own = s.exercises.find((e) => e.id === 'own')!;
    expect('secondaryMuscles' in own).toBe(false);
    expect(own.updatedAt).toBe(T0 + 2);
  });

  it('ignores built-in and unknown exercises', () => {
    const s = initialState();
    expect(reducer(s, { type: 'SET_SECONDARY_MUSCLES', exerciseId: 'bench', muscles: ['Ben'], now: T0 })).toBe(s);
    expect(reducer(s, { type: 'SET_SECONDARY_MUSCLES', exerciseId: 'nope', muscles: ['Ben'], now: T0 })).toBe(s);
  });

  it('can create an own exercise with secondary muscles', () => {
    const s = reducer(initialState(), { type: 'ADD_CUSTOM_EXERCISE', id: 'x', name: 'Step-up', muscle: 'Ben', equipment: 'Håndvægt', secondaryMuscles: ['Mave', 'Ben'] });
    expect(s.exercises.find((e) => e.id === 'x')!.secondaryMuscles).toEqual(['Mave']);
  });

  it('loads old data: own exercises without the field have no secondary muscles', () => {
    const old = { ...withOwn() } as AppState;
    const raw = JSON.stringify(old);
    expect(raw).not.toContain('secondaryMuscles');
    const loaded = loadState(raw)!;
    const own = loaded.exercises.find((e) => e.id === 'own')!;
    expect(musclesOf(own)).toEqual({ primary: 'Ben', secondary: [] });
    expect(loaded.history).toEqual(old.history);
    // Indbyggede øvelser får stadig deres hjælpemuskler
    expect(musclesOf(loaded.exercises.find((e) => e.id === 'bench')!).secondary).toEqual(['Arme', 'Skuldre']);
  });

  it('drops a broken saved list safely', () => {
    const own = { ...withOwn().exercises.find((e) => e.id === 'own')!, secondaryMuscles: 'Mave' as unknown as Muscle[] };
    expect(musclesOf(own).secondary).toEqual([]);
  });
});
