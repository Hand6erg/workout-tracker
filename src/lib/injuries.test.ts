import { describe, expect, it } from 'vitest';
import { activeInjuries, injuryFlag, progressSummaryText, activeInjuriesSorted, exerciseInjury, injuryEndFromDate, injuryEndText, injuryName, checkBackup, cleanInjuries, initialState, injuryFor, loadState, mergeStates, reducer, safeSwaps, trackedReducer } from './logic';
import type { AppState, Workout } from './types';

const DAY = 86_400_000;
const NOW = new Date('2026-12-13T10:00:00').getTime();

const workout = (id: string, ids: string[], at: number): Workout => ({
  id,
  name: 'Træning',
  startedAt: at,
  finishedAt: at + 3_600_000,
  exercises: ids.map((exerciseId) => ({ id: `${id}-${exerciseId}`, exerciseId, sets: [{ id: 's', weight: '20', reps: '5', rpe: '', done: true }] })),
});

const withInjuries = (s: AppState = initialState()): AppState => {
  s = reducer(s, { type: 'ADD_INJURY', injury: { exerciseId: 'bench', note: '  ondt i brystet ' }, now: NOW, id: 'i-bench' });
  s = reducer(s, { type: 'ADD_INJURY', injury: { area: 'Knæ' }, now: NOW, id: 'i-knee' });
  return s;
};

