import { describe, expect, it } from 'vitest';
import { formatTempo, initialState, loadState, parseTempo, reducer, tempoFillSetId, tempoPhaseAt, tempoRepsDone, timeUnderTension, toCsv, workoutAsText, TEMPO_PHASE_LABEL, workoutTimeUnderTension, formatTimeUnderTension, exerciseHistory } from './logic';
import type { AppState, Workout } from './types';

const T0 = new Date('2026-12-01T10:00:00').getTime();

const done = (id: string, tempo?: string): Workout => ({
  id,
  name: 'Bryst',
  startedAt: T0,
  finishedAt: T0 + 3_600_000,
  exercises: [{ id: `${id}-e`, exerciseId: 'bench', sets: [{ id: `${id}-s`, weight: '80', reps: '5', rpe: '', done: true }], ...(tempo ? { tempo } : {}) }],
});

describe('parseTempo (#561)', () => {
  it('reads dashed, compact and spaced tempos', () => {
    expect(parseTempo('3-1-1-0')).toBe('3-1-1-0');
    expect(parseTempo('3110')).toBe('3-1-1-0');
    expect(parseTempo(' 3 1 1 0 ')).toBe('3-1-1-0');
    expect(parseTempo('3-1-1')).toBe('3-1-1-0');
    expect(parseTempo('10-0-1-0')).toBe('10-0-1-0');
  });

  it('accepts X for explosive', () => {
    expect(parseTempo('3-1-X-1')).toBe('3-1-X-1');
    expect(parseTempo('31x1')).toBe('3-1-X-1');
  });

  it('rejects nonsense', () => {
    for (const bad of ['', 'hurtig', '3-1', '3-1-1-0-2', '11-1-1-0', '3-a-1-0', '0-0-0-0', 'X-X-X-X', '-1-1-1', '3110x']) {
      expect(parseTempo(bad), bad).toBeNull();
    }
    expect(parseTempo(3110)).toBeNull();
    expect(formatTempo('nope')).toBe('');
    expect(formatTempo(undefined)).toBe('');
  });
});

describe('timeUnderTension (#561)', () => {
  it('is the tempo sum times reps, X counts as 0', () => {
    expect(timeUnderTension('3-1-1-0', 5)).toBe(25);
    expect(timeUnderTension('3-1-X-1', 4)).toBe(20);
    expect(timeUnderTension('3-1-1-0', 0)).toBe(0);
    expect(timeUnderTension('nope', 5)).toBe(0);
  });
});

describe('tempoPhaseAt (#561)', () => {
  it('walks through the phases and reps', () => {
    const at = (ms: number) => {
      const m = tempoPhaseAt('3-1-2-0', ms)!;
      return [m.rep, m.phase, m.secondsLeft];
    };
    expect(at(0)).toEqual([1, 'ned', 3]);
    expect(at(1_200)).toEqual([1, 'ned', 2]);
    expect(at(3_000)).toEqual([1, 'bund', 1]);
    expect(at(4_000)).toEqual([1, 'op', 2]);
    expect(at(5_500)).toEqual([1, 'op', 1]);
    // 0 s at the top is skipped – straight to the next rep
    expect(at(6_000)).toEqual([2, 'ned', 3]);
    expect(at(6 * 4 + 100)).toEqual([1, 'ned', 3]);
    expect(at(6_000 * 4 + 100)).toEqual([5, 'ned', 3]);
  });

  it('skips explosive phases', () => {
    expect(tempoPhaseAt('2-0-X-1', 2_000)!.phase).toBe('top');
    expect(tempoPhaseAt('2-0-X-1', 3_000)).toMatchObject({ rep: 2, phase: 'ned' });
  });

  it('beeps when a new phase or rep begins', () => {
    expect(tempoPhaseAt('3-1-1-0', 0)!.beep).toBe(true);
    expect(tempoPhaseAt('3-1-1-0', 1_000)!.beep).toBe(false);
    expect(tempoPhaseAt('3-1-1-0', 2_900, 2_800)!.beep).toBe(false);
    expect(tempoPhaseAt('3-1-1-0', 3_050, 2_900)!.beep).toBe(true);
    expect(tempoPhaseAt('3-1-1-0', 5_050, 4_950)).toMatchObject({ rep: 2, phase: 'ned', beep: true });
    expect(tempoPhaseAt('3-1-1-0', 3_050, 3_050)!.beep).toBe(false);
  });

  it('returns null for an invalid tempo', () => {
    expect(tempoPhaseAt('nope', 0)).toBeNull();
  });
});

