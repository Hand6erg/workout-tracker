import { describe, expect, it } from 'vitest';
import { bodyWeightTrend, fastChangeText, fastChangeWarning, initialState, loadState, mergeStates, reducer, roughMonthText, targetWeightEta, targetWeightText } from './logic';
import type { BodyMeasurement } from './types';

const DAY = 86_400_000;
const WEEK = 7 * DAY;
const T0 = new Date(2026, 9, 1, 7, 30).getTime();

/** Daglige vejninger fra start kg med en fast ændring pr. uge og lidt "støj" */
function log(days: number, start: number, perWeek: number, noise = [0.6, -0.4, 0.2, -0.7, 0.5, -0.1, -0.1]): BodyMeasurement[] {
  return Array.from({ length: days }, (_, i) => ({
    id: `m${i}`,
    date: T0 + i * DAY,
    weight: Math.round((start + (perWeek * i) / 7 + noise[i % noise.length]) * 10) / 10,
  }));
}

describe('bodyWeightTrend (#458)', () => {
  it('noisy daily weigh-ins around −0.5 kg/week give a smooth line and a rate of about −0.5', () => {
    const bodyLog = log(35, 90, -0.5);
    const now = T0 + 34 * DAY + 3600_000;
    const t = bodyWeightTrend(bodyLog, now);
    expect(t.points).toHaveLength(35);
    expect(t.ratePerWeek!).toBeCloseTo(-0.5, 1);
    // Gennemsnittet svinger meget mindre end selve vejningerne
    const jumps = (xs: number[]) => Math.max(...xs.slice(1).map((x, i) => Math.abs(x - xs[i])));
    expect(jumps(t.points.slice(7).map((p) => p.avg))).toBeLessThan(0.3);
    expect(jumps(t.points.map((p) => p.weight))).toBeGreaterThan(0.8);
    // Første punkt = vejningen selv; 7. punkt = gennemsnit af de første 7 dage
    expect(t.points[0].avg).toBe(t.points[0].weight);
    const first7 = bodyLog.slice(0, 7).reduce((s, m) => s + m.weight!, 0) / 7;
    expect(t.points[6].avg).toBeCloseTo(first7, 2);
    expect(t.current).toBe(t.points[34].avg);
  });

  it('uses the last weigh-in of a day, and ignores future, empty and fat-only entries', () => {
    const bodyLog: BodyMeasurement[] = [
      { id: 'a', date: T0, weight: 80 },
      { id: 'b', date: T0 + 3600_000, weight: 81 },
      { id: 'c', date: T0 + DAY, bodyFat: 20 },
      { id: 'd', date: T0 + 9 * DAY, weight: 70 },
    ];
    const t = bodyWeightTrend(bodyLog, T0 + 2 * DAY);
    expect(t.points).toEqual([{ date: T0 + 3600_000, weight: 81, avg: 80.5 }]);
  });

  it('needs 4 weigh-ins spread over 10 days for a weekly rate', () => {
    const three = log(3, 80, -1).map((m, i) => ({ ...m, date: T0 + i * 7 * DAY }));
    expect(bodyWeightTrend(three, T0 + 15 * DAY).ratePerWeek).toBeNull();
    const shortSpan = log(9, 80, -1);
    expect(bodyWeightTrend(shortSpan, T0 + 9 * DAY).ratePerWeek).toBeNull();
    const ok = log(11, 80, -1, [0]);
    expect(bodyWeightTrend(ok, T0 + 11 * DAY).ratePerWeek).toBeCloseTo(-1, 1);
    expect(bodyWeightTrend([], T0)).toEqual({ points: [], ratePerWeek: null, current: null });
  });
});

