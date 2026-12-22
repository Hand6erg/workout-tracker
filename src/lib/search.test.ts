import { describe, expect, it } from 'vitest';
import { searchExercises, searchHint, searchKey, withinOneTypo } from './logic';
import { SEED_EXERCISES } from './seed';
import type { Exercise } from './types';

const state = { exercises: SEED_EXERCISES };
const names = (q: string, s: { exercises: Exercise[] } = state) => searchExercises(s, q).map((h) => h.exercise.name);

describe('searchKey', () => {
  it('ignores case, hyphens, spaces and accents but keeps æ/ø/å', () => {
    expect(searchKey('Pull-up')).toBe('pullup');
    expect(searchKey(' pull UP ')).toBe('pullup');
    expect(searchKey('Café Crème')).toBe('cafecreme');
    expect(searchKey('Dødløft på bænk')).toBe('dødløftpåbænk');
  });
});

describe('withinOneTypo', () => {
  it('accepts one added, missing, swapped or changed letter', () => {
    expect(withinOneTypo('bænkpers', 'bænkpres')).toBe(true);
    expect(withinOneTypo('bænkpes', 'bænkpres')).toBe(true);
    expect(withinOneTypo('bænkprees', 'bænkpres')).toBe(true);
    expect(withinOneTypo('bænkprxs', 'bænkpres')).toBe(true);
    expect(withinOneTypo('bnækpers', 'bænkpres')).toBe(false);
  });
});

describe('searchExercises (#610)', () => {
  it('finds built-in exercises by English name and nickname', () => {
    expect(names('bench')[0]).toBe('Bænkpres');
    expect(names('ohp')[0]).toBe('Militærpres');
    expect(names('deadlift')[0]).toBe('Dødløft');
    expect(names('RDL')[0]).toBe('Rumænsk dødløft');
    expect(names('overhead press')[0]).toBe('Militærpres');
  });

  it('ignores hyphens and spaces', () => {
    expect(names('pull up')[0]).toBe('Pull-up');
    expect(names('pullup')[0]).toBe('Pull-up');
  });

  it('tolerates one typo for 4+ letters', () => {
    expect(names('bænkpers')[0]).toBe('Bænkpres');
    expect(searchExercises(state, 'bænkpers')[0].reason).toBe('typo');
    expect(names('ohq')).toEqual([]);
  });

  it('lists muscle matches after exercises whose name contains the word', () => {
    const own: Exercise = { id: 'own', name: 'Brystpres maskine', muscle: 'Bryst', equipment: 'Maskine', custom: true };
    const list = names('bryst', { exercises: [...SEED_EXERCISES, own] });
    expect(list.indexOf('Brystpres maskine')).toBeLessThan(list.indexOf('Bænkpres'));
    const chest = SEED_EXERCISES.filter((e) => e.muscle === 'Bryst').map((e) => e.name);
    for (const name of chest) expect(list).toContain(name);
  });

  it('matches equipment', () => {
    const list = searchExercises(state, 'håndvægt');
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((h) => h.exercise.equipment === 'Håndvægt')).toBe(true);
    expect(list.find((h) => h.exercise.id === 'curl')?.reason).toBe('equipment');
  });

  it('keeps the exact name above names that contain it', () => {
    const list = names('Bænkpres');
    expect(list[0]).toBe('Bænkpres');
    expect(list).toContain('Skrå bænkpres');
  });

  it('returns everything in the old order for an empty query', () => {
    expect(names('  ')).toEqual(SEED_EXERCISES.map((e) => e.name));
  });

  it('ranks own exercises by name only', () => {
    const own: Exercise = { id: 'bench', name: 'Bench special', muscle: 'Bryst', equipment: 'Stang', custom: true };
    const s = { exercises: [...SEED_EXERCISES.filter((e) => e.id !== 'bench'), own] };
    const hits = searchExercises(s, 'bench');
    expect(hits[0].exercise.name).toBe('Bench special');
    expect(hits[0].reason).toBe('name');
    // Et eget navn får ikke de indbyggede aliaser
    expect(searchExercises(s, 'flat bench').map((h) => h.exercise.name)).not.toContain('Bench special');
  });

  it('says why a result matched', () => {
    const [bench] = searchExercises(state, 'bench');
    expect(bench).toMatchObject({ reason: 'alias', alias: 'bench', aliasKind: 'english' });
    expect(searchHint(bench)).toBe('engelsk: bench');
    expect(searchHint(searchExercises(state, 'knæbøj')[0])).toBe('kaldes også: knæbøj');
    expect(searchHint(searchExercises(state, 'bryst').find((h) => h.exercise.id === 'bench')!)).toBe('muskel: Bryst');
    expect(searchHint(searchExercises(state, 'bænkpers')[0])).toBe('mente du Bænkpres?');
    expect(searchHint(searchExercises(state, 'squat')[0])).toBeNull();
  });
});