describe('tempo in the data (#561)', () => {
  it('sets, ignores invalid and clears tempo on the active workout', () => {
    let s = reducer(initialState(), { type: 'START_WORKOUT', now: T0 });
    s = reducer(s, { type: 'ADD_EXERCISES', exerciseIds: ['bench'] });
    const weId = s.active!.exercises[0].id;
    s = reducer(s, { type: 'SET_EXERCISE_TEMPO', weId, tempo: '3110' });
    expect(s.active!.exercises[0].tempo).toBe('3-1-1-0');
    const same = reducer(s, { type: 'SET_EXERCISE_TEMPO', weId, tempo: 'hurtigt' });
    expect(same.active!.exercises[0]).toBe(s.active!.exercises[0]);
    s = reducer(s, { type: 'SET_EXERCISE_TEMPO', weId, tempo: null });
    expect('tempo' in s.active!.exercises[0]).toBe(false);
  });

  it('sets tempo on a workout being edited in History', () => {
    let s: AppState = { ...initialState(), history: [done('w1')] };
    s = reducer(s, { type: 'EDIT_WORKOUT', workoutId: 'w1' });
    s = reducer(s, { type: 'SET_EXERCISE_TEMPO', weId: 'w1-e', tempo: '4-0-1-0', edit: true });
    expect(s.editing!.exercises[0].tempo).toBe('4-0-1-0');
    expect(s.history[0].exercises[0].tempo).toBeUndefined();
    s = reducer(s, { type: 'SAVE_EDIT' });
    expect(s.history[0].exercises[0].tempo).toBe('4-0-1-0');
  });

  it('sets and clears tempo on a template, and copies it when a workout starts', () => {
    let s = initialState();
    const tpl = s.templates[0];
    s = reducer(s, { type: 'SET_TEMPLATE_TEMPO', templateId: tpl.id, index: 0, tempo: '3-1-X-1' });
    expect(s.templates[0].exercises[0].tempo).toBe('3-1-X-1');
    expect(reducer(s, { type: 'SET_TEMPLATE_TEMPO', templateId: tpl.id, index: 0, tempo: '99' })).toBe(s);
    expect(reducer(s, { type: 'SET_TEMPLATE_TEMPO', templateId: tpl.id, index: 99, tempo: '3-1-1-0' })).toBe(s);
    const started = reducer(s, { type: 'START_WORKOUT', templateId: tpl.id, now: T0 });
    expect(started.active!.exercises[0].tempo).toBe('3-1-X-1');
    expect(started.active!.exercises[1].tempo).toBeUndefined();
    s = reducer(s, { type: 'SET_TEMPLATE_TEMPO', templateId: tpl.id, index: 0, tempo: null });
    expect('tempo' in s.templates[0].exercises[0]).toBe(false);
  });

  it('loads old data without tempo unchanged', () => {
    const old = { ...initialState(), history: [done('w1')] };
    const loaded = loadState(JSON.stringify(old))!;
    expect(loaded.history[0].exercises[0]).toEqual(old.history[0].exercises[0]);
    expect(loaded.templates).toEqual(old.templates);
  });

  it('keeps tempo through save and load', () => {
    const s = { ...initialState(), history: [done('w1', '3-1-1-0')] };
    expect(loadState(JSON.stringify(s))!.history[0].exercises[0].tempo).toBe('3-1-1-0');
  });

  it('adds a Tempo column to the CSV export, empty without tempo', () => {
    const lines = toCsv({ ...initialState(), history: [done('w2'), done('w1', '3-1-1-0')] }).split('\n');
    expect(lines[0].split(',').at(-1)).toBe('Tempo');
    expect(lines[1].split(',').at(-1)).toBe('3-1-1-0');
    expect(lines[2].split(',').at(-1)).toBe('');
  });

  it('appends "@ 3-1-1-0" to the exercise in the workout text', () => {
    const s = { ...initialState(), history: [done('w1', '3-1-1-0')] };
    expect(workoutAsText(s, 'w1')).toContain('Bænkpres: 80×5 @ 3-1-1-0');
  });
});

