import { describe, expect, it } from 'vitest';
import {
  challengeDone,
  challengePace,
  challengeProgress,
  challengeProgressLabel,
  challengeTitle,
  challengesCompletedBy,
  checkBackup,
  cleanChallenges,
  finishedChallenges,
  initialState,
  loadState,
  mergeStates,
  reducer,
  runningChallenges,
} from './logic';
import type { AppState, Challenge, SetEntry, Workout } from './types';

const day = (d: number, h = 18) => new Date(2026, 11, d, h, 0).getTime();
const set = (weight: string, reps: string, extra: Partial<SetEntry> = {}): SetEntry => ({
  id: `s${Math.random()}`,
  weight,
  reps,
  rpe: '',
  done: true,
  ...extra,
});
let n = 0;
const workout = (startedAt: number, exerciseId = 'bench', sets: SetEntry[] = [set('100', '5')]): Workout => ({
  id: `w${++n}`,
  name: 'Træning',
  startedAt,
  finishedAt: startedAt + 3_600_000,
  exercises: [{ id: `e${n}`, exerciseId, sets }],
});
const challenge = (extra: Partial<Challenge> = {}): Challenge => ({
  id: 'c1',
  kind: 'workouts',
  target: 3,
  startAt: new Date(2026, 11, 1).getTime(),
  days: 10,
  ...extra,
});
const withHistory = (history: Workout[], challenges: Challenge[] = []): AppState => ({ ...initialState(), history, challenges });

describe('challenge progress (#540)', () => {
  it('counts only workouts inside the challenge period', () => {
    const s = withHistory([workout(day(11)), workout(day(10)), workout(day(1, 0)), workout(new Date(2026, 10, 30, 12).getTime())]);
    // 1.–10. december: 1. og 10. tæller, 11. og 30. november gør ikke
    expect(challengeDone(s, challenge())).toBe(2);
  });

  it('counts kg lifted on working sets only (warm-ups and unticked sets are left out)', () => {
    const s = withHistory([
      workout(day(2), 'bench', [set('100', '5'), set('60', '10', { warmup: true }), set('80', '10', { done: false })]),
      workout(day(3), 'squat', [set('120', '5'), set('120', '5')]),
    ]);
    expect(challengeDone(s, challenge({ kind: 'volume', target: 50_000 }))).toBe(500 + 1200);
  });

  it('counts done reps of one exercise only', () => {
    const s = withHistory([
      workout(day(2), 'pullup', [set('', '10'), set('', '8'), set('', '5', { warmup: true })]),
      workout(day(3), 'pullup', [set('', '12')]),
      workout(day(3), 'bench', [set('100', '20')]),
      workout(day(12), 'pullup', [set('', '50')]),
    ]);
    expect(challengeDone(s, challenge({ kind: 'reps', target: 100, exerciseId: 'pullup' }))).toBe(30);
  });

  it('counts the longest run of weeks in a row with a workout', () => {
    const c = challenge({ kind: 'weeks', target: 4, days: 35 });
    // Uger: 30/11 (2/12), 7/12 (8/12 og 10/12), 14/12 mangler, 21/12 (22/12), 28/12 (29/12)
    const s = withHistory([workout(day(2)), workout(day(8)), workout(day(10)), workout(day(22)), workout(day(29))]);
    expect(challengeDone(s, c)).toBe(2);
    expect(challengeDone(withHistory([...s.history, workout(day(16))]), c)).toBe(5);
  });

  it('gives done / target / percent / days left and the status', () => {
    const s = withHistory([workout(day(2)), workout(day(3))]);
    const p = challengeProgress(s, challenge({ target: 4 }), day(4, 12));
    expect(p).toMatchObject({ done: 2, target: 4, percent: 50, daysLeft: 7, status: 'running' });
    expect(challengeProgress(s, challenge(), day(11, 1)).status).toBe('expired');
    expect(challengeProgress(s, challenge({ cancelledAt: day(3) }), day(4)).status).toBe('cancelled');
    expect(challengeProgress(s, challenge({ completedAt: day(3) }), day(4)).status).toBe('completed');
  });
});

