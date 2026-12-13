import { describe, expect, it } from 'vitest';
import { QUICK_SET_NOTES, SET_NOTE_MAX, cleanSetNote, initialState, loadState, reducer, setNoteLabel, toggleQuickSetNote, workoutAsText } from './logic';
import type { AppState, Workout } from './types';

const T0 = new Date(2026, 11, 8, 17).getTime();

/** Active workout with bench: two filled sets */
function active(): AppState {
  let s = reducer(initialState(), { type: 'START_WORKOUT', now: T0 });
  s = reducer(s, { type: 'ADD_EXERCISES', exerciseIds: ['bench'] });
  const weId = s.active!.exercises[0].id;
  s = reducer(s, { type: 'ADD_SET', weId });
  for (const set of s.active!.exercises[0].sets) {
    s = reducer(s, { type: 'UPDATE_SET', weId, setId: set.id, patch: { weight: '80', reps: '8' } });
    s = reducer(s, { type: 'TOGGLE_SET', weId, setId: set.id, now: T0 + 60_000 });
  }
  return s;
}
const ids = (s: AppState, w: Workout | null = s.active) => ({ weId: w!.exercises[0].id, first: w!.exercises[0].sets[0].id, second: w!.exercises[0].sets[1].id });

describe('set notes (#644)', () => {
  it('sets, trims, cuts to 80 characters and clears a note on one set only', () => {
    let s = active();
    const { weId, first, second } = ids(s);
    s = reducer(s, { type: 'SET_SET_NOTE', weId, setId: first, note: '  Fik   hjælp på sidste rep  ' });
    expect(s.active!.exercises[0].sets[0].note).toBe('Fik hjælp på sidste rep');
    expect(s.active!.exercises[0].sets[1].note).toBeUndefined();
    const second0 = s.active!.exercises[0].sets[1];

    s = reducer(s, { type: 'SET_SET_NOTE', weId, setId: first, note: 'x'.repeat(200) });
    expect(s.active!.exercises[0].sets[0].note).toHaveLength(SET_NOTE_MAX);
    expect(s.active!.exercises[0].sets[1]).toBe(second0);

    s = reducer(s, { type: 'SET_SET_NOTE', weId, setId: first, note: '   ' });
    expect('note' in s.active!.exercises[0].sets[0]).toBe(false);
    expect(s.active!.exercises[0].sets[0].weight).toBe('80');
    // Same note again = no change
    expect(reducer(s, { type: 'SET_SET_NOTE', weId, setId: second, note: '' })).toBe(s);
    expect(cleanSetNote(42)).toBeUndefined();
  });

  it('keeps the note on the finished workout in History, and works when editing it', () => {
    let s = active();
    const { weId, second } = ids(s);
    s = reducer(s, { type: 'SET_SET_NOTE', weId, setId: second, note: 'Smerte' });
    s = reducer(s, { type: 'FINISH_WORKOUT', now: T0 + 3_600_000 });
    expect(s.active).toBeNull();
    expect(s.history[0].exercises[0].sets[1].note).toBe('Smerte');

    s = reducer(s, { type: 'EDIT_WORKOUT', workoutId: s.history[0].id });
    const e = ids(s, s.editing);
    s = reducer(s, { type: 'SET_SET_NOTE', weId: e.weId, setId: e.first, note: 'Grebet gled', edit: true });
    expect(s.editing!.exercises[0].sets[0].note).toBe('Grebet gled');
    s = reducer(s, { type: 'SAVE_EDIT' });
    expect(s.history[0].exercises[0].sets.map((x) => x.note)).toEqual(['Grebet gled', 'Smerte']);

    // Survives backup/restore (the saved JSON)
    const loaded = loadState(JSON.stringify(s));
    expect(loaded.history[0].exercises[0].sets.map((x) => x.note)).toEqual(['Grebet gled', 'Smerte']);
  });

  it('tapping a quick note twice removes it again, and quick notes combine', () => {
    expect(QUICK_SET_NOTES).toEqual(['Fik hjælp', 'Dårlig form', 'Smerte', 'Grebet gled']);
    const once = toggleQuickSetNote(undefined, 'Fik hjælp');
    expect(once).toBe('Fik hjælp');
    expect(toggleQuickSetNote(once, 'Fik hjælp')).toBe('');
    const two = toggleQuickSetNote(once, 'Smerte');
    expect(two).toBe('Fik hjælp, Smerte');
    expect(toggleQuickSetNote(two, 'fik hjælp')).toBe('Smerte');
    expect(toggleQuickSetNote('Ondt i albuen', 'Smerte')).toBe('Ondt i albuen, Smerte');
  });

  it('shows the note after the set in the text version, and old data without notes loads', () => {
    let s = active();
    const { weId, first } = ids(s);
    s = reducer(s, { type: 'SET_SET_NOTE', weId, setId: first, note: 'Fik hjælp' });
    s = reducer(s, { type: 'FINISH_WORKOUT', now: T0 + 3_600_000 });
    const text = workoutAsText(s, s.history[0].id)!;
    expect(text).toContain('80×8 – fik hjælp');
    expect(text).toContain('80×8');

    // Old data: sets without a note field load unchanged
    const old = { ...initialState(), history: [{ id: 'w', name: 'Gammel', startedAt: T0, finishedAt: T0 + 3_600_000, exercises: [{ id: 'e', exerciseId: 'bench', sets: [{ id: 's', weight: '60', reps: '5', rpe: '', done: true }] }] }] };
    const loaded = loadState(JSON.stringify(old));
    expect(loaded.history[0].exercises[0].sets[0]).toEqual({ id: 's', weight: '60', reps: '5', rpe: '', done: true });
    expect(workoutAsText(loaded, 'w')).toContain('60×5');
    expect(workoutAsText(loaded, 'w')).toMatch(/^Bænkpres: 60×5$/m);
  });
});

describe('setNoteLabel (#646)', () => {
  it('shows the note with a speech bubble', () => {
    expect(setNoteLabel('Fik hjælp')).toBe('💬 Fik hjælp');
    expect(setNoteLabel('  grebet   gled ')).toBe('💬 grebet gled');
  });
  it('is empty without a note', () => {
    expect(setNoteLabel(undefined)).toBe('');
    expect(setNoteLabel('   ')).toBe('');
  });
});