describe('metronome reps and filling them in (#562)', () => {
  it('counts whole reps done and names the phases in Danish', () => {
    expect(tempoRepsDone('3-1-1-0', 0)).toBe(0);
    expect(tempoRepsDone('3-1-1-0', 4_999)).toBe(0);
    expect(tempoRepsDone('3-1-1-0', 5_000)).toBe(1);
    expect(tempoRepsDone('3-1-1-0', 26_000)).toBe(5);
    expect(tempoRepsDone('nope', 26_000)).toBe(0);
    expect(TEMPO_PHASE_LABEL.ned).toBe('Ned');
  });

  it('picks the first unticked working set, else the first unticked set', () => {
    expect(tempoFillSetId([{ id: 'w', done: false, warmup: true }, { id: 'a', done: true }, { id: 'b', done: false }])).toBe('b');
    expect(tempoFillSetId([{ id: 'w', done: false, warmup: true }, { id: 'a', done: true }])).toBe('w');
    expect(tempoFillSetId([{ id: 'a', done: true }])).toBeNull();
  });

  it('fills the counted reps into the next unticked set, also when editing History', () => {
    let s = reducer(initialState(), { type: 'START_WORKOUT', now: T0 });
    s = reducer(s, { type: 'ADD_EXERCISES', exerciseIds: ['bench'] });
    const we = s.active!.exercises[0];
    s = reducer(s, { type: 'FILL_TEMPO_REPS', weId: we.id, reps: 5 });
    expect(s.active!.exercises[0].sets[0].reps).toBe('5');
    expect(reducer(s, { type: 'FILL_TEMPO_REPS', weId: we.id, reps: 0 })).toBe(s);

    let h: AppState = { ...initialState(), history: [done('w1')] };
    h = reducer(h, { type: 'EDIT_WORKOUT', workoutId: 'w1' });
    h = reducer(h, { type: 'ADD_SET', weId: 'w1-e', edit: true });
    h = reducer(h, { type: 'FILL_TEMPO_REPS', weId: 'w1-e', reps: 7, edit: true });
    expect(h.editing!.exercises[0].sets[0].reps).toBe('5');
    expect(h.editing!.exercises[0].sets[1].reps).toBe('7');
  });
});

describe('time under tension and tempo in History (#563)', () => {
  it('sums tempo × reps over done working sets per exercise', () => {
    const w: Workout = {
      ...done('w1', '3-1-1-0'),
      exercises: [
        {
          id: 'e1',
          exerciseId: 'bench',
          tempo: '3-1-1-0',
          sets: [
            { id: 'a', weight: '60', reps: '10', rpe: '', done: true, warmup: true },
            { id: 'b', weight: '80', reps: '8', rpe: '', done: true },
            { id: 'c', weight: '80', reps: '8', rpe: '', done: true },
            { id: 'd', weight: '80', reps: '8', rpe: '', done: false },
          ],
        },
        { id: 'e2', exerciseId: 'squat', sets: [{ id: 'x', weight: '100', reps: '5', rpe: '', done: true }] },
      ],
    };
    expect(workoutTimeUnderTension(w)).toEqual([{ weId: 'e1', exerciseId: 'bench', tempo: '3-1-1-0', seconds: 80 }]);
    expect(formatTimeUnderTension(160)).toBe('2:40');
    expect(formatTimeUnderTension(5)).toBe('0:05');
  });

  it('carries the tempo into the exercise history', () => {
    const h = exerciseHistory([done('w1', '3-1-1-0'), done('w2')], 'bench');
    expect(h.map((x) => x.tempo)).toEqual(['3-1-1-0', undefined]);
  });
});