describe('target weight (#458)', () => {
  it('SET_TARGET_WEIGHT keeps 20–400 kg rounded to 0.1 and clears anything else', () => {
    let s = reducer(initialState(), { type: 'SET_TARGET_WEIGHT', kg: 79.96 });
    expect(s.targetWeight).toBe(80);
    expect(reducer(s, { type: 'SET_TARGET_WEIGHT', kg: 80 })).toBe(s);
    for (const kg of [19, 401, NaN, null]) expect(reducer(s, { type: 'SET_TARGET_WEIGHT', kg }).targetWeight).toBeNull();
    s = reducer(s, { type: 'SET_TARGET_WEIGHT', kg: 20 });
    expect(s.targetWeight).toBe(20);
  });

  it('target 80 kg at 84 kg and −0.5 kg/week: 4 kg left, about 8 weeks', () => {
    const bodyLog = Array.from({ length: 28 }, (_, i) => ({ id: `m${i}`, date: T0 + i * DAY, weight: 84 + (0.5 * (27 - i)) / 7 }));
    const now = T0 + 27 * DAY;
    const eta = targetWeightEta({ bodyLog, targetWeight: 80 }, now)!;
    expect(eta.direction).toBe('down');
    // 7-dages gennemsnittet ligger lidt over 84 kg, fordi vægten falder
    expect(eta.left).toBeCloseTo(4.2, 1);
    expect(eta.weeks!).toBeGreaterThan(7.5);
    expect(eta.weeks!).toBeLessThan(9);
    expect(eta.eta).toBe(Math.round(now + eta.weeks! * WEEK));
  });

  it('no ETA when moving away from the target, when flat, or without a rate', () => {
    const up = log(28, 84, 0.5, [0]);
    const now = T0 + 27 * DAY;
    const away = targetWeightEta({ bodyLog: up, targetWeight: 80 }, now)!;
    expect(away.left).toBeGreaterThan(5);
    expect(away.eta).toBeNull();
    expect(targetWeightEta({ bodyLog: up, targetWeight: 95 }, now)!.eta).not.toBeNull();
    const flat = log(28, 84, 0, [0]);
    expect(targetWeightEta({ bodyLog: flat, targetWeight: 80 }, now)!.eta).toBeNull();
    expect(targetWeightEta({ bodyLog: flat, targetWeight: 84 }, now)!.direction).toBe('reached');
    expect(targetWeightEta({ bodyLog: flat, targetWeight: null }, now)).toBeNull();
    expect(targetWeightEta({ bodyLog: [], targetWeight: 80 }, now)).toBeNull();
  });

  it('warns at −1.2 kg/week at 85 kg, not at −0.5', () => {
    expect(fastChangeWarning({ ratePerWeek: -1.2, current: 85 })).toBe(true);
    expect(fastChangeWarning({ ratePerWeek: -0.5, current: 85 })).toBe(false);
    expect(fastChangeWarning({ ratePerWeek: 1, current: 85 })).toBe(true);
    expect(fastChangeWarning({ ratePerWeek: null, current: 85 })).toBe(false);
    const fast = log(28, 85, -1.2, [0]);
    expect(fastChangeWarning(bodyWeightTrend(fast, T0 + 27 * DAY))).toBe(true);
  });

  it('old data without targetWeight loads as null; sync keeps the newest setting', () => {
    const s = reducer(initialState(), { type: 'SET_TARGET_WEIGHT', kg: 75 });
    const { targetWeight: _t, ...old } = s;
    expect(loadState(JSON.stringify(old))!.targetWeight).toBeNull();
    expect(loadState(JSON.stringify(s))!.targetWeight).toBe(75);
    expect(loadState(JSON.stringify({ ...s, targetWeight: 'x' }))!.targetWeight).toBeNull();
    const remote = { ...s, targetWeight: 70, settingsAt: 10 };
    expect(mergeStates({ ...s, settingsAt: 5 }, remote).targetWeight).toBe(70);
    expect(mergeStates({ ...s, settingsAt: 50 }, remote).targetWeight).toBe(75);
  });
});

describe('målvægt-tekster (#460)', () => {
  const now = new Date(2026, 0, 15, 12).getTime();
  const kg = (n: number) => `${String(n).replace('.', ',')} kg`;

  it('runder datoen af til start, midt eller slutning af måneden og tilføjer året næste år', () => {
    expect(roughMonthText(new Date(2026, 2, 14).getTime(), now)).toBe('ca. midt i marts');
    expect(roughMonthText(new Date(2026, 2, 3).getTime(), now)).toBe('ca. i starten af marts');
    expect(roughMonthText(new Date(2026, 2, 28).getTime(), now)).toBe('ca. i slutningen af marts');
    expect(roughMonthText(new Date(2027, 1, 12).getTime(), now)).toBe('ca. midt i februar 2027');
  });

  it('viser kg til målet med dato, væk fra målet eller nået', () => {
    const eta = { target: 80, left: 3.6, direction: 'down' as const, eta: new Date(2026, 2, 14).getTime(), weeks: 8 };
    expect(targetWeightText(eta, -0.45, now, kg)).toBe('3,6 kg til målet · ca. midt i marts i dette tempo');
    expect(targetWeightText({ ...eta, eta: null, weeks: null }, 0.3, now, kg)).toBe('3,6 kg til målet · Du bevæger dig væk fra målet');
    expect(targetWeightText({ ...eta, eta: null, weeks: null }, null, now, kg)).toBe('3,6 kg til målet');
    expect(targetWeightText({ ...eta, direction: 'reached', left: 0, eta: null, weeks: null }, -0.5, now, kg)).toBe('Du har nået din målvægt 🎉');
  });

  it('tempo-hint ved over 1 % om ugen, i begge retninger', () => {
    expect(fastChangeText({ ratePerWeek: -1.2, current: 85 })).toBe('Du taber dig hurtigt – over 1 % om ugen');
    expect(fastChangeText({ ratePerWeek: 1.2, current: 85 })).toBe('Du tager hurtigt på – over 1 % om ugen');
    expect(fastChangeText({ ratePerWeek: -0.5, current: 85 })).toBeNull();
  });
});
