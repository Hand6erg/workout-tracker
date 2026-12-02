import { describe, expect, it } from 'vitest';
import { initialState, loadState, reducer, suspectSet, suspectSetsInHistory, weightSuggestion } from './logic';
import type { AppState, SetEntry } from './types';

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 0, 5, 10);

/** Logger en færdig træning med én øvelse og sættene [vægt, reps] */
function logged(base: AppState, exerciseId: string, sets: [string, string][], at: number, warmup = false): AppState {
  let s = reducer(base, { type: 'START_WORKOUT', now: at });
  s = reducer(s, { type: 'ADD_EXERCISES', exerciseIds: [exerciseId] });
  const weId = s.active!.exercises[0].id;
  sets.forEach(([weight, reps], i) => {
    if (i > 0) s = reducer(s, { type: 'ADD_SET', weId });
    const set = s.active!.exercises[0].sets[i];
    s = reducer(s, { type: 'UPDATE_SET', weId, setId: set.id, patch: { weight, reps } });
    if (warmup) s = reducer(s, { type: 'SET_SET_WARMUP', weId, setId: set.id, warmup: true });
    s = reducer(s, { type: 'TOGGLE_SET', weId, setId: set.id, now: at });
  });
  return reducer(s, { type: 'FINISH_WORKOUT', now: at + 3_600_000 });
}

const set = (weight: string, reps: string, extra: Partial<SetEntry> = {}): SetEntry => ({ id: 'x', weight, reps, rpe: '', done: true, ...extra });

function benchHistory(): AppState {
  let s = logged(initialState(), 'bench', [['75', '8'], ['80', '10']], T0);
  s = logged(s, 'bench', [['85', '15'], ['82,5', '12']], T0 + 3 * DAY);
  return s;
}

describe('tastefejl-tjek (#443)', () => {
  it('800 kg efter bænkpres på 75–85 kg markeres med forslaget 80; 90 kg gør ikke', () => {
    const s = benchHistory();
    const now = T0 + 7 * DAY;
    expect(suspectSet(s, 'bench', set('800', '5'), now)).toEqual({ field: 'weight', value: 800, suggestion: 80 });
    expect(suspectSet(s, 'bench', set('90', '5'), now)).toBeNull();
    expect(suspectSet(s, 'bench', set('250', '5'), now)).toBeNull(); // under 3× den bedste
  });

  it('150 reps efter sæt på 8–15 reps markeres med forslaget 15', () => {
    const s = benchHistory();
    expect(suspectSet(s, 'bench', set('80', '150'), T0 + 7 * DAY)).toEqual({ field: 'reps', value: 150, suggestion: 15 });
    expect(suspectSet(s, 'bench', set('80', '30'), T0 + 7 * DAY)).toBeNull(); // under 40 reps
  });

  it('et første sæt nogensinde – eller med under 3 tidligere sæt – markeres aldrig', () => {
    expect(suspectSet(initialState(), 'bench', set('800', '150'), T0)).toBeNull();
    const two = logged(initialState(), 'bench', [['80', '10'], ['80', '10']], T0);
    expect(suspectSet(two, 'bench', set('800', '10'), T0 + DAY)).toBeNull();
    // Kun træninger før `before` tæller
    expect(suspectSet(benchHistory(), 'bench', set('800', '5'), T0 + DAY)).toBeNull();
  });

  it('opvarmning, tidssæt og bekræftede sæt markeres aldrig, og opvarmning tæller ikke som tidligere sæt', () => {
    const s = benchHistory();
    const now = T0 + 7 * DAY;
    expect(suspectSet(s, 'bench', set('800', '5', { warmup: true }), now)).toBeNull();
    expect(suspectSet(s, 'bench', set('800', '5', { confirmed: true }), now)).toBeNull();
    const plank = logged(initialState(), 'plank', [['', ''], ['', ''], ['', '']], T0);
    expect(suspectSet(plank, 'plank', set('', '', { seconds: '6000' }), T0 + DAY)).toBeNull();
    const warm = logged(initialState(), 'bench', [['20', '10'], ['40', '5'], ['60', '3']], T0, true);
    expect(suspectSet(warm, 'bench', set('800', '5'), T0 + DAY)).toBeNull();
  });

  it('forslaget fjerner et gentaget ciffer, når det passer bedre (1000 → 100)', () => {
    expect(weightSuggestion(1000, 100)).toBe(100);
    expect(weightSuggestion(800, 80)).toBe(80);
    expect(weightSuggestion(2255, 225)).toBe(225);
    expect(weightSuggestion(825, 85)).toBe(82.5);
  });

  it('CONFIRM_SET stopper markeringen på den aktive træning', () => {
    let s = benchHistory();
    s = reducer(s, { type: 'START_WORKOUT', now: T0 + 7 * DAY });
    s = reducer(s, { type: 'ADD_EXERCISES', exerciseIds: ['bench'] });
    const we = s.active!.exercises[0];
    const setId = we.sets[0].id;
    s = reducer(s, { type: 'UPDATE_SET', weId: we.id, setId, patch: { weight: '800', reps: '5' } });
    s = reducer(s, { type: 'TOGGLE_SET', weId: we.id, setId, now: T0 + 7 * DAY });
    const current = () => s.active!.exercises[0].sets[0];
    expect(suspectSet(s, 'bench', current(), s.active!.startedAt)?.suggestion).toBe(80);
    s = reducer(s, { type: 'CONFIRM_SET', weId: we.id, setId });
    expect(current().confirmed).toBe(true);
    expect(suspectSet(s, 'bench', current(), s.active!.startedAt)).toBeNull();
    // En ændret vægt skal bekræftes igen
    s = reducer(s, { type: 'UPDATE_SET', weId: we.id, setId, patch: { weight: '900' } });
    expect(current().confirmed).toBeUndefined();
  });

  it('suspectSetsInHistory finder gamle tastefejl nyeste først, og CONFIRM_SET fjerner dem', () => {
    let s = benchHistory();
    s = logged(s, 'bench', [['800', '5'], ['80', '5']], T0 + 7 * DAY);
    s = logged(s, 'bench', [['80', '150']], T0 + 10 * DAY);
    const found = suspectSetsInHistory(s);
    expect(found.map((f) => [f.flag.field, f.flag.value, f.flag.suggestion])).toEqual([
      ['reps', 150, 15],
      ['weight', 800, 80],
    ]);
    // 800 kg-sættet hæver ikke grænsen for det næste – men en senere træning sammenlignes med alt før den
    const old = found[1];
    expect(old.exerciseId).toBe('bench');
    s = reducer(s, { type: 'CONFIRM_SET', workoutId: old.workoutId, weId: old.weId, setId: old.set.id });
    expect(suspectSetsInHistory(s).map((f) => f.flag.value)).toEqual([150]);
    expect(s.history.find((w) => w.id === old.workoutId)!.exercises[0].sets[0].confirmed).toBe(true);
  });

  it('gamle data uden "confirmed" indlæses uændret', () => {
    const s = benchHistory();
    const raw = JSON.stringify(s);
    expect(raw).not.toContain('confirmed');
    const loaded = loadState(raw);
    expect(loaded.history).toEqual(s.history);
    expect(suspectSetsInHistory(loaded)).toEqual([]);
  });
});

