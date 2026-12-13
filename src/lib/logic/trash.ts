// Trash bin (#658): deleted workouts, templates and body measurements are kept for 30 days and can be restored.

import type { AppState, BodyMeasurement, Template, TrashItem, Workout } from '../types';
import { DAY_MS } from './calendar';
import { daysAgoText } from './stats';

/** How long a deleted item stays in the trash */
export const TRASH_DAYS = 30;

/** The trash list (old data has none) */
export function trashOf(state: Pick<AppState, 'trash'>): TrashItem[] {
  return state.trash ?? [];
}

/** Removes items deleted more than 30 days before `now`. Returns the same list when nothing expired. */
export function purgeTrash(trash: TrashItem[], now: number): TrashItem[] {
  const keep = trash.filter((t) => now - t.deletedAt <= TRASH_DAYS * DAY_MS);
  return keep.length === trash.length ? trash : keep;
}

/** State with expired trash removed (same object when nothing changed) */
export function withPurgedTrash(state: AppState, now: number): AppState {
  if (!state.trash) return state;
  const trash = purgeTrash(state.trash, now);
  return trash === state.trash ? state : { ...state, trash };
}

/**
 * Puts what a delete action removed (prev → next) into the trash, stamped with `now`, and purges old items.
 * Only DELETE_WORKOUT, DELETE_TEMPLATE and DELETE_MEASUREMENT fill the trash.
 */
export function trashDeleted(prev: AppState, action: { type: string; workoutId?: string; templateId?: string; id?: string }, next: AppState, now: number): AppState {
  if (prev === next) return next;
  let item: TrashItem | null = null;
  if (action.type === 'DELETE_WORKOUT') {
    const workout = prev.history.find((w) => w.id === action.workoutId);
    if (workout && !next.history.some((w) => w.id === workout.id)) item = { id: workout.id, kind: 'workout', deletedAt: now, workout };
  } else if (action.type === 'DELETE_TEMPLATE') {
    const index = prev.templates.findIndex((t) => t.id === action.templateId);
    const template = prev.templates[index];
    if (template && !next.templates.some((t) => t.id === template.id)) item = { id: template.id, kind: 'template', deletedAt: now, index, template };
  } else if (action.type === 'DELETE_MEASUREMENT') {
    const measurement = prev.bodyLog.find((m) => m.id === action.id);
    if (measurement && !next.bodyLog.some((m) => m.id === measurement.id)) item = { id: measurement.id, kind: 'measurement', deletedAt: now, measurement };
  }
  if (!item) return next;
  const rest = trashOf(next).filter((t) => t.id !== item.id);
  return { ...next, trash: purgeTrash([item, ...rest], now) };
}

/** Drops one item from the trash (same state when it isn't there) */
export function dropFromTrash(state: AppState, id: string): AppState {
  if (!trashOf(state).some((t) => t.id === id)) return state;
  return { ...state, trash: trashOf(state).filter((t) => t.id !== id) };
}

function unbury(state: AppState, id: string): AppState {
  if (!(id in (state.deleted ?? {}))) return state;
  const { [id]: _gone, ...deleted } = state.deleted;
  return { ...state, deleted };
}

/** Puts an item from the trash back exactly as it was and clears its sync tombstone so it syncs back */
export function restoreFromTrash(state: AppState, id: string): AppState {
  const item = trashOf(state).find((t) => t.id === id);
  if (!item) return state;
  let s = dropFromTrash(state, id);
  if (item.kind === 'workout') {
    if (!s.history.some((w) => w.id === id)) s = { ...s, history: [...s.history, item.workout].sort((a, b) => b.startedAt - a.startedAt) };
  } else if (item.kind === 'template') {
    if (!s.templates.some((t) => t.id === id)) {
      const i = Math.max(0, Math.min(item.index, s.templates.length));
      s = { ...s, templates: [...s.templates.slice(0, i), item.template, ...s.templates.slice(i)] };
    }
  } else if (!s.bodyLog.some((m) => m.id === id)) {
    s = { ...s, bodyLog: [...s.bodyLog, item.measurement].sort((a, b) => b.date - a.date) };
  }
  return unbury(s, id);
}

/** Reads a saved trash list, dropping broken items (old data without a trash list gives undefined) */
export function cleanTrash(v: unknown): TrashItem[] | undefined {
  if (!Array.isArray(v)) return undefined;
  return v.filter((t): t is TrashItem => {
    if (!t || typeof t !== 'object') return false;
    const x = t as Record<string, unknown>;
    if (typeof x.id !== 'string' || typeof x.deletedAt !== 'number' || !Number.isFinite(x.deletedAt)) return false;
    const has = (k: string) => !!x[k] && typeof x[k] === 'object' && (x[k] as { id?: unknown }).id === x.id;
    if (x.kind === 'workout') return has('workout') && Array.isArray((x.workout as Workout).exercises);
    if (x.kind === 'template') return has('template') && Array.isArray((x.template as Template).exercises) && typeof x.index === 'number';
    if (x.kind === 'measurement') return has('measurement') && typeof (x.measurement as BodyMeasurement).date === 'number';
    return false;
  });
}

/** Kind label for a trash row (#659) */
export const TRASH_KIND_LABEL: Record<TrashItem['kind'], string> = { workout: 'Træning', template: 'Skabelon', measurement: 'Kropsmål' };

/** Name shown for a trash row (#659): the workout or template name, or the measurement date */
export function trashItemName(item: TrashItem): string {
  if (item.kind === 'workout') return item.workout.name || 'Træning';
  if (item.kind === 'template') return item.template.name || 'Skabelon';
  return new Date(item.measurement.date).toLocaleDateString('da-DK', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "Push · slettet for 3 dage siden" (#659) */
export function trashItemText(item: TrashItem, now: number): string {
  return `${trashItemName(item)} · slettet ${daysAgoText(item.deletedAt, now)}`;
}

/** The trash newest first (#659) */
export function trashNewestFirst(state: Pick<AppState, 'trash'>): TrashItem[] {
  return [...trashOf(state)].sort((a, b) => b.deletedAt - a.deletedAt);
}

/** Empties the whole trash (#660). Same state when it is already empty. */
export function emptyTrash(state: AppState): AppState {
  return trashOf(state).length === 0 ? state : { ...state, trash: [] };
}

/** Hint in the undo bar after a delete that went into the trash (#660), otherwise null */
export function trashUndoHint(kind: string): string | null {
  return kind === 'workout' || kind === 'template' || kind === 'measurement' ? `Ligger i papirkurven i ${TRASH_DAYS} dage` : null;
}
