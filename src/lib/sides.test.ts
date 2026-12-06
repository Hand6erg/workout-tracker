import { describe, expect, it } from 'vitest';
import {
  estimate1RM,
  exerciseHistory,
  formatSet,
  initialState,
  isUnilateral,
  loadState,
  personalRecords,
  recordsBrokenBy,
  reducer,
  setVolume,
  sideBalance,
  sideBalanceText,
  weakSideFirstHint,
  sideReps,
  sideRepsPatch,
  toCsv,
  totalReps,
  withSideReps,
  workoutVolume,
} from './logic';
import type { AppState, SetEntry, Workout } from './types';

const DAY = 86_400_000;
const NOW = new Date('2026-11-29T10:00:00').getTime();

const set = (weight: string, reps: string, left?: string, right?: string, extra: Partial<SetEntry> = {}): SetEntry =>
  withSideReps({
    id: Math.random().toString(36).slice(2),
    weight,
    reps,
    rpe: '',
    done: true,
    ...(left !== undefined ? { repsLeft: left } : {}),
    ...(right !== undefined ? { repsRight: right } : {}),
    ...extra,
  });

function wk(id: string, startedAt: number, sets: SetEntry[], exerciseId = 'lunge'): Workout {
  return { id, name: 'Ben', startedAt, finishedAt: startedAt + 3_600_000, exercises: [{ id: `we-${id}`, exerciseId, sets }] };
}

const withHistory = (history: Workout[]): AppState => ({ ...initialState(), history });

