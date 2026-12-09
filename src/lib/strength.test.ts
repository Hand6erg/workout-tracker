import { describe, expect, it } from 'vitest';
import { dotsScore, initialState, loadState, reducer, strengthChangeText, strengthMissingText, strengthScore, strengthScoreHistory } from './logic';
import type { AppState, Workout } from './types';

const DAY = 86_400_000;
const NOW = 1000 * DAY;

const workout = (day: number, lifts: [string, number, number][], variation?: string): Workout => ({
  id: `w${day}-${lifts.length}-${variation ?? ''}`,
  name: 'Træning',
  startedAt: day * DAY,
  finishedAt: day * DAY + 3_600_000,
  exercises: lifts.map(([exerciseId, weight, reps], i) => ({
    id: `e${day}-${i}`,
    exerciseId,
    ...(variation ? { variation } : {}),
    sets: [{ id: `s${day}-${i}`, weight: String(weight), reps: String(reps), rpe: '', done: true }],
  })),
});

const withData = (patch: Partial<AppState>): AppState => ({ ...initialState(), ...patch });

describe('DOTS strength score (#603)', () => {
  it('matches reference values for men and women', () => {
    expect(dotsScore(700, 100, 'male')).toBeCloseTo(430.9, 1);
    expect(dotsScore(300, 60, 'female')).toBeCloseTo(332.6, 1);
    // Kropsvægt uden for formlens grænser bruger grænsen
    expect(dotsScore(500, 30, 'male')).toBe(dotsScore(500, 40, 'male'));
    expect(dotsScore(0, 80, 'male')).toBe(0);
  });

  it('uses the best e1RM per lift up to the date, and the body weight on that date', () => {
    const state = withData({
      strengthFormula: 'male',
      bodyWeight: 90,
      bodyLog: [
        { id: 'b1', date: 900 * DAY, weight: 100 },
        { id: 'b2', date: 990 * DAY, weight: 95 },
      ],
      history: [
        workout(910, [['squat', 140, 1], ['bench', 100, 1], ['deadlift', 180, 1]]),
        workout(920, [['squat', 100, 5]]), // e1RM 116,7 – lavere end 140
        workout(995, [['squat', 160, 1]]), // efter datoen nedenfor
        workout(930, [['bench', 120, 1]], 'Pause'), // varianter tæller ikke
      ],
    });
    const at = strengthScore(state, 980 * DAY);
    expect(at.lifts).toEqual({ squat: 140, bench: 100, deadlift: 180 });
    expect(at.total).toBe(420);
    expect(at.bodyWeight).toBe(100);
    expect(at.missing).toEqual([]);
    expect(at.score).toBe(dotsScore(420, 100, 'male'));
    const later = strengthScore(state, NOW);
    expect(later.total).toBe(440);
    expect(later.bodyWeight).toBe(95);
  });

  it('reports what is missing', () => {
    const empty = strengthScore(initialState(), NOW);
    expect(empty.missing).toEqual(['squat', 'bench', 'deadlift', 'bodyweight', 'formula']);
    expect(empty.score).toBeNull();
    const some = strengthScore(withData({ strengthFormula: 'female', history: [workout(990, [['squat', 80, 5], ['bench', 50, 5]])] }), NOW);
    expect(some.missing).toEqual(['deadlift', 'bodyweight']);
    expect(some.total).toBeNull();
    // Kropsvægt fra Profil, når der ikke er kropsmål
    const profile = strengthScore(withData({ bodyWeight: 70, history: [workout(990, [['squat', 80, 5], ['bench', 50, 5], ['deadlift', 100, 5]])] }), NOW);
    expect(profile.missing).toEqual(['formula']);
    expect(profile.bodyWeight).toBe(70);
  });

  it('gives one point per known week for the last 3 months and the change', () => {
    const state = withData({
      strengthFormula: 'male',
      bodyWeight: 80,
      history: [
        workout(NOW / DAY - 60, [['squat', 100, 1], ['bench', 80, 1], ['deadlift', 120, 1]]),
        workout(NOW / DAY - 10, [['squat', 120, 1]]),
        workout(NOW / DAY - 200, [['squat', 50, 1]]),
      ],
    });
    const { points, change } = strengthScoreHistory(state, NOW);
    expect(points.length).toBe(9); // uger fra dag −56 til i dag
    expect(points.every((p, i) => i === 0 || p.date - points[i - 1].date === 7 * DAY)).toBe(true);
    expect(points.at(-1)!.date).toBe(NOW);
    expect(change).toBeCloseTo(dotsScore(320, 80, 'male') - dotsScore(300, 80, 'male'), 1);
    expect(strengthScoreHistory(initialState(), NOW)).toEqual({ points: [], change: null });
  });

  it('saves the formula, and old data without it still loads', () => {
    const state = reducer(initialState(), { type: 'SET_STRENGTH_FORMULA', formula: 'female' });
    expect(state.strengthFormula).toBe('female');
    expect(loadState(JSON.stringify(state))!.strengthFormula).toBe('female');
    const { strengthFormula: _f, ...old } = state;
    expect(loadState(JSON.stringify(old))!.strengthFormula).toBeNull();
    expect(loadState(JSON.stringify({ ...old, strengthFormula: 'x' }))!.strengthFormula).toBeNull();
    expect(reducer(state, { type: 'SET_STRENGTH_FORMULA', formula: null }).strengthFormula).toBeNull();
  });

  it('says exactly what to log to unlock the score (#604)', () => {
    expect(strengthMissingText(['deadlift', 'bodyweight', 'formula'])).toBe('Log et sæt dødløft og din kropsvægt for at se din score.');
    expect(strengthMissingText(['bench', 'squat', 'deadlift', 'bodyweight'])).toBe(
      'Log et sæt squat, bænkpres og dødløft og din kropsvægt for at se din score.',
    );
    expect(strengthMissingText(['squat', 'bench'])).toBe('Log et sæt squat og bænkpres for at se din score.');
    expect(strengthMissingText(['bodyweight'])).toBe('Log din kropsvægt for at se din score.');
    expect(strengthMissingText(['formula'])).toBe('Vælg mand eller kvinde for at se din score.');
    expect(strengthMissingText([])).toBe('');
  });

  it('describes the change since the first weekly point (#605)', () => {
    const aug = new Date(2026, 7, 20).getTime();
    const p = (score: number, date = aug) => ({ date, score });
    expect(strengthChangeText({ points: [p(300), p(314)], change: 14 })).toBe('+14 point siden august');
    expect(strengthChangeText({ points: [p(300), p(297.5)], change: -2.5 })).toBe('−2,5 point siden august');
    expect(strengthChangeText({ points: [p(300), p(300)], change: 0 })).toBe('0 point siden august');
    expect(strengthChangeText({ points: [p(300)], change: null })).toBeNull();
    expect(strengthChangeText({ points: [], change: null })).toBeNull();
  });
});
