import type { Workout } from '../types';
import { isTimedSet, isWorkSet, totalReps } from './core';

// Tempo training 1/3 (#561): a lifting tempo like "3-1-1-0" on an exercise and the metronome timing for it.
// The four numbers are seconds: lowering – pause at the bottom – lifting – pause at the top. "X" = explosive (0 s).

/** Fasernes navne i metronomen, i rækkefølge */
export type TempoPhase = 'ned' | 'bund' | 'op' | 'top';
export const TEMPO_PHASES: TempoPhase[] = ['ned', 'bund', 'op', 'top'];
/** Længste tilladte fase i sekunder */
export const TEMPO_MAX_PHASE = 10;

/**
 * Læser et tempo: "3-1-1-0", "3110", "3 1 1 0", "3-1-X-1" eller "3-1-1" (top = 0).
 * Giver den pæne form ("3-1-X-1") eller null, hvis teksten ikke er et tempo.
 */
export function parseTempo(text: unknown): string | null {
  if (typeof text !== 'string') return null;
  const t = text.trim().toUpperCase();
  if (!t) return null;
  let parts: string[];
  if (/^[0-9X]{3,4}$/.test(t)) parts = t.split('');
  else parts = t.split(/\s*[-–/., ]\s*/);
  if (parts.length === 3) parts.push('0');
  if (parts.length !== 4) return null;
  const out: string[] = [];
  for (const p of parts) {
    if (p === 'X') out.push('X');
    else if (/^\d{1,2}$/.test(p) && Number(p) <= TEMPO_MAX_PHASE) out.push(String(Number(p)));
    else return null;
  }
  // Et tempo uden en eneste sekund giver ingen mening
  if (tempoSeconds(out.join('-')).every((s) => s === 0)) return null;
  return out.join('-');
}

/** Sekunder pr. fase; "X" = 0. Ugyldigt tempo → [0, 0, 0, 0]. */
export function tempoSeconds(tempo: string): [number, number, number, number] {
  const parts = tempo.split('-');
  if (parts.length !== 4) return [0, 0, 0, 0];
  const n = parts.map((p) => (p === 'X' ? 0 : Number(p) || 0));
  return [n[0], n[1], n[2], n[3]];
}

/** "3-1-1-0" til visning – tom tekst uden (gyldigt) tempo */
export function formatTempo(tempo: string | null | undefined): string {
  return (tempo && parseTempo(tempo)) || '';
}

/** "@ 3-1-1-0" efter sæt eller øvelse – tom tekst uden tempo */
export function tempoSuffix(tempo: string | null | undefined): string {
  const t = formatTempo(tempo);
  return t ? ` @ ${t}` : '';
}

/** Tid under belastning i sekunder for et sæt: tempoets sum × reps */
export function timeUnderTension(tempo: string, reps: number): number {
  const t = parseTempo(tempo);
  if (!t || !(reps > 0)) return 0;
  return tempoSeconds(t).reduce((a, b) => a + b, 0) * Math.floor(reps);
}

/** Tempoet som felt til at sprede ind i en øvelse eller skabelonlinje – tomt objekt uden tempo */
export function tempoOf(e: { tempo?: unknown }): { tempo?: string } {
  const t = parseTempo(e.tempo);
  return t ? { tempo: t } : {};
}

/** Sæt eller fjern (null/tom) tempoet på en øvelse. Ugyldigt tempo → samme objekt (ignoreres). */
export function withTempo<T extends { tempo?: string }>(e: T, tempo: string | null): T {
  if (tempo === null || tempo.trim() === '') {
    if (e.tempo === undefined) return e;
    const { tempo: _old, ...rest } = e;
    return rest as T;
  }
  const t = parseTempo(tempo);
  if (!t || t === e.tempo) return e;
  return { ...e, tempo: t };
}

