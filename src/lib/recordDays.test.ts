import { describe, expect, it } from 'vitest';
import { initialState, recordDayCount, recordDays } from './logic';
import type { AppState, SetEntry, Workout } from './types';

const set = (weight: string, reps: string, extra: Partial<SetEntry> = {}): SetEntry => ({ id: Math.random().toString(36), weight, reps, rpe: '', done: true, ...extra });
let n = 0;
const workout = (month: number, day: number, sets: SetEntry[], hour = 12, exerciseId = 'bench'): Workout => {
  const startedAt = new Date(2026, month, day, hour).getTime();
  return { id: `w${++n}`, name: 'T', startedAt, finishedAt: startedAt + 3_600_000, exercises: [{ id: `e${n}`, exerciseId, sets }] };
};
const withHistory = (history: Workout[]): AppState => ({ ...initialState(), history: [...history].sort((a, b) => b.startedAt - a.startedAt) });
const NOV = 10;

describe('rekorddage (#666)', () => {
  it('kun dagen hvor bænkrekorden slås er en rekorddag, med det rigtige antal', () => {
    const s = withHistory([
      workout(9, 20, [set('80', '5')]), // første gang – grundlinje i oktober
      workout(NOV, 3, [set('75', '5')]), // lettere: ingen rekord
      workout(NOV, 10, [set('85', '5')]), // tungeste + 1RM + (ingen reps ved ny vægt)
    ]);
    const days = recordDays(s, 2026, NOV);
    expect(days).toEqual({ 10: 2 });
    expect(recordDayCount(days)).toBe(1);
  });

  it('kun opvarmning eller lettere sæt giver ingen rekorddag; andre måneder ignoreres', () => {
    const s = withHistory([
      workout(9, 20, [set('80', '5')]),
      workout(NOV, 5, [set('100', '5', { warmup: true }), set('70', '5')]),
      workout(NOV, 12, [set('120', '5', { warmup: true })]),
      workout(11, 2, [set('90', '5')]), // december
    ]);
    expect(recordDays(s, 2026, NOV)).toEqual({});
    expect(recordDayCount(recordDays(s, 2026, NOV))).toBe(0);
    expect(Object.keys(recordDays(s, 2026, 11))).toEqual(['2']);
  });

  it('drop-sæt tæller ikke som rekord', () => {
    const s = withHistory([workout(9, 20, [set('80', '5')]), workout(NOV, 7, [set('70', '5'), set('90', '6', { tag: 'drop' })])]);
    expect(recordDays(s, 2026, NOV)).toEqual({});
  });

  it('to rekordtræninger samme dag lægges sammen; gamle data uden doneAt virker', () => {
    const s = withHistory([
      workout(9, 20, [set('80', '5')]),
      workout(9, 21, [set('40', '10')], 12, 'squat'),
      workout(NOV, 14, [set('85', '5')], 8),
      workout(NOV, 14, [set('50', '10')], 18, 'squat'),
    ]);
    for (const w of s.history) for (const e of w.exercises) for (const x of e.sets) expect(x.doneAt).toBeUndefined();
    const days = recordDays(s, 2026, NOV);
    expect(days[14]).toBe(4);
    expect(recordDayCount(days)).toBe(1);
  });
});
