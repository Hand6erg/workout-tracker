// Break periods shown in Profile and on the streak card (#431).

import type { AppState, BreakKind, TrainingBreak } from '../types';
import { DAY_MS, isBreakWeek, startOfDay, startOfWeek } from './calendar';
import { MONTHS_DA } from './summary';

export const BREAK_INFO: Record<BreakKind, { icon: string; name: string }> = {
  ferie: { icon: '🏖️', name: 'Ferie' },
  syg: { icon: '🤒', name: 'Syg' },
  pause: { icon: '💤', name: 'Pause' },
};

/** Dato-feltets værdi ("2026-07-03") for et tidspunkt, i lokal tid */
export function dateInputValue(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Midnat (lokal tid) for en dato-feltværdi – null hvis den ikke er gyldig */
export function parseDateInput(v: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getMonth() === Number(m[2]) - 1 ? d.getTime() : null;
}

/** Standardværdier i "Tilføj pause": i dag → 7 dage frem */
export function defaultBreakRange(now: number): { from: string; to: string } {
  const from = startOfDay(now);
  return { from: dateInputValue(from), to: dateInputValue(startOfDay(from + 7 * DAY_MS + DAY_MS / 2)) };
}

/** Fejltekst for "Fra"/"Til" i formularen – null når pausen kan gemmes */
export function breakFormError(from: string, to: string): string | null {
  const f = parseDateInput(from);
  const t = parseDateInput(to);
  if (f === null || t === null) return 'Vælg både fra- og til-dato';
  if (t < f) return '"Til" skal være samme dag som "Fra" eller senere';
  return null;
}

const shortMonth = (d: Date) => MONTHS_DA[d.getMonth()].slice(0, 3);

/** "3.–16. jul", "28. jun – 4. jul", "5. jul" eller "28. dec 2026 – 3. jan 2027" */
export function breakRangeText(from: number, to: number): string {
  const a = new Date(from);
  const b = new Date(to);
  if (a.getFullYear() !== b.getFullYear())
    return `${a.getDate()}. ${shortMonth(a)} ${a.getFullYear()} – ${b.getDate()}. ${shortMonth(b)} ${b.getFullYear()}`;
  if (a.getMonth() !== b.getMonth()) return `${a.getDate()}. ${shortMonth(a)} – ${b.getDate()}. ${shortMonth(b)}`;
  if (a.getDate() === b.getDate()) return `${a.getDate()}. ${shortMonth(a)}`;
  return `${a.getDate()}.–${b.getDate()}. ${shortMonth(b)}`;
}

/** "🏖️ Ferie · 3.–16. jul" */
export function breakText(b: TrainingBreak): string {
  const info = BREAK_INFO[b.kind];
  return `${info.icon} ${info.name} · ${breakRangeText(b.from, b.to)}`;
}

/** Pauserne med den nyeste først */
export function breaksNewestFirst(state: Pick<AppState, 'breaks'>): TrainingBreak[] {
  return [...(state.breaks ?? [])].sort((a, b) => b.from - a.from);
}

/** Pausen, der gør ugen med `now` til en pauseuge – null hvis denne uge ikke er en pauseuge */
export function currentBreakWeek(state: Pick<AppState, 'breaks'>, now: number): TrainingBreak | null {
  const ws = startOfWeek(now);
  if (!isBreakWeek(state, ws)) return null;
  const we = ws + 7 * DAY_MS;
  const inWeek = (state.breaks ?? []).filter((b) => b.from < we && b.to >= ws);
  const t = startOfDay(now);
  return inWeek.find((b) => t >= b.from && t <= b.to) ?? inWeek[0] ?? null;
}

/** "inkl. 1 pauseuge" / "inkl. 2 pauseuger" – tom når stimen ikke gik gennem pauser */
export function breakWeeksNote(breakWeeks: number): string {
  if (breakWeeks <= 0) return '';
  return `inkl. ${breakWeeks} ${breakWeeks === 1 ? 'pauseuge' : 'pauseuger'}`;
}

/* ---------- Pausedage i kalenderen (#432) ---------- */

/** Pausen, der dækker dagen med `t` – null hvis dagen ikke ligger i en pause */
export function breakOnDay(state: Pick<AppState, 'breaks'>, t: number): TrainingBreak | null {
  const d = startOfDay(t);
  return (state.breaks ?? []).find((b) => d >= b.from && d <= b.to) ?? null;
}

/** "🏖️ Ferie 3.–16. jul" – linjen, der vises ved tryk på en pausedag */
export function breakDayLine(b: TrainingBreak): string {
  const info = BREAK_INFO[b.kind];
  return `${info.icon} ${info.name} ${breakRangeText(b.from, b.to)}`;
}
