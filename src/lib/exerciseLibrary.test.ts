import { describe, expect, it } from 'vitest';
import { LIBRARY_EXERCISES, LIBRARY_INFO } from './exerciseLibrary';
import { exercisePattern, generateWorkout, initialState, injuryFor, loadState, matchImportExercise, musclesOf, reducer, searchExercises, searchKey } from './logic';
import { SEED_EXERCISES } from './seed';
import { EQUIPMENT, INJURY_AREAS, MUSCLES } from './types';

const NOW = new Date(2026, 11, 1, 12).getTime();

describe('exercise library (#1102)', () => {
  it('has unique ids, names and English names', () => {
    const unique = (list: string[]) => expect(list.filter((x, i) => list.indexOf(x) !== i)).toEqual([]);
    unique(SEED_EXERCISES.map((e) => e.id));
    unique(SEED_EXERCISES.map((e) => searchKey(e.name)));
    unique(LIBRARY_EXERCISES.flatMap((e) => LIBRARY_INFO[e.id].english));
  });

  it('has barbell, dumbbell and cable exercises for every muscle group', () => {
    for (const muscle of MUSCLES) {
      for (const equipment of ['Stang', 'Håndvægt', 'Kabel']) {
        expect(SEED_EXERCISES.some((e) => e.muscle === muscle && e.equipment === equipment), `${muscle}/${equipment}`).toBe(true);
      }
    }
    for (const equipment of EQUIPMENT) expect(SEED_EXERCISES.filter((e) => e.equipment === equipment).length).toBeGreaterThan(25);
  });

  it('only uses known muscles and body parts, never the primary muscle as a helper', () => {
    for (const e of LIBRARY_EXERCISES) {
      const info = LIBRARY_INFO[e.id];
      expect(info.english.length, e.id).toBeGreaterThan(0);
      for (const m of info.secondary) expect(MUSCLES, e.id).toContain(m);
      expect(info.secondary, e.id).not.toContain(e.muscle);
      for (const a of info.areas) expect(INJURY_AREAS, e.id).toContain(a);
    }
  });

  it('every library exercise is found by its English names, also when imported', () => {
    const s = initialState();
    for (const e of LIBRARY_EXERCISES) {
      for (const alias of LIBRARY_INFO[e.id].english) {
        expect(searchExercises(s, alias).map((h) => h.exercise.id), alias).toContain(e.id);
        expect(matchImportExercise(s, alias), alias).toBe(e.id);
      }
    }
  });

  it('looks up helper muscles, pattern and injuries by id', () => {
    const byId = (id: string) => SEED_EXERCISES.find((e) => e.id === id)!;
    expect(musclesOf(byId('db-bench')).secondary).toEqual(['Arme', 'Skuldre']);
    expect(exercisePattern(byId('rear-delt-fly'))).toBe('pull');
    expect(exercisePattern(byId('sumo-deadlift'))).toBe('legs');
    expect(exercisePattern(byId('barbell-curl'))).toBe('pull');
    const s = reducer(initialState(), { type: 'ADD_INJURY', injury: { area: 'Knæ' }, now: NOW });
    expect(injuryFor(s, 'front-squat', NOW)).not.toBeNull();
    expect(injuryFor(s, 'hip-thrust', NOW)).toBeNull();
  });

  it('old data gets the new exercises and keeps history, templates and own exercises', () => {
    const base = initialState();
    const own = { id: 'own-1', name: 'Hip thrust', muscle: 'Ben' as const, equipment: 'Stang' as const, custom: true };
    const old = {
      ...base,
      exercises: [...base.exercises.filter((e) => !(e.id in LIBRARY_INFO)), own],
      history: [{ id: 'w', name: 'Ben', startedAt: NOW, finishedAt: NOW + 1, exercises: [{ id: 'we', exerciseId: 'own-1', sets: [] }] }],
    };
    const s = loadState(JSON.stringify(old));
    expect(s.exercises.find((e) => e.id === 'own-1')).toEqual(own);
    expect(s.exercises.map((e) => e.id).sort()).toEqual([...SEED_EXERCISES.map((e) => e.id), 'own-1'].sort());
    expect(s.history).toEqual(old.history);
    expect(s.templates).toEqual(old.templates);
  });

  it('generated workouts prefer the basic exercises until you have used others', () => {
    const plan = (s = initialState()) => generateWorkout(s, { minutes: 45, muscles: ['Ben'], now: NOW }).map((e) => e.exerciseId);
    for (const id of plan()) expect(id in LIBRARY_INFO, id).toBe(false);
    expect(plan({ ...initialState(), favorites: ['front-squat'] })).toContain('front-squat');
  });
});
