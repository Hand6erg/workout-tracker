import { describe, expect, it } from 'vitest';
import { checkBackup, initialState, restoreConfirmText, restoreNeedsConfirm } from './logic';
import type { AppState, Workout } from './types';

function withWorkouts(n: number): AppState {
  const s = initialState();
  const history: Workout[] = Array.from({ length: n }, (_, i) => ({
    id: `w${i}`,
    name: 'Træning',
    startedAt: 1_700_000_000_000 + i * 86_400_000,
    finishedAt: 1_700_000_000_000 + i * 86_400_000 + 3_600_000,
    exercises: [],
  }));
  return { ...s, history };
}

describe('checkBackup (#617)', () => {
  const good = JSON.stringify(withWorkouts(3));

  it('accepts a complete backup', () => {
    const r = checkBackup(good);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state.history).toHaveLength(3);
  });

  it('rejects a truncated backup that still contains "version":1', () => {
    const truncated = good.slice(0, Math.floor(good.length / 2));
    expect(truncated).toContain('"version":1');
    const r = checkBackup(truncated);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toContain('ikke ændret');
  });

  it('rejects empty files, other JSON and wrong shapes', () => {
    for (const t of ['', '   ', 'null', '[]', '42', '{"foo":1}', '{"version":1,"history":"x"}', '{"version":"1"}']) {
      expect(checkBackup(t).ok, t).toBe(false);
    }
  });

  it('rejects a backup from a newer version with its own message', () => {
    const r = checkBackup(JSON.stringify({ ...withWorkouts(1), version: 2 }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toContain('nyere version');
  });
});

describe('restore confirmation (#617)', () => {
  it('only asks when there is data to replace', () => {
    expect(restoreNeedsConfirm(initialState())).toBe(false);
    expect(restoreNeedsConfirm(withWorkouts(1))).toBe(true);
    const body = { ...initialState(), bodyLog: [{ id: 'b', date: 1, weight: 80 }] } as AppState;
    expect(restoreNeedsConfirm(body)).toBe(true);
  });

  it('says how many workouts the file has and how many will be replaced', () => {
    expect(restoreConfirmText(withWorkouts(30), withWorkouts(1))).toBe(
      'Filen indeholder 1 træning. Dine nuværende 30 træninger bliver erstattet.',
    );
  });
});
