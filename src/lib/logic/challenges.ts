// Challenges (#540): short personal goals with a deadline, e.g. "12 træninger på 30 dage".
// Progress is always calculated from the log, so nothing extra is stored per workout.

import type { AppState, Challenge, ChallengeKind, Workout } from '../types';
import { isWorkSet, totalReps, uid, workoutVolume } from './core';
import { DAY_MS, startOfDay, startOfWeek } from './calendar';
import { withLoads } from './milestones';

export const CHALLENGE_KINDS: ChallengeKind[] = ['workouts', 'volume', 'reps', 'weeks'];
/** Længste udfordring i dage */
export const MAX_CHALLENGE_DAYS = 365;

export interface ChallengePreset {
  id: string;
  name: string;
  kind: ChallengeKind;
  target: number;
  days: number;
  exerciseId?: string;
}

/** Indbyggede udfordringer (volume-målet er i kg) */
export const CHALLENGE_PRESETS: ChallengePreset[] = [
  { id: 'workouts-12-30', name: '12 træninger på 30 dage', kind: 'workouts', target: 12, days: 30 },
  { id: 'volume-50t-month', name: '50 tons på en måned', kind: 'volume', target: 50_000, days: 30 },
  { id: 'pullups-100-7', name: '100 pull-ups på 7 dage', kind: 'reps', target: 100, days: 7, exerciseId: 'pullup' },
  { id: 'weeks-4', name: 'Træn 4 uger i træk', kind: 'weeks', target: 4, days: 28 },
];

export type ChallengeStatus = 'running' | 'completed' | 'expired' | 'cancelled';

export interface ChallengeProgress {
  done: number;
  target: number;
  /** 0–100 */
  percent: number;
  /** Hele dage tilbage (0 når fristen er passeret) */
  daysLeft: number;
  endAt: number;
  status: ChallengeStatus;
}

/** Tidspunktet lige efter sidste dag (midnat), også hen over sommertid */
export function challengeEnd(c: Pick<Challenge, 'startAt' | 'days'>): number {
  const d = new Date(c.startAt);
  d.setDate(d.getDate() + c.days);
  return d.getTime();
}

function workoutsIn(state: Pick<AppState, 'history'>, c: Challenge): Workout[] {
  const end = challengeEnd(c);
  return state.history.filter((w) => w.startedAt >= c.startAt && w.startedAt < end);
}

/** Længste række af kalenderuger i træk med mindst én træning */
function longestWeekRun(workouts: Workout[]): number {
  const weeks = [...new Set(workouts.map((w) => startOfWeek(w.startedAt)))].sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  let prev: number | null = null;
  for (const wk of weeks) {
    run = prev !== null && startOfWeek(prev + 8 * DAY_MS) === wk ? run + 1 : 1;
    best = Math.max(best, run);
    prev = wk;
  }
  return best;
}

/** Hvor langt udfordringen er nået: kun træninger i perioden tæller, opvarmningssæt tæller aldrig */
export function challengeDone(state: Pick<AppState, 'history' | 'exercises' | 'bodyLog' | 'bodyWeight'>, c: Challenge): number {
  const ws = workoutsIn(state, c);
  switch (c.kind) {
    case 'workouts':
      return ws.length;
    case 'volume':
      return Math.round(ws.reduce((a, w) => a + workoutVolume(withLoads(state, w)), 0));
    case 'reps':
      return ws.reduce(
        (a, w) =>
          a +
          w.exercises
            .filter((e) => e.exerciseId === c.exerciseId)
            .reduce((b, e) => b + e.sets.filter(isWorkSet).reduce((x, s) => x + totalReps(s), 0), 0),
        0,
      );
    case 'weeks':
      return longestWeekRun(ws);
  }
}

export function challengeProgress(
  state: Pick<AppState, 'history' | 'exercises' | 'bodyLog' | 'bodyWeight'>,
  c: Challenge,
  now: number,
): ChallengeProgress {
  const done = challengeDone(state, c);
  const endAt = challengeEnd(c);
  const daysLeft = Math.max(0, Math.ceil((endAt - now) / DAY_MS));
  const status: ChallengeStatus = c.cancelledAt
    ? 'cancelled'
    : c.completedAt
      ? 'completed'
      : now >= endAt
        ? 'expired'
        : 'running';
  const percent = Math.min(100, Math.round((done / c.target) * 100));
  return { done, target: c.target, percent, daysLeft, endAt, status };
}

/** Tal med dansk komma og højst én decimal */
const dec = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');

/** "3 træninger", "1,5 tons", "40 reps", "2 uger" */
export function challengeAmount(kind: ChallengeKind, n: number): string {
  switch (kind) {
    case 'workouts':
      return `${n} ${n === 1 ? 'træning' : 'træninger'}`;
    case 'volume':
      return `${dec(n / 1000)} tons`;
    case 'reps':
      return `${n} reps`;
    case 'weeks':
      return `${n} ${n === 1 ? 'uge' : 'uger'}`;
  }
}

/** Skærmlæser-tekst til fremskridtsbjælken (#542), fx "1 af 12 træninger" eller "1,2 af 50 tons" */
export function challengeProgressLabel(c: Pick<Challenge, 'kind' | 'target'>, done: number): string {
  const total = challengeAmount(c.kind, c.target);
  const now = c.kind === 'volume' ? dec(done / 1000) : String(done);
  return `${now} af ${total}`;
}