describe('Injury mode (#812)', () => {
  it('an exercise injury and a body-part injury affect the right exercises', () => {
    const s = withInjuries();
    expect(s.injuries).toEqual([
      { id: 'i-bench', exerciseId: 'bench', note: 'ondt i brystet', startAt: NOW },
      { id: 'i-knee', area: 'Knæ', startAt: NOW },
    ]);
    expect(injuryFor(s, 'bench', NOW + 1)?.id).toBe('i-bench');
    expect(injuryFor(s, 'squat', NOW + 1)?.id).toBe('i-knee');
    expect(injuryFor(s, 'lunge', NOW + 1)?.id).toBe('i-knee');
    expect(injuryFor(s, 'deadlift', NOW + 1)).toBeNull();
    expect(injuryFor(s, 'ohp', NOW + 1)).toBeNull();
    // Ikke startet endnu
    expect(injuryFor(s, 'bench', NOW - 1)).toBeNull();
  });

  it('an ended injury affects nothing', () => {
    let s = withInjuries();
    s = reducer(s, { type: 'END_INJURY', id: 'i-knee', now: NOW + DAY });
    expect(s.injuries!.find((i) => i.id === 'i-knee')!.endAt).toBe(NOW + DAY);
    expect(injuryFor(s, 'squat', NOW + DAY)).toBeNull();
    expect(injuryFor(s, 'squat', NOW + DAY - 1)?.id).toBe('i-knee');
    expect(activeInjuries(s, NOW + DAY).map((i) => i.id)).toEqual(['i-bench']);
    // En skade med slutdato slutter af sig selv
    const planned = reducer(initialState(), { type: 'ADD_INJURY', injury: { area: 'Albue', endAt: NOW + 7 * DAY }, now: NOW });
    expect(injuryFor(planned, 'curl', NOW + 6 * DAY)).not.toBeNull();
    expect(injuryFor(planned, 'curl', NOW + 7 * DAY)).toBeNull();
  });

  it('a direct exercise injury wins over a body part', () => {
    let s = reducer(initialState(), { type: 'ADD_INJURY', injury: { area: 'Skulder' }, now: NOW, id: 'a' });
    s = reducer(s, { type: 'ADD_INJURY', injury: { exerciseId: 'bench' }, now: NOW, id: 'b' });
    expect(injuryFor(s, 'bench', NOW)?.id).toBe('b');
  });

  it('ignores invalid injuries, and END/DELETE work', () => {
    const s = initialState();
    expect(reducer(s, { type: 'ADD_INJURY', injury: {}, now: NOW })).toBe(s);
    expect(reducer(s, { type: 'ADD_INJURY', injury: { exerciseId: 'nope' }, now: NOW })).toBe(s);
    expect(reducer(s, { type: 'ADD_INJURY', injury: { area: 'Næse' as never }, now: NOW })).toBe(s);
    expect(reducer(s, { type: 'ADD_INJURY', injury: { exerciseId: 'bench', area: 'Knæ' }, now: NOW })).toBe(s);
    expect(reducer(s, { type: 'ADD_INJURY', injury: { area: 'Knæ', endAt: NOW }, now: NOW })).toBe(s);
    const w = withInjuries();
    expect(reducer(w, { type: 'END_INJURY', id: 'nope', now: NOW })).toBe(w);
    expect(reducer(w, { type: 'DELETE_INJURY', id: 'nope' })).toBe(w);
    expect(reducer(w, { type: 'DELETE_INJURY', id: 'i-bench' }).injuries!.map((i) => i.id)).toEqual(['i-knee']);
  });

  it('safeSwaps never suggests an affected exercise and prefers exercises from your history', () => {
    let s = withInjuries();
    // Ben: squat, leg-press, lunge, leg-ext, leg-curl er ramt af knæet → rdl, calf tilbage før resten af biblioteket
    expect(safeSwaps(s, 'squat', NOW).map((e) => e.id).slice(0, 2)).toEqual(['calf', 'rdl']);
    // Bryst: bench er ramt → incline-db, dips, cable-fly; den med mest historik først
    s = { ...s, history: [workout('w1', ['cable-fly'], NOW - 2 * DAY), workout('w2', ['cable-fly', 'dips'], NOW - DAY)] };
    expect(safeSwaps(s, 'bench', NOW).map((e) => e.id)).toEqual(['cable-fly', 'dips', 'incline-db']);
    // Skulder rammer også de andre brystøvelser
    s = reducer(s, { type: 'ADD_INJURY', injury: { area: 'Skulder' }, now: NOW });
    for (const e of safeSwaps(s, 'bench', NOW)) expect(injuryFor(s, e.id, NOW)).toBeNull();
    expect(injuryFor(s, 'db-bench', NOW)).not.toBeNull();
    for (const id of ['curl', 'row', 'ohp', 'leg-press']) {
      for (const e of safeSwaps(s, id, NOW)) expect(injuryFor(s, e.id, NOW)).toBeNull();
    }
    expect(safeSwaps(s, 'nope', NOW)).toEqual([]);
  });

  it('old state without injuries loads unchanged; broken rows are dropped', () => {
    const old = initialState();
    delete (old as Partial<AppState>).injuries;
    const loaded = loadState(JSON.stringify(old));
    expect(loaded.injuries).toEqual([]);
    expect(loaded.templates).toEqual(old.templates);
    expect(loaded.exercises).toEqual(old.exercises);
    expect(
      cleanInjuries([
        null,
        { id: 'a', area: 'Knæ', startAt: 1 },
        { id: 'b', area: 'Knæ' },
        { id: 'c', area: 'Næse', startAt: 1 },
        { id: 'd', exerciseId: 'bench', area: 'Knæ', startAt: 1 },
        { id: 'e', exerciseId: 'bench', startAt: 5, endAt: 2, note: 3 },
      ]),
    ).toEqual([
      { id: 'a', area: 'Knæ', startAt: 1 },
      { id: 'e', exerciseId: 'bench', startAt: 5 },
    ]);
    expect(cleanInjuries('x')).toEqual([]);
  });

  it('injuries survive backup/restore', () => {
    const s = withInjuries();
    const r = checkBackup(JSON.stringify(s));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state.injuries).toEqual(s.injuries);
    expect(loadState(JSON.stringify(s)).injuries).toEqual(s.injuries);
  });

  it('injuries merge from two devices, and deletions and ends carry over', () => {
    const base = initialState();
    const phone = trackedReducer(base, { type: 'ADD_INJURY', injury: { area: 'Knæ' }, now: NOW, id: 'p', at: NOW });
    const pc = trackedReducer(base, { type: 'ADD_INJURY', injury: { exerciseId: 'ohp' }, now: NOW, id: 'c', at: NOW });
    const m = mergeStates(phone, pc);
    expect(m.injuries!.map((i) => i.id)).toEqual(['p', 'c']);
    // Telefonen afslutter knæet, pc'en sletter ohp – begge dele når frem
    const phone2 = trackedReducer(m, { type: 'END_INJURY', id: 'p', now: NOW + DAY, at: NOW + DAY });
    const pc2 = trackedReducer(m, { type: 'DELETE_INJURY', id: 'c', at: NOW + DAY });
    const m2 = mergeStates(pc2, phone2);
    expect(m2.injuries).toHaveLength(1);
    expect(m2.injuries![0]).toMatchObject({ id: 'p', endAt: NOW + DAY });
  });

  it('merging two exercises moves the injury along', () => {
    const own = { ...initialState() };
    own.exercises = [...own.exercises, { id: 'own-bench', name: 'Bænk', muscle: 'Bryst', equipment: 'Stang', custom: true }];
    const s = reducer(own, { type: 'ADD_INJURY', injury: { exerciseId: 'own-bench' }, now: NOW, id: 'x' });
    const merged = reducer(s, { type: 'MERGE_EXERCISES', fromId: 'own-bench', intoId: 'bench', now: NOW + 1 });
    expect(merged.injuries![0].exerciseId).toBe('bench');
    expect(injuryFor(merged, 'bench', NOW + 1)?.id).toBe('x');
  });
});

