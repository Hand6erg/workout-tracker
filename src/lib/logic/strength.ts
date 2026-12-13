// Styrkescore (#603): DOTS-point ud fra squat, bænkpres og dødløft og kropsvægten.

import type { AppState, StrengthFormula } from '../types';
import { estimate1RM, isMainSet, isTimedSet, num } from './core';
import { DAY_MS } from './calendar';
import { bodyWeightOn } from './milestones';

/** De tre løft i totalen – indbyggede øvelser */
export const STRENGTH_LIFTS = { squat: 'squat', bench: 'bench', deadlift: 'deadlift' } as const;
export type StrengthLift = keyof typeof STRENGTH_LIFTS;

/** Det, der mangler for at kunne regne scoren */
export type StrengthMissing = StrengthLift | 'bodyweight' | 'formula';

/** Hvor mange uger "Styrkescore"-linjen går tilbage (ca. 3 måneder) */
export const STRENGTH_HISTORY_WEEKS = 13;

/** Sæt med flere reps end dette giver et for usikkert 1RM-estimat */
const MAX_REPS = 20;

/** Officielle DOTS-koefficienter (a·bw⁴ + b·bw³ + c·bw² + d·bw + e) og kropsvægtsgrænser */
const DOTS: Record<StrengthFormula, { k: [number, number, number, number, number]; min: number; max: number }> = {
  male: { k: [-0.000001093, 0.0007391293, -0.1918759221, 24.0900756, -307.75076], min: 40, max: 210 },
  female: { k: [-0.0000010706, 0.0005158568, -0.1126655495, 13.6175032, -57.96288], min: 40, max: 150 },
};

export function isStrengthFormula(v: unknown): v is StrengthFormula {
  return v === 'male' || v === 'female';
}

/** DOTS-score for en total (kg) ved en kropsvægt (kg). 0 for ugyldige tal. Rundet til 0,1. */
export function dotsScore(totalKg: number, bodyWeightKg: number, formula: StrengthFormula): number {
  if (!(totalKg > 0) || !(bodyWeightKg > 0)) return 0;
  const { k, min, max } = DOTS[formula];
  const bw = Math.min(max, Math.max(min, bodyWeightKg));
  const [a, b, c, d, e] = k;
  const denom = a * bw ** 4 + b * bw ** 3 + c * bw ** 2 + d * bw + e;
  return Math.round(((totalKg * 500) / denom) * 10) / 10;
}

/** Bedste estimerede 1RM (kg) for en øvelse i træninger startet til og med `at` – kun standardløftet (uden variant) */
export function bestE1rmUntil(state: Pick<AppState, 'history'>, exerciseId: string, at: number): number | null {
  let best = 0;
  for (const w of state.history) {
    if (w.startedAt > at) continue;
    for (const e of w.exercises) {
      if (e.exerciseId !== exerciseId || e.variation) continue;
      for (const s of e.sets) {
        if (!isMainSet(s) || isTimedSet(s)) continue;
        const reps = num(s.reps);
        if (reps < 1 || reps > MAX_REPS) continue;
        best = Math.max(best, estimate1RM(num(s.weight), reps));
      }
    }
  }
  return best > 0 ? best : null;
}

export interface StrengthScore {
  /** Bedste e1RM pr. løft (kg), null = ikke logget */
  lifts: Record<StrengthLift, number | null>;
  /** Squat + bænk + dødløft (kg), null hvis et løft mangler */
  total: number | null;
  /** Kropsvægten på datoen (kg) */
  bodyWeight: number | null;
  formula: StrengthFormula | null;
  /** DOTS-score, null hvis noget mangler */
  score: number | null;
  missing: StrengthMissing[];
}

