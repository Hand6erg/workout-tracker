import { describe, expect, it } from 'vitest';
import { effortScaleOf, formatEffort, formatEffortValue, initialState, isValidEffort, loadState, parseEffort, progressionEffortText, reducer, rirToRpe, rpeToRir, toCsv, workoutAsText } from './logic';

describe('reps in reserve (#677)', () => {
  it('converts RIR and RPE both ways', () => {
    expect(rirToRpe(2)).toBe(8);
    expect(rpeToRir(8)).toBe(2);
    expect(rirToRpe(0)).toBe(10);
    expect(rpeToRir(10)).toBe(0);
    expect(rirToRpe(1.5)).toBe(8.5);
    expect(rpeToRir(8.5)).toBe(1.5);
    expect(rirToRpe(4)).toBe(6);
    expect(rirToRpe(6)).toBe(6);
  });

  it('turns typed RIR into a stored RPE string', () => {
    expect(parseEffort('2', 'rir')).toBe('8');
    expect(parseEffort('0', 'rir')).toBe('10');
    expect(parseEffort('1,5', 'rir')).toBe('8.5');
    expect(parseEffort('1.5', 'rir')).toBe('8.5');
    expect(parseEffort('4', 'rir')).toBe('6');
    expect(parseEffort('4+', 'rir')).toBe('6');
    expect(parseEffort(' 3 ', 'rir')).toBe('7');
    expect(parseEffort('8,5', 'rpe')).toBe('8.5');
    expect(parseEffort('9', 'rpe')).toBe('9');
  });

  it('stores nothing for invalid input', () => {
    expect(parseEffort('7', 'rir')).toBe('');
    expect(parseEffort('abc', 'rir')).toBe('');
    expect(parseEffort('1.3', 'rir')).toBe('');
    expect(parseEffort('-1', 'rir')).toBe('');
    expect(parseEffort('', 'rir')).toBe('');
    expect(parseEffort('5', 'rpe')).toBe('');
    expect(parseEffort('abc', 'rpe')).toBe('');
    expect(isValidEffort('', 'rir')).toBe(true);
    expect(isValidEffort('7', 'rir')).toBe(false);
    expect(isValidEffort('7', 'rpe')).toBe(true);
  });

  it('shows a stored RPE on the chosen scale', () => {
    expect(formatEffort('8', 'rir')).toBe('RIR 2');
    expect(formatEffort('8', 'rpe')).toBe('RPE 8');
    expect(formatEffort('10', 'rir')).toBe('RIR 0');
    expect(formatEffort('8.5', 'rir')).toBe('RIR 1,5');
    expect(formatEffort('8.5', 'rpe')).toBe('RPE 8,5');
    expect(formatEffort('6', 'rir')).toBe('RIR 4+');
    expect(formatEffortValue('6', 'rir')).toBe('4+');
    expect(formatEffort('', 'rir')).toBe('');
    expect(formatEffort('abc', 'rpe')).toBe('');
  });

  it('defaults to RPE, also for old data, and can be switched', () => {
    expect(initialState().effortScale).toBe('rpe');
    const old = JSON.parse(JSON.stringify(initialState()));
    delete old.effortScale;
    const loaded = loadState(JSON.stringify(old));
    expect(loaded.effortScale).toBe('rpe');
    expect({ ...loaded, effortScale: undefined }).toEqual({ ...loadState(JSON.stringify(initialState())), effortScale: undefined });
    expect(effortScaleOf({})).toBe('rpe');
    const rir = reducer(loaded, { type: 'SET_EFFORT_SCALE', scale: 'rir' });
    expect(rir.effortScale).toBe('rir');
    expect(loadState(JSON.stringify(rir)).effortScale).toBe('rir');
    expect(loadState(JSON.stringify({ ...rir, effortScale: 'xyz' })).effortScale).toBe('rpe');
    expect(reducer(rir, { type: 'SET_EFFORT_SCALE', scale: 'rpe' }).effortScale).toBe('rpe');
  });

  it('keeps stored set values when the scale changes', () => {
    let s = reducer(initialState(), { type: 'START_WORKOUT', now: 1 });
    s = reducer(s, { type: 'ADD_EXERCISES', exerciseIds: ['bench'] });
    const we = s.active!.exercises[0];
    s = reducer(s, { type: 'UPDATE_SET', weId: we.id, setId: we.sets[0].id, patch: { rpe: parseEffort('2', 'rir') } });
    s = reducer(s, { type: 'SET_EFFORT_SCALE', scale: 'rir' });
    s = reducer(s, { type: 'SET_EFFORT_SCALE', scale: 'rpe' });
    expect(s.active!.exercises[0].sets[0].rpe).toBe('8');
  });
});

describe('effort shown on the chosen scale (#679)', () => {
  const T0 = Date.UTC(2026, 10, 3, 8);
  const withSet = (rpe: string, scale: 'rpe' | 'rir') => ({
    ...initialState(),
    effortScale: scale,
    history: [
      {
        id: 'w1',
        name: 'Bryst',
        startedAt: T0,
        finishedAt: T0 + 3_600_000,
        exercises: [{ id: 'e1', exerciseId: 'bench', sets: [{ id: 's1', weight: '80', reps: '8', rpe, done: true }] }],
      },
    ],
  });

  it('explains the progression hint as RPE or RIR', () => {
    expect(progressionEffortText(10, 'rpe')).toBe(' (RPE 10)');
    expect(progressionEffortText(10, 'rir')).toBe(' (RIR 0)');
    expect(progressionEffortText(7, 'rir')).toBe(' (RIR 3)');
    expect(progressionEffortText(undefined, 'rir')).toBe('');
  });

  it('writes the effort in "Kopiér som tekst" on the chosen scale', () => {
    expect(workoutAsText(withSet('9', 'rpe'), 'w1')).toContain('Bænkpres: 80×8 @9');
    expect(workoutAsText(withSet('9', 'rir'), 'w1')).toContain('Bænkpres: 80×8 @RIR 1');
    expect(workoutAsText(withSet('', 'rir'), 'w1')).toContain('Bænkpres: 80×8');
    expect(workoutAsText(withSet('', 'rir'), 'w1')).not.toContain('@');
  });

  it('keeps the stored RPE in the CSV export', () => {
    const csv = toCsv(withSet('9', 'rir'));
    expect(csv.split('\n')[1].split(',')[6]).toBe('9');
  });
});
