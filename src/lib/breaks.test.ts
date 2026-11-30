import { describe, expect, it } from 'vitest';
import { initialState, isBreakWeek, loadState, mergeStates, milestones, reducer, trackedReducer, weekStreak } from './logic';
import type { AppState, Workout } from './types';

const DAY = 86_400_000;
/** Mandag 2 nov 2026 kl. 12, lokal tid */
const monday = (weeksBack: number) => new Date(2026, 10, 2 - 7 * weeksBack, 12).getTime();
const midnight = (t: number) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
const workout = (t: number, id: string): Workout => ({ id, name: 'T', startedAt: t, finishedAt: t + 3_600_000, exercises: [] });

/** Træning (1 pr. uge) i de angivne uger tilbage fra mandag 2 nov */
function withWeeks(weeksBack: number[]): AppState {
  return { ...initialState(), history: weeksBack.map((w) => workout(monday(w) + DAY, `w${w}`)) };
}

function addBreak(s: AppState, id: string, fromWeeksBack: number, days: number): AppState {
  const from = monday(fromWeeksBack);
  return reducer(s, { type: 'ADD_BREAK', id, from, to: from + (days - 1) * DAY, kind: 'ferie' });
}

describe('break weeks (#430)', () => {
  const now = monday(0) + 2 * DAY;

  it('3 good weeks, 1 break week, 2 good weeks → streak 5 with 1 break week', () => {
    // Uge 0–1 trænet, uge 2 pause, uge 3–5 trænet
    const base = withWeeks([0, 1, 3, 4, 5]);
    expect(weekStreak(base, 1, now)).toEqual({ weeks: 2, thisWeek: 1, breakWeeks: 0 });
    const s = addBreak(base, 'b1', 2, 7);
    expect(isBreakWeek(s, midnight(monday(2)))).toBe(true);
    expect(weekStreak(s, 1, now)).toEqual({ weeks: 5, thisWeek: 1, breakWeeks: 1 });
  });

  it('a break of only 2 days in a week is not a break week; 4 days is', () => {
    expect(isBreakWeek(addBreak(initialState(), 'b', 2, 2), midnight(monday(2)))).toBe(false);
    expect(isBreakWeek(addBreak(initialState(), 'b', 2, 4), midnight(monday(2)))).toBe(true);
  });

  it('5 break weeks in a row end the streak, 4 do not', () => {
    const four = addBreak(withWeeks([0, 5, 6]), 'b', 4, 28);
    expect(weekStreak(four, 1, now)).toEqual({ weeks: 3, thisWeek: 1, breakWeeks: 4 });
    const five = addBreak(withWeeks([0, 6, 7]), 'b', 5, 35);
    expect(weekStreak(five, 1, now).weeks).toBe(1);
  });

  it('the "uger i træk" milestones skip break weeks too', () => {
    const s = { ...addBreak(withWeeks([1, 2, 4, 5]), 'b', 3, 7), weeklyGoal: 1 };
    expect(milestones(s).find((m) => m.id === 'streak-4')!.unlockedAt).not.toBeNull();
    expect(milestones({ ...withWeeks([1, 2, 4, 5]), weeklyGoal: 1 }).find((m) => m.id === 'streak-4')!.unlockedAt).toBeNull();
  });

  it('ADD_BREAK cleans input and DELETE_BREAK removes it', () => {
    let s = reducer(initialState(), { type: 'ADD_BREAK', id: 'b', from: monday(0) + 5 * DAY, to: monday(0), kind: 'syg' });
    expect(s.breaks).toEqual([{ id: 'b', from: midnight(monday(0)), to: midnight(monday(0) + 5 * DAY), kind: 'syg' }]);
    expect(reducer(s, { type: 'ADD_BREAK', id: 'x', from: 1, to: 2, kind: 'nope' as never })).toBe(s);
    s = reducer(s, { type: 'DELETE_BREAK', breakId: 'b' });
    expect(s.breaks).toEqual([]);
  });

  it('breaks merge between devices and deleted breaks stay deleted', () => {
    const base = trackedReducer(initialState(), { type: 'ADD_BREAK', id: 'b1', from: monday(3), to: monday(3) + 6 * DAY, kind: 'ferie', at: 1 });
    const phone = trackedReducer(base, { type: 'ADD_BREAK', id: 'b2', from: monday(1), to: monday(1) + 6 * DAY, kind: 'syg', at: 2 });
    const laptop = trackedReducer(base, { type: 'DELETE_BREAK', breakId: 'b1', at: 3 });
    expect(mergeStates(phone, laptop).breaks.map((b) => b.id)).toEqual(['b2']);
    expect(mergeStates(laptop, phone).breaks.map((b) => b.id)).toEqual(['b2']);
  });

  it('old saved data without breaks loads unchanged with an empty list', () => {
    const old = { ...withWeeks([0, 1]) } as Record<string, unknown>;
    delete old.breaks;
    const loaded = loadState(JSON.stringify(old));
    expect(loaded.breaks).toEqual([]);
    expect(loaded.history).toEqual((old as unknown as AppState).history);
    const bad = loadState(JSON.stringify({ ...old, breaks: [{ id: 'x' }, 'junk'] }));
    expect(bad.breaks).toEqual([]);
  });
});