/** Styrkescoren på et tidspunkt – eller hvad der mangler for at regne den */
export function strengthScore(state: Pick<AppState, 'history' | 'bodyLog' | 'bodyWeight' | 'strengthFormula'>, at: number): StrengthScore {
  const lifts = {
    squat: bestE1rmUntil(state, STRENGTH_LIFTS.squat, at),
    bench: bestE1rmUntil(state, STRENGTH_LIFTS.bench, at),
    deadlift: bestE1rmUntil(state, STRENGTH_LIFTS.deadlift, at),
  };
  const bodyWeight = bodyWeightOn(state, at);
  const formula = isStrengthFormula(state.strengthFormula) ? state.strengthFormula : null;
  const missing: StrengthMissing[] = [
    ...(Object.keys(lifts) as StrengthLift[]).filter((l) => lifts[l] === null),
    ...(bodyWeight === null ? (['bodyweight'] as const) : []),
    ...(formula === null ? (['formula'] as const) : []),
  ];
  const total = lifts.squat && lifts.bench && lifts.deadlift ? Math.round((lifts.squat + lifts.bench + lifts.deadlift) * 10) / 10 : null;
  const score = !missing.length && total !== null && bodyWeight !== null && formula ? dotsScore(total, bodyWeight, formula) : null;
  return { lifts, total, bodyWeight, formula, score, missing };
}

export interface StrengthPoint {
  date: number;
  score: number;
}

/** Én score pr. uge de sidste ca. 3 måneder (kun uger, hvor alt kendes), og ændringen siden det første punkt */
export function strengthScoreHistory(
  state: Pick<AppState, 'history' | 'bodyLog' | 'bodyWeight' | 'strengthFormula'>,
  now: number,
): { points: StrengthPoint[]; change: number | null } {
  const points: StrengthPoint[] = [];
  for (let k = STRENGTH_HISTORY_WEEKS - 1; k >= 0; k--) {
    const date = now - k * 7 * DAY_MS;
    const { score } = strengthScore(state, date);
    if (score !== null) points.push({ date, score });
  }
  const change = points.length >= 2 ? Math.round((points[points.length - 1].score - points[0].score) * 10) / 10 : null;
  return { points, change };
}

const LIFT_NAMES: Record<StrengthLift, string> = { squat: 'squat', bench: 'bænkpres', deadlift: 'dødløft' };

/** Danske ord i rækkefølge: "a", "a og b", "a, b og c" */
function joinDa(words: string[]): string {
  return words.length <= 1 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} og ${words[words.length - 1]}`;
}

/**
 * Hvad brugeren skal logge for at låse styrkescoren op (#604), fx
 * "Log et sæt dødløft og din kropsvægt for at se din score". Formlen vælges med knapper, så den nævnes kun,
 * når den er det eneste, der mangler. Tom streng, når intet mangler.
 */
export function strengthMissingText(missing: StrengthMissing[]): string {
  const lifts = (Object.keys(LIFT_NAMES) as StrengthLift[]).filter((l) => missing.includes(l)).map((l) => LIFT_NAMES[l]);
  const parts = [...(lifts.length ? [`et sæt ${joinDa(lifts)}`] : []), ...(missing.includes('bodyweight') ? ['din kropsvægt'] : [])];
  if (parts.length) return `Log ${parts.join(' og ')} for at se din score.`;
  return missing.includes('formula') ? 'Vælg mand eller kvinde for at se din score.' : '';
}

const monthDa = new Intl.DateTimeFormat('da-DK', { month: 'long' });

/**
 * Ændringen i styrkescoren siden det første punkt (#605), fx "+14 point siden august" eller "−2,5 point siden
 * september". null, når der ikke er en ændring at vise (færre end to punkter).
 */
export function strengthChangeText(history: { points: StrengthPoint[]; change: number | null }): string | null {
  if (history.change === null || history.points.length < 2) return null;
  const c = history.change;
  const n = Math.abs(c).toLocaleString('da-DK', { maximumFractionDigits: 1 });
  const sign = c > 0 ? '+' : c < 0 ? '−' : '';
  return `${sign}${n} point siden ${monthDa.format(history.points[0].date)}`;
}
