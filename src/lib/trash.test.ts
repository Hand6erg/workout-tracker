import { describe, expect, it } from 'vitest';
import { DAY_MS, TRASH_DAYS, checkBackup, trashUndoHint, initialState, lastDeletion, loadState, reducer, trackedReducer, trashItemText, trashNewestFirst, trashOf, type Action } from './logic';
import type { AppState } from './types';

const T0 = new Date(2026, 11, 8, 17).getTime();

/** One finished workout (bench 60 × 5) and a body measurement */
function withData(): AppState {
  let s = reducer(initialState(), { type: 'START_WORKOUT', now: T0 });
  s = reducer(s, { type: 'ADD_EXERCISES', exerciseIds: ['bench'] });
  const we = s.active!.exercises[0];
  s = reducer(s, { type: 'UPDATE_SET', weId: we.id, setId: we.sets[0].id, patch: { weight: '60', reps: '5' } });
  s = reducer(s, { type: 'TOGGLE_SET', weId: we.id, setId: we.sets[0].id, now: T0 + 60_000 });
  s = reducer(s, { type: 'FINISH_WORKOUT', now: T0 + 30 * 60_000 });
  return reducer(s, { type: 'ADD_MEASUREMENT', id: 'm1', date: T0, weight: 80 });
}

const run = (s: AppState, a: Action, at: number) => trackedReducer(s, { ...a, at });

describe('trash bin (#658)', () => {
  it('a deleted workout goes into the trash and comes back unchanged with "restore"', () => {
    const s = withData();
    const w = s.history[0];
    const del = run(s, { type: 'DELETE_WORKOUT', workoutId: w.id }, T0 + DAY_MS);
    expect(del.history).toHaveLength(0);
    expect(trashOf(del)).toEqual([{ id: w.id, kind: 'workout', deletedAt: T0 + DAY_MS, workout: w }]);
    expect(del.deleted[w.id]).toBe(T0 + DAY_MS);
    const back = run(del, { type: 'RESTORE_FROM_TRASH', id: w.id }, T0 + 2 * DAY_MS);
    expect(back.history).toEqual([w]);
    expect(trashOf(back)).toEqual([]);
    expect(w.id in back.deleted).toBe(false);
  });

  it('templates go back at their old place, measurements back into the log', () => {
    const s = withData();
    const second = s.templates[1];
    const del = run(run(s, { type: 'DELETE_TEMPLATE', templateId: second.id }, T0), { type: 'DELETE_MEASUREMENT', id: 'm1' }, T0 + 1);
    expect(del.templates.some((t) => t.id === second.id)).toBe(false);
    expect(del.bodyLog).toHaveLength(0);
    expect(trashOf(del).map((t) => t.kind)).toEqual(['measurement', 'template']);
    let back = run(del, { type: 'RESTORE_FROM_TRASH', id: second.id }, T0 + 2);
    back = run(back, { type: 'RESTORE_FROM_TRASH', id: 'm1' }, T0 + 3);
    // The restored template only gains a sync timestamp
    const plain = (ts: AppState['templates']) => ts.map(({ updatedAt: _u, ...t }) => t);
    expect(plain(back.templates)).toEqual(plain(s.templates));
    expect(back.bodyLog).toEqual(s.bodyLog);
    expect(back.deleted).toEqual({});
  });

  it('"delete for good" removes one item; the tombstone stays', () => {
    const s = withData();
    const w = s.history[0];
    let del = run(s, { type: 'DELETE_WORKOUT', workoutId: w.id }, T0);
    del = run(del, { type: 'DELETE_MEASUREMENT', id: 'm1' }, T0);
    const gone = run(del, { type: 'DELETE_FROM_TRASH', id: w.id }, T0 + 5);
    expect(trashOf(gone).map((t) => t.id)).toEqual(['m1']);
    expect(gone.history).toHaveLength(0);
    expect(w.id in gone.deleted).toBe(true);
  });

  it('items older than 30 days are purged on load and when the trash changes', () => {
    const s = withData();
    const w = s.history[0];
    const del = run(s, { type: 'DELETE_WORKOUT', workoutId: w.id }, T0);
    const raw = JSON.stringify(del);
    expect(trashOf(loadState(raw, T0 + TRASH_DAYS * DAY_MS))).toHaveLength(1);
    expect(trashOf(loadState(raw, T0 + (TRASH_DAYS + 1) * DAY_MS))).toEqual([]);
    const later = run(del, { type: 'DELETE_MEASUREMENT', id: 'm1' }, T0 + (TRASH_DAYS + 1) * DAY_MS);
    expect(trashOf(later).map((t) => t.id)).toEqual(['m1']);
  });

  it('old data without a trash list loads, and broken items are dropped', () => {
    const old = JSON.parse(JSON.stringify(withData()));
    delete old.trash;
    const loaded = loadState(JSON.stringify(old));
    expect(loaded.trash).toBeUndefined();
    expect(loaded.history).toHaveLength(1);
    const broken = { ...old, trash: [{ id: 'x', kind: 'workout', deletedAt: T0 }, 'nope', { id: 'm1', kind: 'measurement', deletedAt: T0, measurement: { id: 'm1', date: T0, weight: 80 } }] };
    expect(trashOf(loadState(JSON.stringify(broken), T0)).map((t) => t.id)).toEqual(['m1']);
  });

  it('undoing a delete also takes the item out of the trash', () => {
    const s = withData();
    const a: Action = { type: 'DELETE_WORKOUT', workoutId: s.history[0].id };
    const del = run(s, a, T0);
    const d = lastDeletion(s, a, reducer(s, a))!;
    const undone = run(del, { type: 'UNDO_DELETE', deletion: d }, T0 + 1);
    expect(undone.history).toEqual(s.history);
    expect(trashOf(undone)).toEqual([]);
  });

  it('sync merges and imports leave the trash alone', () => {
    const s = withData();
    const imported = trackedReducer(s, { type: 'IMPORT_STATE', state: { ...s, history: [] }, at: T0 });
    expect(imported.trash).toBeUndefined();
  });
});

