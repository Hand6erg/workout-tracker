import { describe, expect, it } from 'vitest';
import { exercisePeek, initialState } from './logic';
import type { AppState, SetEntry, Workout } from './types';

const DAY = 86_400_000;
const T0 = new Date(2026, 9, 1, 12).getTime();
const set = (weight: string, reps: string, extra: Partial<SetEntry> = {}): SetEntry => ({ id: Math.random().toString(36), weight, reps, rpe: '', done: true, ...extra });
const workout = (i: number, sets: SetEntry[], exerciseId = 'bench'): Workout => ({
  id: `w${i}`,
  name: 'T',
  startedAt: T0 + i * DAY,
  finishedAt: T0 + i * DAY + 3_600_000,
  exercises: [{ id: `e${i}`, exerciseId, sets }],
});
const withHistory = (history: Workout[]): AppState => ({ ...initialState(), history: [...history].reverse() });

describe('kig på en øvelse (#620)', () => {
  const five = [
    workout(1, [set('60', '8')]),
    workout(2, [set('70', '8')]),
    workout(3, [set('100', '5')]), // bedste: 100 × 5 ≈ 116,7
    workout(4, [set('40', '10', { warmup: true }), set('80', '8'), set('80', '7')]),
    workout(5, [set('40', '10', { warmup: true }), set('82.5', '8'), set('82.5', '6', { done: false })]),
  ];

  it('giver de 3 nyeste træninger, nyeste først, uden opvarmning', () => {
    const p = exercisePeek(withHistory(five), 'bench');
    expect(p.sessions.map((s) => s.workoutId)).toEqual(['w5', 'w4', 'w3']);
    expect(p.sessions[0].sets).toBe('82,5 kg × 8');
    expect(p.sessions[1].sets).toBe('80 kg × 8, 80 kg × 7');
    expect(p.sessions[0].date).toBe(T0 + 5 * DAY);
  });

  it('bedste sæt er det med højest estimeret 1RM, og trenden har ét punkt pr. træning, ældste først', () => {
    const p = exercisePeek(withHistory(five), 'bench');
    expect(p.best).toEqual({ workoutId: 'w3', date: T0 + 3 * DAY, set: '100 kg × 5' });
    expect(p.trend).toHaveLength(5);
    expect(p.trend[0]).toBe(76); // 60 × 8
    expect(p.trend[2]).toBe(116.7);
  });

  it('trenden har højst 8 punkter – de nyeste', () => {
    const many = Array.from({ length: 12 }, (_, i) => workout(i, [set(String(50 + i), '1')]));
    const p = exercisePeek(withHistory(many), 'bench');
    expect(p.trend).toEqual([54, 55, 56, 57, 58, 59, 60, 61]);
  });

  it('aldrig trænet: tomt; et sæt i den aktive træning tæller ikke', () => {
    const s: AppState = { ...withHistory([workout(1, [set('100', '5')], 'squat')]), active: workout(9, [set('120', '5')]) };
    expect(exercisePeek(s, 'bench')).toEqual({ sessions: [], best: null, trend: [] });
  });

  it('lb viser vægten i lb', () => {
    const p = exercisePeek(withHistory([workout(1, [set('100', '1')])]), 'bench', 'lb');
    expect(p.sessions[0].sets).toMatch(/^220(,5)? lb × 1$/);
    expect(p.best!.set).toBe(p.sessions[0].sets);
    expect(p.trend[0]).toBeCloseTo(220.5, 0);
  });

  it('tidsøvelser: længste tid er bedst, og der er ingen 1RM-trend', () => {
    const s = withHistory([workout(1, [set('', '', { seconds: '60' })], 'plank'), workout(2, [set('', '', { seconds: '45' })], 'plank')]);
    s.exercises = [...s.exercises.filter((e) => e.id !== 'plank'), { id: 'plank', name: 'Planke', muscle: 'Mave', equipment: 'Kropsvægt', kind: 'time' } as AppState['exercises'][number]];
    const p = exercisePeek(s, 'plank');
    expect(p.best!.set).toBe('60 sek.');
    expect(p.sessions.map((x) => x.sets)).toEqual(['45 sek.', '60 sek.']);
    expect(p.trend).toEqual([]);
  });
});
