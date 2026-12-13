// Nøgleløft (#683): op til 3 fastgjorte løft med anslået max, ændring over 4 uger og en lille kurve.
import type { AppState, WeightUnit } from '../types';
import { formatWeight } from './format';
import { DAY_MS } from './calendar';
import { exerciseHistory } from './stats';
import { monthNameDa } from './summary';

/** Højst så mange løft kan fastgøres på forsiden */
export const MAX_KEY_LIFTS = 3;

const WEEK_MS = 7 * DAY_MS;

/** De fastgjorte løft – gamle data uden feltet har ingen */
export function keyLiftsOf(state: Pick<AppState, 'keyLifts'>): string[] {
  return state.keyLifts ?? [];
}

/** Rydder en gemt liste: kun kendte øvelser, ingen dubletter, højst 3. Ugyldigt → []. */
export function cleanKeyLifts(v: unknown, known: Set<string>): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const id of v) if (typeof id === 'string' && known.has(id) && !out.includes(id) && out.length < MAX_KEY_LIFTS) out.push(id);
  return out;
}

/** Fastgør et løft – ignoreres ved ukendt øvelse, allerede fastgjort eller 3 fastgjorte */
export function pinKeyLift(state: AppState, exerciseId: string): AppState {
  const pinned = keyLiftsOf(state);
  if (pinned.includes(exerciseId) || pinned.length >= MAX_KEY_LIFTS) return state;
  if (!state.exercises.some((e) => e.id === exerciseId)) return state;
  return { ...state, keyLifts: [...pinned, exerciseId] };
}

export function unpinKeyLift(state: AppState, exerciseId: string): AppState {
  const pinned = keyLiftsOf(state);
  if (!pinned.includes(exerciseId)) return state;
  return { ...state, keyLifts: pinned.filter((id) => id !== exerciseId) };
}

export interface KeyLiftStats {
  exerciseId: string;
  /** Bedste anslåede 1RM de seneste 8 uger (kg). 0 hvis ingen sæt i perioden. */
  estimate: number;
  /** Ændring i kg mod det bedste estimat for 4 uger siden – mangler, når der ikke var sæt dengang */
  change?: number;
  /** Måneden for 4 uger siden, fx "oktober" ("+5 kg siden oktober") */
  sinceMonth: string;
  /** Op til 12 ugentlige punkter (ældste først), kun uger med sæt */
  points: { weekStart: number; estimate: number }[];
}

const best = (entries: { date: number; best1RM: number }[], from: number, to: number) =>
  Math.max(0, ...entries.filter((e) => e.date > from && e.date <= to).map((e) => e.best1RM));

/**
 * Tallene til et nøgleløft-kort: anslået max (samme estimat som øvelsessiden), ændring over 4 uger
 * og ugentlige punkter til en kurve. Ingen loggede sæt → null.
 */
export function keyLiftStats(state: AppState, exerciseId: string, now: number): KeyLiftStats | null {
  const entries = exerciseHistory(state.history, exerciseId, state).filter((e) => e.best1RM > 0 && e.date <= now);
  if (!entries.length) return null;
  const round = (n: number) => Math.round(n * 10) / 10;
  const estimate = best(entries, now - 8 * WEEK_MS, now);
  const then = now - 4 * WEEK_MS;
  const before = best(entries, then - 8 * WEEK_MS, then);
  const points: KeyLiftStats['points'] = [];
  for (let i = 11; i >= 0; i--) {
    const to = now - i * WEEK_MS;
    const e = best(entries, to - WEEK_MS, to);
    if (e > 0) points.push({ weekStart: to - WEEK_MS, estimate: round(e) });
  }
  return {
    exerciseId,
    estimate: round(estimate),
    ...(before > 0 && estimate > 0 ? { change: round(estimate - before) } : {}),
    sinceMonth: monthNameDa(new Date(then).getMonth()),
    points,
  };
}

/** "+5 kg siden oktober" / "−2,5 kg siden oktober" / "Uændret siden oktober". Ingen ændring kendt → ''. */
export function keyLiftChangeText(s: KeyLiftStats): string {
  if (s.change === undefined) return '';
  if (s.change === 0) return `Uændret siden ${s.sinceMonth}`;
  const n = String(Math.abs(s.change)).replace('.', ',');
  return `${s.change > 0 ? '+' : '−'}${n} kg siden ${s.sinceMonth}`;
}

/**
 * Linjen på nøgleløft-kortet (#685): "▲ +5 kg siden oktober" / "▼ −2,5 kg siden oktober" / "= uændret siden oktober",
 * i brugerens enhed. Ingen ændring kendt → ''.
 */
export function keyLiftTrendText(s: KeyLiftStats, unit: WeightUnit = 'kg'): string {
  if (s.change === undefined) return '';
  if (s.change === 0) return `= uændret siden ${s.sinceMonth}`;
  const amount = formatWeight(Math.abs(s.change), unit);
  return s.change > 0 ? `▲ +${amount} siden ${s.sinceMonth}` : `▼ −${amount} siden ${s.sinceMonth}`;
}