describe('trash list text (#659)', () => {
  it('names each row and says how long ago it was deleted, newest first', () => {
    let s = withData();
    const w = s.history[0];
    s = run(s, { type: 'DELETE_WORKOUT', workoutId: w.id }, T0);
    s = run(s, { type: 'DELETE_MEASUREMENT', id: 'm1' }, T0 + 3 * DAY_MS);
    const list = trashNewestFirst(s);
    expect(list.map((t) => t.kind)).toEqual(['measurement', 'workout']);
    expect(trashItemText(list[1], T0 + 3 * DAY_MS)).toBe(`${w.name} · slettet for 3 dage siden`);
    expect(trashItemText(list[0], T0 + 3 * DAY_MS)).toMatch(/· slettet i dag$/);
  });
});

describe('empty trash and backups (#660)', () => {
  it('"EMPTY_TRASH" removes every item', () => {
    let s = withData();
    s = run(s, { type: 'DELETE_WORKOUT', workoutId: s.history[0].id }, T0);
    s = run(s, { type: 'DELETE_MEASUREMENT', id: 'm1' }, T0);
    expect(trashOf(s)).toHaveLength(2);
    const empty = run(s, { type: 'EMPTY_TRASH' }, T0);
    expect(trashOf(empty)).toEqual([]);
    expect(run(empty, { type: 'EMPTY_TRASH' }, T0).trash).toEqual([]);
  });

  it('the undo bar hint only shows for things that go into the trash', () => {
    expect(trashUndoHint('workout')).toBe(`Ligger i papirkurven i ${TRASH_DAYS} dage`);
    expect(trashUndoHint('template')).not.toBeNull();
    expect(trashUndoHint('measurement')).not.toBeNull();
    expect(trashUndoHint('set')).toBeNull();
    expect(trashUndoHint('cancelled')).toBeNull();
  });

  it('a backup keeps the trash, and an old backup without it still loads', () => {
    let s = withData();
    s = run(s, { type: 'DELETE_WORKOUT', workoutId: s.history[0].id }, T0);
    const back = checkBackup(JSON.stringify(s));
    expect(back.ok && back.state.trash).toEqual(s.trash);
    const { trash: _t, ...old } = withData();
    const oldBack = checkBackup(JSON.stringify(old));
    expect(oldBack.ok).toBe(true);
    expect(oldBack.ok && oldBack.state.history).toHaveLength(1);
    expect(oldBack.ok && trashOf(oldBack.state)).toEqual([]);
  });
});