/** Navn til visning: den indbyggede udfordrings navn, ellers fx "50 pull-ups på 14 dage" */
export function challengeTitle(c: Challenge, exerciseName?: string): string {
  if (c.name) return c.name;
  const days = `${c.days} ${c.days === 1 ? 'dag' : 'dage'}`;
  switch (c.kind) {
    case 'workouts':
      return `${challengeAmount('workouts', c.target)} på ${days}`;
    case 'volume':
      return `${challengeAmount('volume', c.target)} på ${days}`;
    case 'reps':
      return exerciseName ? `${c.target} × ${exerciseName} på ${days}` : `${c.target} reps på ${days}`;
    case 'weeks':
      return `Træn ${challengeAmount('weeks', c.target)} i træk`;
  }
}

/**
 * Tempoet der skal til (#540), fx "2 træninger mere denne uge for at nå det" når man er bagud,
 * eller "På sporet – 4 træninger mere på 12 dage" når man følger med.
 */
export function challengePace(
  state: Pick<AppState, 'history' | 'exercises' | 'bodyLog' | 'bodyWeight'>,
  c: Challenge,
  now: number,
): string {
  const p = challengeProgress(state, c, now);
  if (p.status === 'completed' || (p.status === 'running' && p.done >= p.target)) return 'Klaret! 🎉';
  if (p.status === 'cancelled') return 'Stoppet';
  if (p.status === 'expired') return 'Tiden er gået';
  const left = p.target - p.done;
  const daysWord = `${p.daysLeft} ${p.daysLeft === 1 ? 'dag' : 'dage'}`;
  if (c.kind === 'weeks') {
    const trainedThisWeek = workoutsIn(state, c).some((w) => startOfWeek(w.startedAt) === startOfWeek(now));
    return trainedThisWeek
      ? `Denne uge er klaret – ${challengeAmount('weeks', left)} mere`
      : 'Træn mindst én gang denne uge for at holde rækken';
  }
  const elapsed = Math.max(0, now - c.startAt);
  const expected = (c.target * elapsed) / (challengeEnd(c) - c.startAt);
  if (p.done >= expected) return `På sporet – ${challengeAmount(c.kind, left)} mere på ${daysWord}`;
  // Bagud: så meget skal nås inden for den næste uge (eller resten af perioden)
  const share = Math.min(1, 7 / Math.max(1, p.daysLeft));
  const raw = left * share;
  const needed = c.kind === 'volume' ? Math.ceil(raw / 100) * 100 : Math.ceil(raw);
  return `${challengeAmount(c.kind, needed)} mere ${p.daysLeft <= 7 ? `på ${daysWord}` : 'denne uge'} for at nå det`;
}

export interface NewChallenge {
  kind: ChallengeKind;
  target: number;
  days: number;
  exerciseId?: string;
  name?: string;
}

/** Laver en ny udfordring fra en indbygget eller ens egen – null hvis den ikke giver mening */
export function newChallenge(input: NewChallenge, now: number): Challenge | null {
  if (!CHALLENGE_KINDS.includes(input.kind)) return null;
  const target = Math.round(Number(input.target));
  const days = Math.round(Number(input.days));
  if (!(target > 0) || !(days >= 1) || days > MAX_CHALLENGE_DAYS) return null;
  if (input.kind === 'reps' && !input.exerciseId) return null;
  return {
    id: uid(),
    kind: input.kind,
    target,
    startAt: startOfDay(now),
    days,
    ...(input.kind === 'reps' ? { exerciseId: input.exerciseId } : {}),
    ...(input.name ? { name: input.name } : {}),
  };
}

/** Udfordringer der kører lige nu (ikke klaret, stoppet eller udløbet) */
export function runningChallenges(state: Pick<AppState, 'challenges'>, now: number): Challenge[] {
  return (state.challenges ?? []).filter((c) => !c.completedAt && !c.cancelledAt && now < challengeEnd(c));
}

/** Efter "Afslut": sætter `completedAt` på kørende udfordringer, som den afsluttede træning bragte i mål */
export function markChallengesCompleted(state: AppState, finishedAt: number): AppState {
  const list = state.challenges ?? [];
  if (!list.length) return state;
  let changed = false;
  const challenges = list.map((c) => {
    if (c.completedAt || c.cancelledAt || finishedAt >= challengeEnd(c) || finishedAt < c.startAt) return c;
    if (challengeDone(state, c) < c.target) return c;
    changed = true;
    return { ...c, completedAt: finishedAt };
  });
  return changed ? { ...state, challenges } : state;
}

/** Læser gemte udfordringer; ugyldige rækker springes over (gamle data har ingen) */
export function cleanChallenges(v: unknown): Challenge[] {
  if (!Array.isArray(v)) return [];
  return v.filter(
    (c): c is Challenge =>
      !!c &&
      typeof c === 'object' &&
      typeof c.id === 'string' &&
      CHALLENGE_KINDS.includes(c.kind) &&
      typeof c.target === 'number' &&
      c.target > 0 &&
      typeof c.startAt === 'number' &&
      typeof c.days === 'number' &&
      c.days >= 1,
  );
}

/** Klarede udfordringer, nyeste først (#543). Udløbne og stoppede tæller ikke som klaret. */
export function finishedChallenges(state: Pick<AppState, 'challenges'>): Challenge[] {
  return (state.challenges ?? [])
    .filter((c) => !!c.completedAt && !c.cancelledAt)
    .sort((a, b) => b.completedAt! - a.completedAt!);
}

/** Udfordringer som en bestemt afsluttet træning bragte i mål – til fejringen på opsummeringen (#543) */
export function challengesCompletedBy(state: Pick<AppState, 'challenges' | 'history'>, workoutId: string): Challenge[] {
  const w = state.history.find((h) => h.id === workoutId);
  if (!w?.finishedAt) return [];
  return finishedChallenges(state).filter((c) => c.completedAt === w.finishedAt);
}

/** "12. dec. 2026" – datoen en udfordring blev klaret */
export function challengeDateText(at: number): string {
  return new Date(at).toLocaleDateString('da-DK', { day: 'numeric', month: 'short', year: 'numeric' });
}
