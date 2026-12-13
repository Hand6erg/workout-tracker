import { describe, expect, it } from 'vitest';
import { cleanTargetSeconds, countdown, countdownCuesBetween, countdownText, initialState, overTargetText, secondsOverTarget, targetsBeaten, loadState, reducer, setTargetSeconds } from './logic';
import type { AppState, SetEntry, Template, Workout } from './types';

const T0 = new Date(2026, 10, 1, 17).getTime();
const set = (extra: Partial<SetEntry> = {}): SetEntry => ({ id: 'x', weight: '', reps: '', rpe: '', done: false, ...extra });

function past(seconds: string[]): Workout {
  return {
    id: 'old',
    name: 'Core',
    startedAt: T0 - 86_400_000,
    finishedAt: T0 - 86_000_000,
    exercises: [{ id: 'oe', exerciseId: 'plank', sets: seconds.map((s, i) => set({ id: `o${i}`, seconds: s, done: true })) }],
  };
}

function start(base: AppState, tpl?: Template): AppState {
  const s = tpl ? { ...base, templates: [...base.templates, tpl] } : base;
  return tpl
    ? reducer(s, { type: 'START_WORKOUT', templateId: tpl.id, now: T0 })
    : reducer(s, { type: 'START_WORKOUT', exerciseIds: ['plank'], now: T0 });
}

describe('timed-set countdown (#553)', () => {
  const tpl: Template = { id: 'core', name: 'Core', exercises: [{ exerciseId: 'plank', sets: 2, targetSeconds: 60 }] };

  it('takes the target from the template, then from last time, and none for a new exercise', () => {
    let s = start({ ...initialState(), history: [past(['45', '40'])] }, tpl);
    let we = s.active!.exercises[0];
    expect(we.targetSeconds).toBe(60);
    expect(setTargetSeconds(s, we, we.sets[1].id)).toBe(60);

    s = start({ ...initialState(), history: [past(['45', '40'])] });
    we = s.active!.exercises[0];
    expect(we.targetSeconds).toBeUndefined();
    expect(setTargetSeconds(s, we, we.sets[0].id)).toBe(45);

    s = start(initialState());
    we = s.active!.exercises[0];
    expect(setTargetSeconds(s, we, we.sets[0].id)).toBeNull();
    expect(setTargetSeconds(s, we, 'missing')).toBeNull();
  });

  it('gives no target for warm-up sets and ignores invalid targets', () => {
    const s = start({ ...initialState(), history: [past(['45'])] });
    const we = { ...s.active!.exercises[0], sets: [set({ id: 'w', warmup: true }), ...s.active!.exercises[0].sets] };
    expect(setTargetSeconds(s, we, 'w')).toBeNull();
    for (const bad of [0, -5, 2.5, 4000, 'abc', null, undefined]) expect(cleanTargetSeconds(bad)).toBeNull();
    expect(cleanTargetSeconds('90')).toBe(90);
    const bad = start(initialState(), { ...tpl, id: 'bad', exercises: [{ exerciseId: 'plank', sets: 1, targetSeconds: -3 }] });
    expect(bad.active!.exercises[0].targetSeconds).toBeUndefined();
  });

  it('counts down before, at and after the target with 3-2-1-0 cues', () => {
    const running = set({ timerStartedAt: T0 });
    const at = (s: number) => countdown(running, 60, T0 + s * 1000);
    expect(at(10)).toEqual({ held: 10, left: 50, over: 0, cue: null });
    expect(at(57)?.cue).toBe(3);
    expect(at(58)?.cue).toBe(2);
    expect(at(59)?.cue).toBe(1);
    expect(at(60)).toEqual({ held: 60, left: 0, over: 0, cue: 0 });
    expect(at(68)).toEqual({ held: 68, left: 0, over: 8, cue: null });
    expect(countdown(set(), 60, T0)).toBeNull();
    expect(countdown(running, null, T0)).toBeNull();
  });

  it('stopping saves the time held over target, ticks the set off and starts rest', () => {
    let s = start(initialState(), tpl);
    const we = s.active!.exercises[0];
    const id = we.sets[0].id;
    s = reducer(s, { type: 'START_SET_TIMER', weId: we.id, setId: id, now: T0 });
    s = reducer(s, { type: 'STOP_SET_TIMER', weId: we.id, setId: id, now: T0 + 68_000 });
    const done = s.active!.exercises[0].sets[0];
    expect(done.seconds).toBe('68');
    expect(done.done).toBe(true);
    expect(done.timerStartedAt).toBeUndefined();
    expect(s.rest?.endsAt).toBeGreaterThan(T0 + 68_000);

    // Stopping a timer that isn't running changes nothing; an already ticked set is not unticked
    expect(reducer(s, { type: 'STOP_SET_TIMER', weId: we.id, setId: id, now: T0 + 70_000 }).active!.exercises[0].sets[0].done).toBe(true);
  });

  it('loads old state without targets unchanged', () => {
    const old = { ...initialState(), templates: [{ id: 't', name: 'Gammel', exercises: [{ exerciseId: 'plank', sets: 3 }] }], history: [past(['30'])] };
    const loaded = loadState(JSON.stringify(old))!;
    expect(loaded.templates.find((t) => t.id === 't')!.exercises[0]).toEqual({ exerciseId: 'plank', sets: 3 });
    expect(loaded.history).toEqual(old.history);
    const s = start(loaded, loaded.templates.find((t) => t.id === 't'));
    expect(s.active!.exercises[0].targetSeconds).toBeUndefined();
  });
});

