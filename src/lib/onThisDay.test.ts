import { describe, expect, it } from 'vitest';
import { initialState, loadState, onThisDay, onThisDayText, reducer } from './logic';
import type { AppState } from './types';

const DAY = 86_400_000;
/** 12. dec. 2026 kl. 12 (lokal tid) */
const NOW = new Date(2026, 11, 12, 12).getTime();
const at = (y: number, m: number, d: number) => new Date(y, m, d, 17).getTime();

/** Logger en færdig træning: sæt pr. øvelse som [vægt, reps], valgfrit kun opvarmning eller ikke afsluttet */
function logged(
  base: AppState,
  name: string,
  when: number,
  sets: Record<string, [string, string][]>,
  opts: { warmup?: boolean; unfinished?: boolean } = {},
): AppState {
  let s = reducer(base, { type: 'START_WORKOUT', now: when });
  s = { ...s, active: { ...s.active!, name } };
  s = reducer(s, { type: 'ADD_EXERCISES', exerciseIds: Object.keys(sets) });
  for (const we of s.active!.exercises) {
    for (const [i, [weight, reps]] of sets[we.exerciseId].entries()) {
      if (i > 0) s = reducer(s, { type: 'ADD_SET', weId: we.id });
      const set = s.active!.exercises.find((x) => x.id === we.id)!.sets[i];
      s = reducer(s, { type: 'UPDATE_SET', weId: we.id, setId: set.id, patch: { weight, reps } });
      if (opts.warmup) s = reducer(s, { type: 'SET_SET_WARMUP', weId: we.id, setId: set.id, warmup: true });
      s = reducer(s, { type: 'TOGGLE_SET', weId: we.id, setId: set.id, now: when });
    }
  }
  if (opts.unfinished) return s;
  return reducer(s, { type: 'FINISH_WORKOUT', now: when + 3_600_000 });
}

describe('onThisDay (#672)', () => {
  it('a year ago wins over a month (+1 day) ago, with the main lift and the difference', () => {
    let s = initialState();
    s = logged(s, 'Ben', at(2025, 11, 12), { bench: [['60', '8']], squat: [['80', '5'], ['70', '8']] });
    s = logged(s, 'Overkrop', at(2026, 10, 11), { bench: [['70', '5']] });
    s = logged(s, 'Ben igen', NOW - 3 * DAY, { squat: [['110', '5']] });
    const m = onThisDay(s, NOW)!;
    expect(m.ago).toBe('year');
    expect(m.name).toBe('Ben');
    expect(m.exerciseId).toBe('squat');
    expect(m.old).toEqual({ weight: 80, reps: 5 });
    expect(m.recent).toEqual({ weight: 110, reps: 5 });
    expect(m.diff).toBe(30);
    expect(onThisDayText(m, 'Squat')).toBe('For et år siden: Squat 80×5 – i dag 110×5 (+30 kg)');
    expect(onThisDayText(m, 'Squat', 'lb')).toBe('For et år siden: Squat 176,4×5 – i dag 242,5×5 (+66,1 lb)');

    // Uden året vises måneden (+1 dag); bænkpres er ikke lavet de seneste 4 uger
    const month = onThisDay({ ...s, history: s.history.filter((w) => w.name !== 'Ben') }, NOW)!;
    expect(month.ago).toBe('month');
    expect(month.exerciseId).toBe('bench');
    expect(month.recent).toBeNull();
    expect(month.diff).toBeNull();
    expect(onThisDayText(month, 'Bænkpres')).toBe('For en måned siden: Bænkpres 70×5');
  });

  it('no match outside ±1 day; unfinished and warm-up-only workouts are ignored', () => {
    let s = initialState();
    s = logged(s, 'For tidligt', at(2025, 11, 10), { squat: [['80', '5']] });
    s = logged(s, 'For sent', at(2026, 10, 14), { squat: [['80', '5']] });
    expect(onThisDay(s, NOW)).toBeNull();
    s = logged(s, 'Opvarmning', at(2025, 11, 12), { squat: [['40', '5']] }, { warmup: true });
    expect(onThisDay(s, NOW)).toBeNull();
    const active = logged(s, 'Ikke afsluttet', at(2025, 11, 13), { squat: [['80', '5']] }, { unfinished: true });
    expect(onThisDay(active, NOW)).toBeNull();
    s = logged(s, 'Dagen før', at(2025, 11, 13), { squat: [['80', '5']] });
    expect(onThisDay(s, NOW)?.name).toBe('Dagen før');
  });

  it('bodyweight exercises compare reps; the closest date wins', () => {
    let s = initialState();
    s = logged(s, 'Nær', at(2026, 10, 12), { pullup: [['', '8']] });
    s = logged(s, 'Fjern', at(2026, 10, 13), { pullup: [['', '10']] });
    s = logged(s, 'Nu', NOW - DAY, { pullup: [['', '12']] });
    const m = onThisDay(s, NOW)!;
    expect(m.name).toBe('Nær');
    expect(m.bodyweight).toBe(true);
    expect(onThisDayText(m, 'Pull-up')).toBe('For en måned siden: Pull-up 8 reps – i dag 12 reps (+4 reps)');
  });

  it('after HIDE_ON_THIS_DAY the same match is gone, but a later match shows up', () => {
    let s = initialState();
    s = logged(s, 'Ben', at(2025, 11, 12), { squat: [['80', '5']] });
    const m = onThisDay(s, NOW)!;
    const hidden = reducer(s, { type: 'HIDE_ON_THIS_DAY', workoutId: m.workoutId });
    expect(hidden.onThisDayHidden).toBe(m.workoutId);
    expect(onThisDay(hidden, NOW)).toBeNull();
    expect(onThisDay(hidden, NOW + DAY)).toBeNull();
    const later = logged(hidden, 'Senere', at(2025, 11, 20), { squat: [['85', '5']] });
    expect(onThisDay(later, new Date(2026, 11, 20, 12).getTime())?.name).toBe('Senere');
  });

  it('handles the 31st when the month before is shorter', () => {
    let s = initialState();
    s = logged(s, 'Feb', at(2026, 1, 28), { squat: [['80', '5']] });
    expect(onThisDay(s, new Date(2026, 2, 31, 12).getTime())?.name).toBe('Feb');
  });

  it('old data without onThisDayHidden loads unchanged', () => {
    const { onThisDayHidden: _h, ...old } = logged(initialState(), 'Ben', at(2025, 11, 12), { squat: [['80', '5']] });
    const loaded = loadState(JSON.stringify(old));
    expect(loaded.onThisDayHidden).toBeNull();
    expect(loaded.history).toEqual(old.history);
    expect(loadState(JSON.stringify({ ...old, onThisDayHidden: 'w1' })).onThisDayHidden).toBe('w1');
  });
});
