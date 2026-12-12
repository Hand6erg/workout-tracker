// Set notes (#644): a short note on a single set, with one-tap quick notes.

import type { SetEntry } from '../types';

/** Max length of a set note (#644) */
export const SET_NOTE_MAX = 80;

/** One-tap notes for a set (#644) */
export const QUICK_SET_NOTES = ['Fik hjælp', 'Dårlig form', 'Smerte', 'Grebet gled'] as const;

/** Trimmed note, cut to 80 characters; empty → undefined (no note) */
export function cleanSetNote(note: unknown): string | undefined {
  if (typeof note !== 'string') return undefined;
  const t = note.replace(/\s+/g, ' ').trim().slice(0, SET_NOTE_MAX).trim();
  return t || undefined;
}

/** The set with the new note, or without a note when the text is empty */
export function withSetNote(s: SetEntry, note: string): SetEntry {
  const clean = cleanSetNote(note);
  if ((s.note ?? undefined) === clean) return s;
  const { note: _old, ...rest } = s;
  return clean ? { ...rest, note: clean } : rest;
}

/**
 * Toggles a quick note in a set note (#644): adds it (after any existing text, separated by ", ")
 * or removes it again if it is already there. Returns the new note text ('' = no note).
 */
export function toggleQuickSetNote(current: string | undefined, quick: string): string {
  const parts = (current ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  const has = parts.some((p) => p.toLowerCase() === quick.toLowerCase());
  const next = has ? parts.filter((p) => p.toLowerCase() !== quick.toLowerCase()) : [...parts, quick];
  return cleanSetNote(next.join(', ')) ?? '';
}

/** Note after a set in the text version of a workout: " – fik hjælp" (#644) */
export function setNoteSuffix(note: string | undefined): string {
  const clean = cleanSetNote(note);
  if (!clean) return '';
  return ` – ${clean.charAt(0).toLowerCase()}${clean.slice(1)}`;
}

/** "💬 Fik hjælp" for History and the exercise page (#646); '' when the set has no note */
export function setNoteLabel(note: string | undefined): string {
  const clean = cleanSetNote(note);
  return clean ? `💬 ${clean}` : '';
}