describe('countdown cues and text (#554)', () => {
  it('gives each 3-2-1-0 cue once, also when a reading skips a second', () => {
    expect(countdownCuesBetween(60, 56, 57)).toEqual([3]);
    expect(countdownCuesBetween(60, 57, 59)).toEqual([2, 1]);
    expect(countdownCuesBetween(60, 59, 60)).toEqual([0]);
    expect(countdownCuesBetween(60, 60, 61)).toEqual([]);
    expect(countdownCuesBetween(60, 10, 11)).toEqual([]);
    // Same reading twice → nothing new
    expect(countdownCuesBetween(60, 57, 57)).toEqual([]);
    // Reopened long after the cues → stale cues are skipped
    expect(countdownCuesBetween(60, 0, 90)).toEqual([]);
    expect(countdownCuesBetween(null, 56, 60)).toEqual([]);
  });

  it('shows time left, then the extra time with a plus', () => {
    const running = set({ timerStartedAt: T0 });
    expect(countdownText(countdown(running, 60, T0 + 18_000)!)).toBe('0:42');
    expect(countdownText(countdown(running, 60, T0 + 60_000)!)).toBe('0:00');
    expect(countdownText(countdown(running, 60, T0 + 68_000)!)).toBe('+0:08');
    expect(countdownText(countdown(running, 30, T0 + 95_000)!)).toBe('+1:05');
  });
});

describe('template target time and "+ s over target" (#555)', () => {
  const tpl: Template = { id: 'core', name: 'Core', exercises: [{ exerciseId: 'plank', sets: 2 }] };

  it('sets, changes and clears the target on a template exercise', () => {
    let s: AppState = { ...initialState(), templates: [tpl] };
    s = reducer(s, { type: 'SET_TEMPLATE_TARGET_SECONDS', templateId: 'core', index: 0, seconds: 45 });
    expect(s.templates[0].exercises[0].targetSeconds).toBe(45);
    // Invalid values clear the target; unchanged values keep the same state object
    expect(reducer(s, { type: 'SET_TEMPLATE_TARGET_SECONDS', templateId: 'core', index: 0, seconds: 45 })).toBe(s);
    const cleared = reducer(s, { type: 'SET_TEMPLATE_TARGET_SECONDS', templateId: 'core', index: 0, seconds: null });
    expect(cleared.templates[0].exercises[0]).toEqual({ exerciseId: 'plank', sets: 2 });
    expect(reducer(s, { type: 'SET_TEMPLATE_TARGET_SECONDS', templateId: 'core', index: 0, seconds: 0 }).templates[0].exercises[0].targetSeconds).toBeUndefined();
    // The workout started from the template carries the target
    const started = reducer(s, { type: 'START_WORKOUT', templateId: 'core', now: T0 });
    expect(started.active!.exercises[0].targetSeconds).toBe(45);
  });

  it('finds sets held over the target', () => {
    const we = { targetSeconds: 45 };
    expect(secondsOverTarget(we, set({ seconds: '50', done: true }))).toBe(5);
    expect(secondsOverTarget(we, set({ seconds: '45', done: true }))).toBeNull();
    expect(secondsOverTarget(we, set({ seconds: '50' }))).toBeNull();
    expect(secondsOverTarget(we, set({ seconds: '50', done: true, warmup: true }))).toBeNull();
    expect(secondsOverTarget({}, set({ seconds: '50', done: true }))).toBeNull();
    expect(overTargetText(5)).toBe('+5 s over mål');
    const w = { exercises: [{ id: 'e', exerciseId: 'plank', targetSeconds: 45, sets: [set({ id: 'a', seconds: '50', done: true }), set({ id: 'b', seconds: '40', done: true })] }] };
    expect(targetsBeaten(w)).toEqual([{ weId: 'e', exerciseId: 'plank', held: 50, target: 45, over: 5 }]);
  });
});
