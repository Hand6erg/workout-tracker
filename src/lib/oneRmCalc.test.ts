import { describe, expect, it } from 'vitest';
import { CALC_REPS, estimate1RM, fromDisplay, initialState, loadState, oneRmCalculator, reducer } from './logic';

describe('1RM calculator (#547)', () => {
  const state = initialState();

  it('gives the same e1RM as a logged set, and the 5-rep row is about the weight itself', () => {
    const res = oneRmCalculator(state, 100, 5)!;
    expect(res.oneRm).toBe(estimate1RM(100, 5));
    expect(res.rows.map((r) => r.reps)).toEqual(CALC_REPS);
    const five = res.rows.find((r) => r.reps === 5)!;
    expect(five.exact).toBeCloseTo(100, 1);
    expect(five.weight).toBe(100);
    expect(res.rows[0]).toMatchObject({ reps: 1, exact: res.oneRm });
    // Heavier for fewer reps
    const w = res.rows.map((r) => r.exact);
    expect(w).toEqual([...w].sort((a, b) => b - a));
  });

  it('rounds rows to weights that can be loaded with kg plates', () => {
    const res = oneRmCalculator({ ...state, gyms: [], plates: [20, 10, 5] }, 87, 7)!;
    // Bar 20 kg + pairs of 5 kg → every row is 20 + a multiple of 10
    for (const r of res.rows) expect((r.weight - 20) % 10).toBe(0);
    for (const r of res.rows) expect(Math.abs(r.weight - r.exact)).toBeLessThanOrEqual(5);
  });

  it('rounds rows to weights that can be loaded with lb plates', () => {
    const res = oneRmCalculator(state, fromDisplay(225, 'lb'), 5, 'lb')!;
    for (const r of res.rows) {
      const lb = Math.round(r.weight / 0.45359237 * 100) / 100;
      // Default lb bar 45 and smallest plate 2.5 lb → multiples of 5 lb
      expect(lb % 5).toBeCloseTo(0, 1);
    }
    expect(Math.round(res.rows.find((r) => r.reps === 5)!.weight / 0.45359237)).toBe(225);
  });

  it('returns null for invalid input', () => {
    for (const [w, r] of [
      [0, 5],
      [-20, 5],
      [NaN, 5],
      [100, 0],
      [100, -3],
      [100, 2.5],
      [100, 21],
      [5000, 5],
    ]) {
      expect(oneRmCalculator(state, w, r)).toBeNull();
    }
    expect(oneRmCalculator(state, 100, 20)).not.toBeNull();
  });

  it('remembers the last input and loads old data without it', () => {
    let s = reducer(state, { type: 'SET_CALC_INPUT', input: { weight: 90, reps: 6 } });
    expect(s.calcInput).toEqual({ weight: 90, reps: 6 });
    expect(reducer(s, { type: 'SET_CALC_INPUT', input: { weight: 90, reps: 6 } })).toBe(s);
    expect(loadState(JSON.stringify(s))!.calcInput).toEqual({ weight: 90, reps: 6 });
    // Invalid input is not stored
    s = reducer(s, { type: 'SET_CALC_INPUT', input: { weight: 90, reps: 99 } });
    expect(s.calcInput).toBeNull();

    const { calcInput: _c, ...old } = state;
    const loaded = loadState(JSON.stringify(old))!;
    expect(loaded.calcInput).toBeNull();
    expect(loaded.history).toEqual(state.history);
    expect(loadState(JSON.stringify({ ...old, calcInput: { weight: 'x', reps: 5 } }))!.calcInput).toBeNull();
  });
});
