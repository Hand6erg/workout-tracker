import { describe, expect, it } from 'vitest';
import { initialState, loadState, mergeStates, reducer, templateChangeText, templateChanges, trackedReducer } from './logic';
import type { AppState, SetEntry, Template, Workout } from './types';

let n = 0;
const set = (done = true, warmup = false): SetEntry => ({ id: `s${n++}`, weight: '50', reps: '8', rpe: '', done, ...(warmup ? { warmup } : {}) });
const sets = (k: number) => Array.from({ length: k }, () => set());

const tpl: Template = {
  id: 'tpl',
  name: 'Overkrop',
  exercises: [
    { exerciseId: 'bench', sets: 3 },
    { exerciseId: 'row', sets: 3, supersetId: 'a' },
    { exerciseId: 'dips', sets: 2, supersetId: 'a' },
  ],
};

function workout(exercises: Workout['exercises'], templateId: string | undefined = 'tpl'): Workout {
  return { id: 'w1', name: 'Overkrop', startedAt: 1000, finishedAt: 2000, exercises, ...(templateId ? { templateId } : {}) };
}

function state(w: Workout): AppState {
  return { ...initialState(), templates: [tpl], history: [w] };
}

const same = () => [
  { id: 'a', exerciseId: 'bench', sets: [set(true, true), ...sets(3)] },
  { id: 'b', exerciseId: 'row', sets: sets(3) },
  { id: 'c', exerciseId: 'dips', sets: [...sets(2), set(false)] },
];

describe('opdatér skabelonen – forskelle (#488)', () => {
  it('en uændret træning giver ingen ændringer (opvarmning og tomme sæt tæller ikke)', () => {
    expect(templateChanges(state(workout(same())), 'w1')).toEqual([]);
  });

  it('uden skabelon eller med en slettet skabelon er der ingen ændringer', () => {
    expect(templateChanges(state(workout(same(), undefined)), 'w1')).toEqual([]);
    expect(templateChanges({ ...state(workout(same())), templates: [] }, 'w1')).toEqual([]);
    expect(templateChanges(state(workout(same())), 'ukendt')).toEqual([]);
  });

  it('finder tilføjede, fjernede og ændrede øvelser', () => {
    const w = workout([
      { id: 'a', exerciseId: 'bench', sets: sets(4) },
      { id: 'b', exerciseId: 'row', sets: sets(3) },
      { id: 'c', exerciseId: 'dips', sets: [set(false)] },
      { id: 'd', exerciseId: 'face-pull', sets: [...sets(3), set(false)] },
    ]);
    expect(templateChanges(state(w), 'w1')).toEqual([
      { id: 'sets:bench', kind: 'sets', exerciseId: 'bench', from: 3, to: 4 },
      { id: 'remove:dips', kind: 'remove', exerciseId: 'dips' },
      { id: 'add:face-pull', kind: 'add', exerciseId: 'face-pull', sets: 3 },
    ]);
  });
});

describe('opdatér skabelonen – gem ændringer (#488)', () => {
  const changed = () =>
    workout([
      { id: 'a', exerciseId: 'bench', sets: sets(4) },
      { id: 'b', exerciseId: 'row', sets: sets(3) },
      { id: 'd', exerciseId: 'face-pull', sets: sets(3), repMin: 12, repMax: 15 },
    ]);

  it('alle ændringer gemmes i skabelonen; supersættet med kun én øvelse ryddes op', () => {
    const s = reducer(state(changed()), { type: 'APPLY_TEMPLATE_CHANGES', workoutId: 'w1', changeIds: ['sets:bench', 'remove:dips', 'add:face-pull'] });
    expect(s.templates[0].exercises).toEqual([
      { exerciseId: 'bench', sets: 4 },
      { exerciseId: 'row', sets: 3 },
      { exerciseId: 'face-pull', sets: 3, repMin: 12, repMax: 15 },
    ]);
    expect(templateChanges(s, 'w1')).toEqual([]);
  });

  it('kun de valgte ændringer gemmes; ukendte id\'er ignoreres', () => {
    const s0 = state(changed());
    const s = reducer(s0, { type: 'APPLY_TEMPLATE_CHANGES', workoutId: 'w1', changeIds: ['add:face-pull', 'ukendt'] });
    expect(s.templates[0].exercises.map((e) => [e.exerciseId, e.sets])).toEqual([
      ['bench', 3],
      ['row', 3],
      ['dips', 2],
      ['face-pull', 3],
    ]);
    expect(reducer(s0, { type: 'APPLY_TEMPLATE_CHANGES', workoutId: 'w1', changeIds: ['ukendt'] })).toBe(s0);
    expect(reducer(s0, { type: 'APPLY_TEMPLATE_CHANGES', workoutId: 'nej', changeIds: ['add:face-pull'] })).toBe(s0);
  });

  it('ændringen stemples og overlever fletning med en ældre udgave fra en anden enhed', () => {
    const s0 = state(changed());
    const s = trackedReducer(s0, { type: 'APPLY_TEMPLATE_CHANGES', workoutId: 'w1', changeIds: ['sets:bench'], at: 5000 });
    expect(s.templates[0].updatedAt).toBe(5000);
    const remote = { ...s0, templates: [{ ...tpl, updatedAt: 100 }] };
    const merged = mergeStates(s, remote);
    expect(merged.templates.find((t) => t.id === 'tpl')!.exercises[0].sets).toBe(4);
  });

  it('gamle gemte data indlæses uændret', () => {
    const s0 = state(changed());
    const loaded = loadState(JSON.stringify(s0));
    expect(loaded.templates).toEqual(s0.templates);
    expect(templateChanges(loaded, 'w1').map((c) => c.id)).toEqual(['sets:bench', 'remove:dips', 'add:face-pull']);
  });
});

describe('opdatér skabelonen – tekst (#489)', () => {
  it('beskriver hver slags ændring på dansk', () => {
    expect(templateChangeText({ id: 'add:fp', kind: 'add', exerciseId: 'fp', sets: 3 }, 'Face pull')).toBe('+ Face pull (3 sæt)');
    expect(templateChangeText({ id: 'remove:dips', kind: 'remove', exerciseId: 'dips' }, 'Dips')).toBe('− Dips');
    expect(templateChangeText({ id: 'sets:bench', kind: 'sets', exerciseId: 'bench', from: 3, to: 4 }, 'Bænkpres')).toBe('Bænkpres 3 → 4 sæt');
  });
});
