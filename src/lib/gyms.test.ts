import { describe, expect, it } from 'vitest';
import { currentGym, gymTag, showGymPicker, initialState, loadState, nearestLoadableKg, percentTable, reducer, warmupSetsFor, type Action } from './logic';
import type { AppState } from './types';

/** Gemte data fra før #502: ingen træningssteder */
function oldState(patch: Partial<AppState> = {}): AppState {
  const s = { ...initialState(), ...patch } as Record<string, unknown>;
  delete s.gyms;
  delete s.activeGymId;
  return loadState(JSON.stringify(s));
}

const run = (s: AppState, ...actions: Action[]) => actions.reduce(reducer, s);

describe('træningssteder (#502)', () => {
  it('gamle data indlæses med præcis ét sted med den gamle stang og skiver', () => {
    const s = oldState({ barWeight: 15, plates: [20, 10, 5, 1.25] });
    expect(s.gyms).toHaveLength(1);
    expect(s.gyms![0]).toMatchObject({ name: 'Mit gym', barWeight: 15, plates: [20, 10, 5, 1.25], missingEquipment: [] });
    expect(s.activeGymId).toBe(s.gyms![0].id);
    expect(s.barWeight).toBe(15);
    expect(s.plates).toEqual([20, 10, 5, 1.25]);
    // Og en ny start har også ét sted
    expect(loadState(null).gyms).toHaveLength(1);
  });

  it('gemte steder og det valgte sted overlever en genindlæsning; ugyldige steder fjernes', () => {
    let s = run(oldState(), { type: 'ADD_GYM', id: 'home', name: '  Hjemme ', barWeight: 15, plates: [10, 5, 2.5], missingEquipment: ['Kabel', 'Maskine'] }, { type: 'SELECT_GYM', gymId: 'home' });
    const raw = JSON.parse(JSON.stringify(s));
    raw.gyms.push({ id: 'bad', name: 'Uden skiver', barWeight: 20, plates: [] }, { id: 'home', name: 'Dublet', barWeight: 20, plates: [20] });
    s = loadState(JSON.stringify(raw));
    expect(s.gyms!.map((g) => g.name)).toEqual(['Mit gym', 'Hjemme']);
    expect(currentGym(s)).toMatchObject({ id: 'home', barWeight: 15, plates: [10, 5, 2.5], missingEquipment: ['Kabel', 'Maskine'] });
    expect(s.barWeight).toBe(15);
  });

  it('et sted med 15 kg stang og kun 10/5/2,5 skiver ændrer opvarmning og procenttabel', () => {
    const now = Date.now();
    const base = oldState({
      history: [
        {
          id: 'w1',
          name: 'Ben',
          startedAt: now - 86_400_000,
          finishedAt: now - 86_400_000 + 3_600_000,
          exercises: [{ id: 'we1', exerciseId: 'squat', sets: [{ id: 's1', weight: '100', reps: '5', rpe: '', done: true }] }],
        },
      ],
    });
    const home = run(base, { type: 'ADD_GYM', id: 'home', name: 'Hjemme', barWeight: 15, plates: [10, 5, 2.5] }, { type: 'SELECT_GYM', gymId: 'home' });

    expect(warmupSetsFor(100, base)[0].weight).toBe(20);
    expect(warmupSetsFor(100, home)[0].weight).toBe(15);
    // 15 kg stang + par af 10/5/2,5 = 15 + n × 5
    expect(nearestLoadableKg(61, base)).toBe(60);
    expect(nearestLoadableKg(61, home)).toBe(60);
    expect(nearestLoadableKg(63, home)).toBe(65);
    expect(nearestLoadableKg(63, base)).toBe(62.5);
    const weights = percentTable(home, 'squat').map((r) => r.weight);
    expect(weights.length).toBeGreaterThan(0);
    for (const w of weights) expect((w - 15) % 5).toBe(0);
    expect(percentTable(base, 'squat').map((r) => r.weight)).not.toEqual(weights);
  });

  it('det sidste sted kan ikke fjernes; fjernes det valgte, vælges et andet', () => {
    let s = oldState();
    const only = s.gyms![0].id;
    expect(run(s, { type: 'REMOVE_GYM', gymId: only })).toBe(s);

    s = run(s, { type: 'ADD_GYM', id: 'home', name: 'Hjemme', barWeight: 15, plates: [10, 5] }, { type: 'SELECT_GYM', gymId: 'home' });
    expect(s.barWeight).toBe(15);
    s = run(s, { type: 'REMOVE_GYM', gymId: 'home' });
    expect(s.gyms!.map((g) => g.id)).toEqual([only]);
    expect(s.activeGymId).toBe(only);
    expect(s.barWeight).toBe(20);
    expect(s.plates).toEqual(s.gyms![0].plates);
  });

  it('ret et sted: navn, stang og skiver – og "Stangvægt" i Profil gemmes på det valgte sted', () => {
    let s = run(oldState(), { type: 'ADD_GYM', id: 'home', name: 'Hjemme' });
    expect(currentGym(s).name).toBe('Mit gym'); // et nyt sted vælges ikke automatisk
    s = run(s, { type: 'UPDATE_GYM', gymId: 'home', patch: { name: 'Garage', barWeight: 10, plates: [5, 99] } });
    expect(s.gyms![1]).toMatchObject({ name: 'Garage', barWeight: 10, plates: [5] });
    expect(s.barWeight).toBe(20); // ikke det valgte sted
    s = run(s, { type: 'UPDATE_GYM', gymId: 'home', patch: { name: '  ', barWeight: 0, plates: [] } });
    expect(s.gyms![1]).toMatchObject({ name: 'Garage', barWeight: 10, plates: [5] });

    s = run(s, { type: 'SELECT_GYM', gymId: 'home' }, { type: 'SET_BAR_WEIGHT', weight: 15 }, { type: 'TOGGLE_PLATE', plate: 2.5 });
    expect(currentGym(s)).toMatchObject({ barWeight: 15, plates: [5, 2.5] });
    s = run(s, { type: 'SELECT_GYM', gymId: s.gyms![0].id });
    expect(s.barWeight).toBe(20);
    expect(s.gyms![1].barWeight).toBe(15);
  });

  it('en startet træning får det valgte steds id', () => {
    let s = run(oldState(), { type: 'ADD_GYM', id: 'home', name: 'Hjemme' }, { type: 'SELECT_GYM', gymId: 'home' });
    s = run(s, { type: 'START_WORKOUT', now: Date.now() });
    expect(s.active?.gymId).toBe('home');
    s = run(s, { type: 'SELECT_GYM', gymId: s.gyms![0].id });
    expect(s.active?.gymId).toBe(s.gyms![0].id); // skift midt i træningen følger med (#504)
  });
});

describe('vælg sted til træningen (#504)', () => {
  it('skift sted midt i en træning flytter træningen til det nye sted', () => {
    let s = run(oldState(), { type: 'ADD_GYM', id: 'home', name: 'Hjemme', barWeight: 15, plates: [10, 5, 2.5] });
    expect(showGymPicker(s)).toBe(true);
    s = run(s, { type: 'START_WORKOUT', now: Date.now() });
    expect(s.active?.gymId).toBe(s.gyms![0].id);
    s = run(s, { type: 'SELECT_GYM', gymId: 'home' });
    expect(s.active?.gymId).toBe('home');
    expect(s.barWeight).toBe(15);
    expect(gymTag(s, 'home')).toBe('Hjemme');
  });

  it('med ét sted vises hverken vælger eller mærke', () => {
    const s = oldState();
    expect(showGymPicker(s)).toBe(false);
    expect(gymTag(s, s.gyms![0].id)).toBeNull();
    expect(gymTag(s, undefined)).toBeNull();
  });
});
