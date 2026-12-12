// Log a past workout (#637): defaults for a workout added afterwards in the editor.

import type { Workout } from '../types';

/** Default length of a past workout in minutes (#637) */
export const PAST_DEFAULT_MINUTES = 60;

/** Default start for a past workout: yesterday at the start of the current hour (#637) */
export function defaultPastStart(now: number): number {
  const d = new Date(now);
  d.setDate(d.getDate() - 1);
  d.setMinutes(0, 0, 0);
  return d.getTime();
}

/** Is the draft in the editor a new past workout that is not in History yet? (#637) */
export function isPastDraft(w: Workout | null | undefined): boolean {
  return w?.pastDraft === true;
}

/** Error text when a new past workout can't be saved because no set is filled (#637) */
export const PAST_EMPTY_ERROR = 'Udfyld mindst ét sæt for at gemme træningen.';

const MONTHS_SHORT = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];

/** Confirmation after saving a past workout (#638), e.g. "Træning tilføjet 29. nov" */
export function pastAddedText(startedAt: number): string {
  const d = new Date(startedAt);
  return `Træning tilføjet ${d.getDate()}. ${MONTHS_SHORT[d.getMonth()]}`;
}

/** Can an empty calendar day get a past workout? Only days before today (#639) */
export function canAddPastOnDay(dayStart: number, now: number): boolean {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  return dayStart < today.getTime();
}

/** Start time for a past workout on a chosen calendar day: that day at the current hour (#639) */
export function pastStartOnDay(dayStart: number, now: number): number {
  const d = new Date(dayStart);
  d.setHours(new Date(now).getHours(), 0, 0, 0);
  return d.getTime();
}
