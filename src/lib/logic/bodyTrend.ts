// Kropsvægt-trend (#458): glidende 7-dages gennemsnit, ugentlig ændring og målvægt.

import type { AppState, BodyMeasurement } from '../types';
import { DAY_MS, startOfDay } from './calendar';

const WEEK_MS = 7 * DAY_MS;
/** Ændringen regnes ud fra vejningerne i de seneste 4 uger */
export const TREND_RATE_WEEKS = 4;
/** Mindst så mange vejninger … */
export const TREND_MIN_WEIGH_INS = 4;
/** … spredt over mindst så mange dage, før der vises en ugentlig ændring */
export const TREND_MIN_SPAN_DAYS = 10;
/** Laveste/højeste målvægt i kg */
export const TARGET_WEIGHT_MIN = 20;
export const TARGET_WEIGHT_MAX = 400;

export interface TrendPoint {
  /** Tidspunktet for dagens seneste vejning */
  date: number;
  /** Dagens seneste vejning (kg) */
  weight: number;
  /** Gennemsnit af vejningerne i de 7 dage op til og med denne dag (kg) */
  avg: number;
}

export interface BodyWeightTrend {
  /** Ét punkt pr. dag med vejning, ældste først */
  points: TrendPoint[];
  /** kg pr. uge (negativ = vægttab) fra en lineær tilpasning af de seneste 4 uger. null = for få vejninger. */
  ratePerWeek: number | null;
  /** Seneste 7-dages gennemsnit. null = ingen vejninger. */
  current: number | null;
}

const round = (x: number, d: number) => Math.round(x * 10 ** d) / 10 ** d;

/** Glidende 7-dages gennemsnit pr. vejedag og den ugentlige ændring */
export function bodyWeightTrend(bodyLog: BodyMeasurement[], now: number): BodyWeightTrend {
  const weighIns = bodyLog
    .filter((m) => typeof m.weight === 'number' && m.weight > 0 && m.date <= now)
    .sort((a, b) => a.date - b.date);
  // Seneste vejning pr. dag
  const byDay = new Map<number, BodyMeasurement>();
  for (const m of weighIns) byDay.set(startOfDay(m.date), m);
  const points: TrendPoint[] = [];
  for (const [day, m] of byDay) {
    const from = startOfDay(day - 6 * DAY_MS + DAY_MS / 2);
    const win = weighIns.filter((x) => x.date >= from && startOfDay(x.date) <= day);
    points.push({ date: m.date, weight: m.weight!, avg: round(win.reduce((s, x) => s + x.weight!, 0) / win.length, 2) });
  }

  const recent = weighIns.filter((m) => m.date > now - TREND_RATE_WEEKS * WEEK_MS);
  let ratePerWeek: number | null = null;
  if (recent.length >= TREND_MIN_WEIGH_INS && recent[recent.length - 1].date - recent[0].date >= TREND_MIN_SPAN_DAYS * DAY_MS) {
    const xs = recent.map((m) => m.date / WEEK_MS);
    const ys = recent.map((m) => m.weight!);
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
    const my = ys.reduce((a, b) => a + b, 0) / ys.length;
    let num = 0;
    let den = 0;
    for (let i = 0; i < xs.length; i++) {
      num += (xs[i] - mx) * (ys[i] - my);
      den += (xs[i] - mx) ** 2;
    }
    ratePerWeek = den > 0 ? round(num / den, 2) : null;
  }
  return { points, ratePerWeek, current: points.length ? points[points.length - 1].avg : null };
}

/** Renser en målvægt: 20–400 kg, afrundet til 0,1. Alt andet = intet mål (null). */
export function cleanTargetWeight(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const kg = round(value, 1);
  return kg >= TARGET_WEIGHT_MIN && kg <= TARGET_WEIGHT_MAX ? kg : null;
}

export interface TargetEta {
  target: number;
  /** kg tilbage til målet (altid positiv eller 0) */
  left: number;
  /** Retning mod målet */
  direction: 'down' | 'up' | 'reached';
  /** Forventet dato for at nå målet ved nuværende tempo. null = tempoet går væk fra målet, er fladt eller ukendt. */
  eta: number | null;
  /** Uger til målet. null sammen med eta. */
  weeks: number | null;
}

/** Afstand til målvægten og forventet dato ved nuværende tempo. null = intet mål eller ingen vejninger. */
export function targetWeightEta(state: Pick<AppState, 'bodyLog' | 'targetWeight'>, now: number): TargetEta | null {
  const target = state.targetWeight ?? null;
  if (target === null) return null;
  const { current, ratePerWeek } = bodyWeightTrend(state.bodyLog, now);
  if (current === null) return null;
  const diff = round(target - current, 1);
  if (Math.abs(diff) < 0.1) return { target, left: 0, direction: 'reached', eta: null, weeks: null };
  const direction = diff < 0 ? 'down' : 'up';
  const towards = ratePerWeek !== null && ratePerWeek !== 0 && Math.sign(ratePerWeek) === Math.sign(diff);
  const weeks = towards ? round(diff / ratePerWeek!, 1) : null;
  return { target, left: Math.abs(diff), direction, eta: weeks === null ? null : Math.round(now + weeks * WEEK_MS), weeks };
}

/** Går vægten hurtigere end 1 % af kropsvægten pr. uge (op eller ned)? */
export function fastChangeWarning(trend: Pick<BodyWeightTrend, 'ratePerWeek' | 'current'>): boolean {
  return trend.ratePerWeek !== null && trend.current !== null && Math.abs(trend.ratePerWeek) > 0.01 * trend.current;
}

const MONTHS = ['januar', 'februar', 'marts', 'april', 'maj', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'december'];

/** Et dansk "ca. midt i marts" for en dato; året tilføjes, hvis det ikke er i år (#460) */
export function roughMonthText(date: number, now: number): string {
  const d = new Date(date);
  const day = d.getDate();
  const part = day <= 10 ? 'i starten af' : day <= 20 ? 'midt i' : 'i slutningen af';
  const year = d.getFullYear() !== new Date(now).getFullYear() ? ` ${d.getFullYear()}` : '';
  return `ca. ${part} ${MONTHS[d.getMonth()]}${year}`;
}

/** Linjen om målvægten i Kropsmål (#460). `left` vises med `formatLeft` (fx "3,6 kg"). */
export function targetWeightText(eta: TargetEta, ratePerWeek: number | null, now: number, formatLeft: (kg: number) => string): string {
  if (eta.direction === 'reached') return 'Du har nået din målvægt 🎉';
  const left = `${formatLeft(eta.left)} til målet`;
  if (eta.eta !== null) return `${left} · ${roughMonthText(eta.eta, now)} i dette tempo`;
  const away = ratePerWeek !== null && ratePerWeek !== 0 && (eta.direction === 'down') === ratePerWeek > 0;
  return away ? `${left} · Du bevæger dig væk fra målet` : left;
}

/** Rolig tekst, når vægten ændrer sig mere end 1 % om ugen (#460). null = intet at vise. */
export function fastChangeText(trend: Pick<BodyWeightTrend, 'ratePerWeek' | 'current'>): string | null {
  if (!fastChangeWarning(trend)) return null;
  return trend.ratePerWeek! < 0 ? 'Du taber dig hurtigt – over 1 % om ugen' : 'Du tager hurtigt på – over 1 % om ugen';
}