export interface TempoMoment {
  /** Rep nummer (1, 2, 3 …) */
  rep: number;
  phase: TempoPhase;
  /** Hele sekunder tilbage af fasen (rundet op) */
  secondsLeft: number;
  /** Der skal bippes nu: en ny fase er begyndt siden `prevMs` */
  beep: boolean;
}

/** Hvor er man i rep og fase efter `ms` – faser på 0 s springes over */
function momentAt(sec: number[], ms: number): { rep: number; idx: number; leftMs: number } {
  const repMs = sec.reduce((a, b) => a + b, 0) * 1000;
  const t = Math.max(0, ms);
  const rep = Math.floor(t / repMs) + 1;
  let into = t % repMs;
  for (let i = 0; i < 4; i++) {
    const len = sec[i] * 1000;
    if (len === 0) continue;
    if (into < len) return { rep, idx: i, leftMs: len - into };
    into -= len;
  }
  return { rep, idx: 3, leftMs: 0 }; // nås ikke
}

/**
 * Metronomen (#561): rep og fase efter `elapsedMs`. `beep` er sand, når en ny fase (eller rep) er
 * begyndt siden forrige tik `prevMs`; uden `prevMs` bippes der kun lige i starten (første 250 ms) af en fase.
 * Ugyldigt tempo → null.
 */
export function tempoPhaseAt(tempo: string, elapsedMs: number, prevMs?: number): TempoMoment | null {
  const t = parseTempo(tempo);
  if (!t) return null;
  const sec = tempoSeconds(t);
  const now = momentAt(sec, elapsedMs);
  let beep: boolean;
  if (prevMs === undefined) beep = sec[now.idx] * 1000 - now.leftMs < 250;
  else {
    const before = momentAt(sec, prevMs);
    beep = prevMs < elapsedMs && (before.rep !== now.rep || before.idx !== now.idx);
  }
  return { rep: now.rep, phase: TEMPO_PHASES[now.idx], secondsLeft: Math.ceil(now.leftMs / 1000), beep };
}

// Tempo training 2/3 (#562): metronome texts and filling the counted reps into a set.

/** Fasernes danske navne i metronomen */
export const TEMPO_PHASE_LABEL: Record<TempoPhase, string> = { ned: 'Ned', bund: 'Bund', op: 'Op', top: 'Top' };

/** Hele reps, der er gennemført efter `elapsedMs` med dette tempo. Ugyldigt tempo → 0. */
export function tempoRepsDone(tempo: string, elapsedMs: number): number {
  const t = parseTempo(tempo);
  if (!t) return 0;
  const repMs = tempoSeconds(t).reduce((a, b) => a + b, 0) * 1000;
  return Math.max(0, Math.floor(elapsedMs / repMs));
}

/** Sættet, som metronomens reps udfyldes i: første ikke-afkrydsede arbejdssæt, ellers første ikke-afkrydsede sæt. */
export function tempoFillSetId(sets: { id: string; done: boolean; warmup?: boolean }[]): string | null {
  return (sets.find((s) => !s.done && !s.warmup) ?? sets.find((s) => !s.done))?.id ?? null;
}

// Tempo training 3/3 (#563): time under tension for a finished workout.

/** Tid under spænding (sek.) for hver øvelse med tempo i træningen – kun udførte arbejdssæt med reps tæller. */
export function workoutTimeUnderTension(w: Pick<Workout, 'exercises'>): { weId: string; exerciseId: string; tempo: string; seconds: number }[] {
  const out: { weId: string; exerciseId: string; tempo: string; seconds: number }[] = [];
  for (const e of w.exercises) {
    const tempo = parseTempo(e.tempo);
    if (!tempo) continue;
    const seconds = e.sets.filter((s) => isWorkSet(s) && !isTimedSet(s)).reduce((a, s) => a + timeUnderTension(tempo, totalReps(s)), 0);
    if (seconds > 0) out.push({ weId: e.id, exerciseId: e.exerciseId, tempo, seconds });
  }
  return out;
}

/** "2:40" – samlet tid under spænding som minutter:sekunder */
export function formatTimeUnderTension(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