describe('challenge pace (#540)', () => {
  const month = challenge({ target: 12, days: 30 });

  it('says how much is needed this week when behind', () => {
    // 15 dage inde, kun 2 af 12: 10 mangler på 16 dage → 10 × 7/16 = 4,4 → 5 denne uge
    const s = withHistory([workout(day(2)), workout(day(5))]);
    expect(challengePace(s, month, day(16, 8))).toBe('5 træninger mere denne uge for at nå det');
  });

  it('says "På sporet" when on track', () => {
    const s = withHistory([workout(day(1)), workout(day(2)), workout(day(3)), workout(day(4))]);
    expect(challengePace(s, month, day(5, 8))).toBe('På sporet – 8 træninger mere på 26 dage');
  });

  it('talks about the days left in the last week, tons for volume and done when reached', () => {
    const vol = challenge({ kind: 'volume', target: 10_000, days: 10 });
    expect(challengePace(withHistory([workout(day(2))]), vol, day(8, 8))).toBe('9,5 tons mere på 3 dage for at nå det');
    expect(challengePace(withHistory([workout(day(2)), workout(day(3)), workout(day(4))]), challenge(), day(5))).toBe('Klaret! 🎉');
  });

  it('asks for a workout this week for a weeks-in-a-row challenge', () => {
    const c = challenge({ kind: 'weeks', target: 4, days: 28 });
    expect(challengePace(withHistory([workout(day(2))]), c, day(8, 8))).toBe('Træn mindst én gang denne uge for at holde rækken');
    expect(challengePace(withHistory([workout(day(2)), workout(day(8))]), c, day(9))).toBe('Denne uge er klaret – 2 uger mere');
  });
});

describe('progress label for the start-screen card (#542)', () => {
  it('reads like "1 af 12 træninger" and uses tons for volume', () => {
    expect(challengeProgressLabel({ kind: 'workouts', target: 12 }, 1)).toBe('1 af 12 træninger');
    expect(challengeProgressLabel({ kind: 'volume', target: 50_000 }, 1234)).toBe('1,2 af 50 tons');
    expect(challengeProgressLabel({ kind: 'reps', target: 100 }, 40)).toBe('40 af 100 reps');
    expect(challengeProgressLabel({ kind: 'weeks', target: 4 }, 1)).toBe('1 af 4 uger');
  });
});