describe('Injury mode texts (#813)', () => {
  it('names, end texts and the chosen last day', () => {
    const s0 = initialState();
    const end = injuryEndFromDate('2026-12-20')!;
    expect(new Date(end - 1).getDate()).toBe(20);
    expect(new Date(end).getDate()).toBe(21);
    expect(injuryEndFromDate('')).toBeUndefined();
    let s = reducer(s0, { type: 'ADD_INJURY', injury: { area: 'Knæ', endAt: end }, now: NOW, id: 'k' });
    s = reducer(s, { type: 'ADD_INJURY', injury: { exerciseId: 'bench' }, now: NOW, id: 'b' });
    const [knee, bench] = s.injuries!;
    expect(injuryName(s, knee)).toBe('Knæ');
    expect(injuryName(s, bench)).toBe('Bænkpres');
    expect(injuryEndText(knee)).toMatch(/^til 20\. dec/);
    expect(injuryEndText(bench)).toBe('ingen slutdato');
    expect(activeInjuriesSorted(s, NOW + 1).map((i) => i.id)).toEqual(['k', 'b']);
    expect(exerciseInjury(s, 'bench', NOW + 1)?.id).toBe('b');
    expect(exerciseInjury(s, 'squat', NOW + 1)).toBeNull();
    expect(activeInjuriesSorted(s, end).map((i) => i.id)).toEqual(['b']);
  });
});

describe('Injury mode in the workout (#814)', () => {
  it('flags an affected exercise with the first safe swap', () => {
    const s = withInjuries();
    const flag = injuryFlag(s, 'squat', NOW + 1)!;
    expect(flag.label).toBe('Knæ');
    expect(flag.swap?.id).toBe(safeSwaps(s, 'squat', NOW + 1)[0]?.id);
    expect(injuryFlag(s, 'bench', NOW + 1)?.label).toBe('Bænkpres');
    expect(injuryFlag(s, 'deadlift', NOW + 1)).toBeNull();
    // An exercise already in the workout is never the suggested swap
    expect(injuryFlag(s, 'squat', NOW + 1, [flag.swap!.id])?.swap?.id).not.toBe(flag.swap!.id);
  });

  it('skipping removes the exercise from this workout only and is not counted as missed planned sets', () => {
    let s = withInjuries();
    const tpl = s.templates.find((t) => t.exercises.some((e) => e.exerciseId === 'squat'))!;
    s = reducer(s, { type: 'START_WORKOUT', templateId: tpl.id, now: NOW });
    const active = s.active!;
    const squat = active.exercises.find((e) => e.exerciseId === 'squat')!;
    const squatSets = squat.sets.filter((x) => !x.warmup).length;
    const totalBefore = active.exercises.reduce((n, e) => n + e.sets.filter((x) => !x.warmup).length, 0);
    s = reducer(s, { type: 'SKIP_INJURED_EXERCISE', weId: squat.id });
    expect(s.active!.exercises.some((e) => e.exerciseId === 'squat')).toBe(false);
    expect(s.active!.injurySkipped).toEqual(['squat']);
    expect(s.templates.find((t) => t.id === tpl.id)).toEqual(tpl);
    // Tick off every remaining set and finish: all planned sets reached
    for (const e of s.active!.exercises) for (const set of e.sets) s = reducer(s, { type: 'UPDATE_SET', weId: e.id, setId: set.id, patch: { done: true, weight: set.weight || '20', reps: set.reps || '5' } });
    s = reducer(s, { type: 'FINISH_WORKOUT', now: NOW + 3_600_000 });
    const done = s.history[0];
    expect(done.injurySkipped).toEqual(['squat']);
    expect(done.plannedSets).toBe(totalBefore - squatSets);
    expect(progressSummaryText(done)).toMatch(/alle/);
  });
});