describe('venstre og højre side (#395)', () => {
  it('et 10/8-sæt: volumen tæller begge sider, 1RM og rekorder bruger den svage side', () => {
    const s = set('20', '', '10', '8');
    expect(s.reps).toBe('8');
    expect(sideReps(s)).toEqual({ left: 10, right: 8 });
    expect(totalReps(s)).toBe(18);
    expect(setVolume(s)).toBe(360);
    expect(workoutVolume(wk('a', NOW, [s]))).toBe(360);
    expect(formatSet(s)).toBe('20 kg × 10/8 (V/H)');

    const state = withHistory([wk('a', NOW - DAY, [s])]);
    expect(exerciseHistory(state.history, 'lunge')[0]).toMatchObject({ volume: 360, best1RM: estimate1RM(20, 8) });
    const rec = personalRecords(state, 'lunge');
    expect(rec.best1RM?.value).toBe(estimate1RM(20, 8));
    expect(rec.repsAtWeight['20'].reps).toBe(8);
    // 9 reps på begge sider slår rekorden "flest reps ved 20 kg" – 12/8 gør ikke (svage side = 8)
    expect(recordsBrokenBy(state, 'lunge', set('20', '9'))).toContain('reps');
    expect(recordsBrokenBy(state, 'lunge', set('20', '', '12', '8'))).toEqual([]);
  });

  it('et sæt med kun én side udfyldt opfører sig som et almindeligt sæt', () => {
    const s = set('20', '', '10', '');
    expect(s.reps).toBe('10');
    expect(sideReps(s)).toBeNull();
    expect(totalReps(s)).toBe(10);
    expect(setVolume(s)).toBe(200);
    expect(formatSet(s)).toBe('20 kg × 10');
    const plain = set('20', '10');
    expect(setVolume(plain)).toBe(200);
    expect(formatSet(plain)).toBe('20 kg × 10');
  });

  it('UPDATE_SET holder reps i takt med V/H-felterne', () => {
    let s = reducer(initialState(), { type: 'START_WORKOUT', now: NOW });
    s = reducer(s, { type: 'ADD_EXERCISES', exerciseIds: ['lunge'] });
    const we = s.active!.exercises[0];
    const id = we.sets[0].id;
    s = reducer(s, { type: 'UPDATE_SET', weId: we.id, setId: id, patch: { weight: '20', repsLeft: '10' } });
    expect(s.active!.exercises[0].sets[0].reps).toBe('10');
    s = reducer(s, { type: 'UPDATE_SET', weId: we.id, setId: id, patch: { repsRight: '8' } });
    expect(s.active!.exercises[0].sets[0]).toMatchObject({ reps: '8', repsLeft: '10', repsRight: '8' });
    s = reducer(s, { type: 'UPDATE_SET', weId: we.id, setId: id, patch: { repsRight: '12' } });
    expect(s.active!.exercises[0].sets[0].reps).toBe('10');
  });

  it('V kopieres til H, indtil H er ændret for sig (#396)', () => {
    const base: SetEntry = { id: 'x', weight: '20', reps: '', rpe: '', done: false };
    expect(sideRepsPatch(base, 'left', '1')).toEqual({ repsLeft: '1', repsRight: '1' });
    const a = { ...base, repsLeft: '1', repsRight: '1' };
    expect(sideRepsPatch(a, 'left', '10')).toEqual({ repsLeft: '10', repsRight: '10' });
    const b = { ...base, repsLeft: '10', repsRight: '8' };
    expect(sideRepsPatch(b, 'left', '11')).toEqual({ repsLeft: '11', repsRight: '8' });
    expect(sideRepsPatch(b, 'right', '9')).toEqual({ repsLeft: '10', repsRight: '9' });
    // Et forslag har kun udfyldt reps → begge sider starter derfra
    const c = { ...base, reps: '8' };
    expect(sideRepsPatch(c, 'right', '6')).toEqual({ repsLeft: '8', repsRight: '6' });
    expect(sideRepsPatch(c, 'left', '9')).toEqual({ repsLeft: '9', repsRight: '9' });
  });

  it('ADD_SET tager V/H-reps med fra sidste sæt (#396)', () => {
    let s = reducer(initialState(), { type: 'START_WORKOUT', now: NOW });
    s = reducer(s, { type: 'ADD_EXERCISES', exerciseIds: ['lunge'] });
    const we = s.active!.exercises[0];
    const last = we.sets[we.sets.length - 1];
    s = reducer(s, { type: 'UPDATE_SET', weId: we.id, setId: last.id, patch: { weight: '20', repsLeft: '10', repsRight: '8' } });
    s = reducer(s, { type: 'ADD_SET', weId: we.id });
    const sets = s.active!.exercises[0].sets;
    expect(sets[sets.length - 1]).toMatchObject({ weight: '20', reps: '8', repsLeft: '10', repsRight: '8' });
  });

  it('gamle data uden unilateral/repsLeft/repsRight indlæses uændret, og Lunges er ensidet som standard', () => {
    const history = [wk('a', NOW - DAY, [{ id: 's1', weight: '20', reps: '10', rpe: '', done: true }], 'squat')];
    const old = JSON.parse(JSON.stringify({ ...initialState(), history }));
    for (const e of old.exercises) delete e.unilateral;
    const loaded = loadState(JSON.stringify(old));
    expect(loaded.history).toEqual(history);
    expect(isUnilateral(loaded, 'lunge')).toBe(true);
    expect(isUnilateral(loaded, 'squat')).toBe(false);
    expect(loaded.exercises.find((e) => e.id === 'squat')).not.toHaveProperty('unilateral');
  });

  it('slå "én side ad gangen" til og fra – fravalget huskes efter genindlæsning', () => {
    let s = initialState();
    s = reducer(s, { type: 'SET_EXERCISE_UNILATERAL', exerciseId: 'curl', on: true });
    expect(isUnilateral(s, 'curl')).toBe(true);
    expect(reducer(s, { type: 'SET_EXERCISE_UNILATERAL', exerciseId: 'curl', on: true })).toBe(s);
    s = reducer(s, { type: 'SET_EXERCISE_UNILATERAL', exerciseId: 'lunge', on: false });
    expect(isUnilateral(s, 'lunge')).toBe(false);
    expect(isUnilateral(loadState(JSON.stringify(s)), 'lunge')).toBe(false);
    expect(isUnilateral(loadState(JSON.stringify(s)), 'curl')).toBe(true);
    expect(reducer(s, { type: 'SET_EXERCISE_UNILATERAL', exerciseId: 'nope', on: true })).toBe(s);
  });

  it('V/H-reps kommer med i backup og CSV', () => {
    const state = withHistory([wk('a', NOW - DAY, [set('20', '', '10', '8')])]);
    expect(loadState(JSON.stringify(state)).history[0].exercises[0].sets[0]).toMatchObject({ repsLeft: '10', repsRight: '8' });
    const lines = toCsv(state).split('\n');
    expect(lines[0].split(',').slice(-4, -2)).toEqual(['Reps V', 'Reps H']);
    expect(lines[1]).toMatch(/,Lunges,1,20,8,.*,10,8,,$/);
  });

  it('sideBalance: højre 8 % svagere, lige stærke og ingen data', () => {
    const weak = [wk('a', NOW - 3 * DAY, [set('20', '', '25', '23'), set('20', '', '25', '23')])];
    expect(sideBalance(weak, 'lunge', NOW)).toEqual({ left: 50, right: 46, weaker: 'right', pct: 8 });
    const even = [wk('a', NOW - DAY, [set('20', '', '10', '10'), set('20', '', '10', '10'), set('20', '', '10', '9')])];
    expect(sideBalance(even, 'lunge', NOW)).toEqual({ left: 30, right: 29, weaker: null, pct: 3 });
    expect(sideBalance([wk('a', NOW - DAY, [set('20', '', '10', '10')])], 'lunge', NOW)).toEqual({ left: 10, right: 10, weaker: null, pct: 0 });
    // Ingen data: ingen V/H-sæt, for gamle sæt, opvarmning eller en anden øvelse
    expect(sideBalance([], 'lunge', NOW)).toBeNull();
    expect(sideBalance([wk('a', NOW - DAY, [set('20', '10')])], 'lunge', NOW)).toBeNull();
    expect(sideBalance([wk('a', NOW - 40 * DAY, [set('20', '', '10', '5')])], 'lunge', NOW)).toBeNull();
    expect(sideBalance([wk('a', NOW - DAY, [set('20', '', '10', '5', { warmup: true })])], 'lunge', NOW)).toBeNull();
    expect(sideBalance([wk('a', NOW - DAY, [set('20', '', '10', '5')], 'squat')], 'lunge', NOW)).toBeNull();
    expect(sideBalance([wk('a', NOW - DAY, [set('20', '', '6', '10')])], 'lunge', NOW)).toMatchObject({ weaker: 'left', pct: 40 });
  });

  it('balance-tekst og "start med den svage side" (#397)', () => {
    expect(sideBalanceText(null)).toBeNull();
    expect(weakSideFirstHint(null)).toBeNull();
    const even = { left: 20, right: 20, weaker: null, pct: 0 } as const;
    expect(sideBalanceText(even)).toBe('Begge sider lige stærke ✓');
    expect(weakSideFirstHint(even)).toBeNull();
    const right = { left: 20, right: 16, weaker: 'right', pct: 20 } as const;
    expect(sideBalanceText(right)).toBe('Højre side 20 % svagere de sidste 4 uger');
    expect(weakSideFirstHint(right)).toBe('Start med højre side');
    const left = { left: 16, right: 20, weaker: 'left', pct: 20 } as const;
    expect(sideBalanceText(left)).toBe('Venstre side 20 % svagere de sidste 4 uger');
    expect(weakSideFirstHint(left)).toBe('Start med venstre side');
  });
});