describe('starting, stopping and completing challenges (#540)', () => {
  it('starts a built-in or own challenge from today at midnight', () => {
    let s = reducer(initialState(), { type: 'START_CHALLENGE', presetId: 'workouts-12-30', now: day(5, 14) });
    expect(s.challenges).toHaveLength(1);
    expect(s.challenges![0]).toMatchObject({ kind: 'workouts', target: 12, days: 30, startAt: new Date(2026, 11, 5).getTime() });
    expect(challengeTitle(s.challenges![0])).toBe('12 træninger på 30 dage');

    s = reducer(s, { type: 'START_CHALLENGE', challenge: { kind: 'reps', target: 50, days: 14, exerciseId: 'pullup' }, now: day(5) });
    expect(challengeTitle(s.challenges![1], 'Pull-up')).toBe('50 × Pull-up på 14 dage');
    expect(challengeTitle(s.challenges![1])).toBe('50 reps på 14 dage');
    expect(runningChallenges(s, day(6))).toHaveLength(2);
  });

  it('ignores challenges that make no sense', () => {
    const s = initialState();
    for (const challenge of [
      { kind: 'reps' as const, target: 50, days: 14 },
      { kind: 'workouts' as const, target: 0, days: 14 },
      { kind: 'workouts' as const, target: 5, days: 0 },
      { kind: 'workouts' as const, target: 5, days: 400 },
    ])
      expect(reducer(s, { type: 'START_CHALLENGE', challenge, now: day(5) })).toBe(s);
    expect(reducer(s, { type: 'START_CHALLENGE', presetId: 'nope', now: day(5) })).toBe(s);
  });

  it('stops a running challenge', () => {
    let s = reducer(initialState(), { type: 'START_CHALLENGE', presetId: 'weeks-4', now: day(5) });
    s = reducer(s, { type: 'CANCEL_CHALLENGE', id: s.challenges![0].id, now: day(6) });
    expect(s.challenges![0].cancelledAt).toBe(day(6));
    expect(runningChallenges(s, day(7))).toEqual([]);
  });

  const logWorkout = (state: AppState, now: number): AppState => {
    let s = reducer(state, { type: 'START_WORKOUT', now });
    s = reducer(s, { type: 'ADD_EXERCISES', exerciseIds: ['bench'] });
    const we = s.active!.exercises[0];
    s = reducer(s, { type: 'UPDATE_SET', weId: we.id, setId: we.sets[0].id, patch: { weight: '100', reps: '5' } });
    s = reducer(s, { type: 'TOGGLE_SET', weId: we.id, setId: we.sets[0].id, now });
    return reducer(s, { type: 'FINISH_WORKOUT', now: now + 3_600_000 });
  };

  it('marks a challenge completed when a finished workout reaches the target', () => {
    let s = reducer(initialState(), { type: 'START_CHALLENGE', challenge: { kind: 'workouts', target: 2, days: 7 }, now: day(1, 8) });
    s = logWorkout(s, day(2));
    expect(s.challenges![0].completedAt).toBeUndefined();
    s = logWorkout(s, day(3));
    expect(s.challenges![0].completedAt).toBe(day(3) + 3_600_000);
  });

  it('does not complete an expired challenge', () => {
    let s = reducer(initialState(), { type: 'START_CHALLENGE', challenge: { kind: 'workouts', target: 2, days: 3 }, now: day(1, 8) });
    s = logWorkout(s, day(2));
    s = logWorkout(s, day(5));
    expect(s.challenges![0].completedAt).toBeUndefined();
    expect(challengeProgress(s, s.challenges![0], day(5)).status).toBe('expired');
  });

  it('an expired, unfinished challenge is neither running nor finished (#543)', () => {
    let s = reducer(initialState(), { type: 'START_CHALLENGE', challenge: { kind: 'workouts', target: 2, days: 3 }, now: day(1, 8) });
    s = logWorkout(s, day(2));
    expect(runningChallenges(s, day(2, 20))).toHaveLength(1);
    expect(runningChallenges(s, day(5))).toEqual([]);
    expect(finishedChallenges(s)).toEqual([]);
  });

  it('lists finished challenges newest first and links them to the workout that finished them (#543)', () => {
    let s = reducer(initialState(), { type: 'START_CHALLENGE', challenge: { kind: 'workouts', target: 1, days: 10 }, now: day(1, 8) });
    s = reducer(s, { type: 'START_CHALLENGE', challenge: { kind: 'workouts', target: 2, days: 10 }, now: day(1, 8) });
    s = reducer(s, { type: 'START_CHALLENGE', challenge: { kind: 'workouts', target: 5, days: 10 }, now: day(1, 8) });
    s = reducer(s, { type: 'CANCEL_CHALLENGE', id: s.challenges![2].id, now: day(1, 9) });
    s = logWorkout(s, day(2));
    expect(challengesCompletedBy(s, s.lastFinishedId!).map((c) => c.target)).toEqual([1]);
    s = logWorkout(s, day(3));
    expect(challengesCompletedBy(s, s.lastFinishedId!).map((c) => c.target)).toEqual([2]);
    expect(finishedChallenges(s).map((c) => c.target)).toEqual([2, 1]);
  });
});

describe('saved challenges (#540)', () => {
  it('loads old data without challenges', () => {
    const { challenges: _c, ...old } = withHistory([workout(day(2))]);
    const loaded = loadState(JSON.stringify(old))!;
    expect(loaded.challenges).toEqual([]);
    expect(loaded.history).toHaveLength(1);
  });

  it('keeps valid saved challenges and drops broken ones', () => {
    const good = challenge();
    expect(cleanChallenges([good, { id: 'x', kind: 'nope' }, null, 'x'])).toEqual([good]);
    expect(loadState(JSON.stringify(withHistory([], [good])))!.challenges).toEqual([good]);
  });

  it('keeps challenges through backup and restore (#543)', () => {
    const state = withHistory([workout(day(2))], [challenge({ completedAt: day(2) })]);
    const check = checkBackup(JSON.stringify(state));
    expect(check.ok && check.state.challenges).toEqual(state.challenges);
  });

  it('merges challenges from two devices', () => {
    const a = withHistory([], [challenge({ id: 'a' })]);
    const b = withHistory([], [challenge({ id: 'b' })]);
    expect(mergeStates(a, b).challenges!.map((c) => c.id)).toEqual(['a', 'b']);
  });
});
