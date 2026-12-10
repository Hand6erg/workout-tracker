// Weeks, week plan, streaks and the year heatmap.

import { ACTIVITY_INFO, countedActivityTimes } from './activities';
import type { AppState, Workout } from '../types';
import { isWorkSet, workoutVolume } from './core';
import { loadedState } from './milestones';
import { dayStart } from './muscles';

/* ---------- Statistik til grafer ---------- */

export const DAY_MS = 86_400_000;

/** Mandag kl. 00:00 (lokal tid) i ugen der indeholder `t` */
export function startOfWeek(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

/* ---------- Ugeplan (#322) ---------- */

/** Gyldige træningsdage: heltal 0–6 (mandag–søndag), sorteret og uden dubletter */
export function cleanTrainingDays(days: unknown): number[] {
  if (!Array.isArray(days)) return [];
  return [...new Set(days.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);
}

export interface WeekPlanDay {
  /** 0 = mandag … 6 = søndag */
  day: number;
  /** Dagens start (lokal midnat) */
  date: number;
  planned: boolean;
  /** En afsluttet træning den dag (eller en anden aktivitet, når de tæller med) */
  done: boolean;
  today: boolean;
  /** Ikon for en anden aktivitet, når dagen kun er "trænet" via en aktivitet (#807) */
  activityIcon?: string;
}

export interface WeekPlan {
  days: WeekPlanDay[];
  plannedCount: number;
  /** Træningsdage i denne uge (højst én pr. dag) */
  doneCount: number;
  todayIsTrainingDay: boolean;
  /** Planlagte dage minus trænede dage, mindst 0 */
  missing: number;
  /** Dage efter i dag i denne uge */
  daysLeft: number;
}

/** Ugeplanen for den aktuelle uge: planlagte og trænede dage (#322) */
export function weekPlan(state: Pick<AppState, 'history' | 'trainingDays' | 'activities' | 'activitiesCount'>, now: number): WeekPlan {
  const planned = new Set(cleanTrainingDays(state.trainingDays));
  const start = startOfWeek(now);
  const dayStarts: number[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(d.getDate() + i); // tåler sommertid
    dayStarts.push(d.getTime());
  }
  const dayOf = (t: number) => {
    for (let i = 6; i >= 0; i--) if (t >= dayStarts[i]) return i;
    return -1;
  };
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  const doneDays = new Set<number>();
  for (const w of state.history) {
    if (!w.finishedAt || w.startedAt < start || w.startedAt >= end.getTime()) continue;
    doneDays.add(dayOf(w.startedAt));
  }
  // Andre aktiviteter (#807) tæller som trænede dage, når det er slået til i Profil
  const activityIcons = new Map<number, string>();
  if (state.activitiesCount) {
    for (const a of state.activities ?? []) {
      if (a.startedAt < start || a.startedAt >= end.getTime()) continue;
      const d = dayOf(a.startedAt);
      if (!doneDays.has(d) && !activityIcons.has(d)) activityIcons.set(d, ACTIVITY_INFO[a.kind].icon);
    }
  }
  for (const d of activityIcons.keys()) doneDays.add(d);
  const todayIdx = dayOf(now);
  const days = dayStarts.map((date, day) => {
    const out: WeekPlanDay = { day, date, planned: planned.has(day), done: doneDays.has(day), today: day === todayIdx };
    const icon = activityIcons.get(day);
    if (icon) out.activityIcon = icon;
    return out;
  });
  return {
    days,
    plannedCount: planned.size,
    doneCount: doneDays.size,
    todayIsTrainingDay: planned.has(todayIdx),
    missing: Math.max(0, planned.size - doneDays.size),
    daysLeft: 6 - todayIdx,
  };
}

/** "Du mangler 1 træning – du har 2 dage tilbage" sidst på ugen (torsdag+), når det stadig kan nås (#324) */
export function weekPlanNudge(plan: WeekPlan): { missing: number; daysAvailable: number } | null {
  const today = plan.days.find((d) => d.today);
  if (!today || today.day < 3 || plan.missing <= 0) return null;
  const daysAvailable = plan.daysLeft + (today.done ? 0 : 1);
  return plan.missing <= daysAvailable ? { missing: plan.missing, daysAvailable } : null;
}

/** ISO-ugenummer */
export function isoWeek(t: number): number {
  const d = new Date(startOfWeek(t));
  d.setDate(d.getDate() + 3); // torsdag i samme uge afgør året
  const jan4 = new Date(d.getFullYear(), 0, 4);
  return 1 + Math.round((d.getTime() - startOfWeek(jan4.getTime())) / (7 * DAY_MS) - 3 / 7);
}

export interface WeekVolume {
  weekStart: number;
  week: number;
  volume: number;
}

/** Samlet løftet vægt pr. uge for de seneste `weeks` uger (ældste først, også uger med 0) */
export function weeklyVolume(state: AppState, weeks: number, now: number): WeekVolume[] {
  const starts: number[] = [];
  let ws = startOfWeek(now);
  for (let i = 0; i < weeks; i++) {
    starts.unshift(ws);
    ws = startOfWeek(ws - DAY_MS); // et døgn før mandag = forrige uge (tåler sommertid)
  }
  const out = starts.map((weekStart) => ({ weekStart, week: isoWeek(weekStart), volume: 0 }));
  state = loadedState(state);
  for (const w of state.history) {
    const i = starts.indexOf(startOfWeek(w.startedAt));
    if (i >= 0) out[i].volume += workoutVolume(w);
  }
  return out;
}

/** Dage i en måned (0 = januar) med afsluttede træninger: dag → træningernes id (ældste først) */
export function trainingDays(state: AppState, year: number, month: number): Record<number, string[]> {
  const out: Record<number, string[]> = {};
  for (const w of [...state.history].sort((a, b) => a.startedAt - b.startedAt)) {
    const d = new Date(w.startedAt);
    if (d.getFullYear() !== year || d.getMonth() !== month) continue;
    (out[d.getDate()] ??= []).push(w.id);
  }
  return out;
}

export interface Streak {
  /** Uger i træk med mindst `perWeek` træninger (denne uge tæller først, når målet er nået). Pauseuger springes over (#430). */
  weeks: number;
  /** Antal træninger i denne uge */
  thisWeek: number;
  /** Pauseuger, den nuværende stime er gået igennem (#430) */
  breakWeeks: number;
}

/** Højst så mange pauseuger i træk springes over; den næste afbryder stimen (#430) */
export const MAX_BREAK_WEEKS = 4;

export function startOfDay(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Ugen før (mandag), også hen over sommertid */
function prevWeek(weekStart: number): number {
  return startOfWeek(weekStart - DAY_MS);
}

/** Er ugen (mandag `weekStart`) en pauseuge? Mindst 4 af ugens 7 dage ligger i en pause (#430). */
export function isBreakWeek(state: Pick<AppState, 'breaks'>, weekStart: number): boolean {
  const breaks = state.breaks ?? [];
  if (!breaks.length) return false;
  const d = new Date(startOfWeek(weekStart));
  let days = 0;
  for (let i = 0; i < 7; i++) {
    const t = d.getTime();
    if (breaks.some((b) => t >= b.from && t <= b.to)) days++;
    d.setDate(d.getDate() + 1);
  }
  return days >= 4;
}

/**
 * Den forrige uge, der tæller for stimen: pauseuger springes over (højst MAX_BREAK_WEEKS i træk).
 * null = for mange pauseuger i træk – stimen er brudt. `skipped` = antal oversprungne pauseuger.
 */
export function prevCountedWeek(state: Pick<AppState, 'breaks'>, weekStart: number): { week: number; skipped: number } | null {
  let ws = prevWeek(weekStart);
  let skipped = 0;
  while (isBreakWeek(state, ws)) {
    if (++skipped > MAX_BREAK_WEEKS) return null;
    ws = prevWeek(ws);
  }
  return { week: ws, skipped };
}

export function weekStreak(state: AppState, perWeek: number, now: number): Streak {
  const counts = new Map<number, number>();
  // Andre aktiviteter (#804) tæller med, når det er slået til i Profil
  const times = [...state.history.map((w) => w.startedAt), ...countedActivityTimes(state)];
  for (const t of times) {
    const k = startOfWeek(t);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const current = startOfWeek(now);
  const thisWeek = counts.get(current) ?? 0;
  let weeks = thisWeek >= perWeek ? 1 : 0;
  let breakWeeks = 0;
  let ws = current;
  for (;;) {
    const prev = prevCountedWeek(state, ws);
    if (!prev || (counts.get(prev.week) ?? 0) < perWeek) break;
    weeks++;
    breakWeeks += prev.skipped;
    ws = prev.week;
  }
  return { weeks, thisWeek, breakWeeks };
}

/* ---------- Årets træningskort (#264) ---------- */

export interface HeatmapDay {
  /** Midnat (lokal tid) for dagen */
  date: number;
  /** false for de dage før 1. jan / efter 31. dec, der kun fylder gitteret ud til hele uger */
  inYear: boolean;
  /** Udførte arbejdssæt den dag (alle træninger lagt sammen) */
  workSets: number;
  /** Løftet vægt den dag (kg) */
  volume: number;
  /** 0 = ingen træning; 1–4 = kvartiler af årets træningsdage efter arbejdssæt (travleste dag = 4) */
  level: 0 | 1 | 2 | 3 | 4;
  /** Dagens træninger (ældste først) */
  workoutIds: string[];
}

export interface YearHeatmap {
  year: number;
  /** Mandag-først uger: gitteret starter på en mandag og slutter på en søndag */
  days: HeatmapDay[];
  trainingDays: number;
  /** Flest uger i træk med mindst én træning i året */
  longestWeekStreak: number;
  /** Måneden (0 = januar) med flest træningsdage – ved lighed den tidligste. null uden træning. */
  busiestMonth: number | null;
}

/** Ét felt pr. dag i `year` med træningsmængde og niveau 0–4, plus årets nøgletal */
export function yearHeatmap(history: Workout[], year: number): YearHeatmap {
  const byDay = new Map<number, { workSets: number; volume: number; workoutIds: string[] }>();
  for (const w of [...history].sort((a, b) => a.startedAt - b.startedAt)) {
    if (new Date(w.startedAt).getFullYear() !== year) continue;
    const key = dayStart(w.startedAt);
    const e = byDay.get(key) ?? { workSets: 0, volume: 0, workoutIds: [] };
    e.workSets += w.exercises.reduce((n, ex) => n + ex.sets.filter(isWorkSet).length, 0);
    e.volume += workoutVolume(w);
    e.workoutIds.push(w.id);
    byDay.set(key, e);
  }
  const counts = [...byDay.values()].map((e) => e.workSets).sort((a, b) => a - b);
  const levelOf = (sets: number): HeatmapDay['level'] => {
    // Andelen af træningsdage med højst så mange sæt → kvartil 1–4 (travleste dag = 4)
    let atMost = 0;
    while (atMost < counts.length && counts[atMost] <= sets) atMost++;
    return Math.max(1, Math.ceil((4 * atMost) / counts.length)) as HeatmapDay['level'];
  };

  const days: HeatmapDay[] = [];
  const jan1 = new Date(year, 0, 1);
  const lead = (jan1.getDay() + 6) % 7; // dage fra mandag til 1. jan
  for (let i = -lead; ; i++) {
    const d = new Date(year, 0, 1 + i);
    const inYear = d.getFullYear() === year;
    if (!inYear && i > 0 && d.getDay() === 1) break; // gitteret slutter på søndagen efter 31. dec
    const e = inYear ? byDay.get(d.getTime()) : undefined;
    days.push({
      date: d.getTime(),
      inYear,
      workSets: e?.workSets ?? 0,
      volume: e?.volume ?? 0,
      level: e ? levelOf(e.workSets) : 0,
      workoutIds: e?.workoutIds ?? [],
    });
  }

  // Længste række af uger med træning (ugerne i gitteret, mandag-først)
  let longestWeekStreak = 0;
  let run = 0;
  for (let i = 0; i < days.length; i += 7) {
    if (days.slice(i, i + 7).some((d) => d.workoutIds.length > 0)) longestWeekStreak = Math.max(longestWeekStreak, ++run);
    else run = 0;
  }

  const perMonth = new Array<number>(12).fill(0);
  for (const key of byDay.keys()) perMonth[new Date(key).getMonth()]++;
  const top = Math.max(...perMonth);
  return {
    year,
    days,
    trainingDays: byDay.size,
    longestWeekStreak,
    busiestMonth: top > 0 ? perMonth.indexOf(top) : null,
  };
}

/** Årene med træninger, nyeste først – altid inklusive indeværende år */
export function heatmapYears(history: Workout[], now: number): number[] {
  const years = new Set(history.map((w) => new Date(w.startedAt).getFullYear()));
  years.add(new Date(now).getFullYear());
  return [...years].sort((a, b) => b - a);
}