describe('rettelse af tastefejl (#444)', () => {
  it('forslaget bliver til en vægt med komma eller nye reps', async () => {
    const { suspectFixPatch, suspectSuggestionText } = await import('./logic');
    expect(suspectFixPatch({ field: 'weight', value: 825, suggestion: 82.5 })).toEqual({ weight: '82,5' });
    expect(suspectFixPatch({ field: 'reps', value: 150, suggestion: 15 })).toEqual({ reps: '15' });
    expect(suspectSuggestionText({ field: 'weight', value: 800, suggestion: 80 })).toBe('80 kg');
    expect(suspectSuggestionText({ field: 'reps', value: 150, suggestion: 15 })).toBe('15 reps');
  });

  it('rettelsen fjerner markeringen, og "Det er rigtigt" gør også', () => {
    let s = benchHistory();
    const now = T0 + 7 * DAY;
    s = reducer(s, { type: 'START_WORKOUT', now });
    s = reducer(s, { type: 'ADD_EXERCISES', exerciseIds: ['bench'] });
    const we = s.active!.exercises[0];
    const id = we.sets[0].id;
    s = reducer(s, { type: 'UPDATE_SET', weId: we.id, setId: id, patch: { weight: '800', reps: '5' } });
    s = reducer(s, { type: 'TOGGLE_SET', weId: we.id, setId: id, now });
    const flag = suspectSet(s, 'bench', s.active!.exercises[0].sets[0], now)!;
    expect(flag.suggestion).toBe(80);
    const fixed = reducer(s, { type: 'UPDATE_SET', weId: we.id, setId: id, patch: { weight: '80' } });
    expect(suspectSet(fixed, 'bench', fixed.active!.exercises[0].sets[0], now)).toBeNull();
    const ok = reducer(s, { type: 'CONFIRM_SET', weId: we.id, setId: id });
    expect(suspectSet(ok, 'bench', ok.active!.exercises[0].sets[0], now)).toBeNull();
  });
});

describe('"Tjek for tastefejl" (#445)', () => {
  it('FIX_SUSPECT_SET retter et gammelt 800 kg-sæt til 80 kg, og listen bliver tom', () => {
    let s = logged(benchHistory(), 'bench', [['800', '5']], T0 + 7 * DAY);
    const [hit] = suspectSetsInHistory(s);
    expect(hit.flag.suggestion).toBe(80);
    s = reducer(s, { type: 'FIX_SUSPECT_SET', workoutId: hit.workoutId, weId: hit.weId, setId: hit.set.id });
    const w = s.history.find((x) => x.id === hit.workoutId)!;
    expect(w.exercises[0].sets[0].weight).toBe('80');
    expect(suspectSetsInHistory(s)).toEqual([]);
    // Et sæt, der ikke (længere) er mistænkeligt, røres ikke
    expect(reducer(s, { type: 'FIX_SUSPECT_SET', workoutId: hit.workoutId, weId: hit.weId, setId: hit.set.id })).toBe(s);
  });

  it('"Det er rigtigt" på et gammelt sæt fjerner det fra listen', () => {
    let s = logged(benchHistory(), 'bench', [['800', '5']], T0 + 7 * DAY);
    const [hit] = suspectSetsInHistory(s);
    s = reducer(s, { type: 'CONFIRM_SET', workoutId: hit.workoutId, weId: hit.weId, setId: hit.set.id });
    expect(suspectSetsInHistory(s)).toEqual([]);
  });
});
