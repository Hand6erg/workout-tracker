// IDs, defaults, the initial state and basic set helpers.

import { SEED_EXERCISES, SEED_TEMPLATES } from '../seed';
import type { AppState, ExerciseKind, SetEntry, SetTag, Workout } from '../types';
import { DEFAULT_SET_TARGETS } from './muscles';

let counter = 0;
export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  counter += 1;
  return `${Date.now().toString(36)}-${counter}-${Math.random().toString(36).slice(2, 8)}`;
}

export const DEFAULT_BAR = 20;
export const DEFAULT_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];
/** Pund-stang og -skiver (#347) */
export const DEFAULT_BAR_LB = 45;
export const DEFAULT_PLATES_LB = [45, 35, 25, 10, 5, 2.5];
export const BAR_OPTIONS_KG = [20, 15, 10, 7, 5];
export const BAR_OPTIONS_LB = [45, 35, 25, 15];

export function initialState(): AppState {
  return {
    version: 1,
    exercises: SEED_EXERCISES,
    templates: SEED_TEMPLATES,
    history: [],
    active: null,
    editing: null,
    lastFinishedId: null,
    rest: null,
    interval: null,
    restSeconds: 90,
    barWeight: DEFAULT_BAR,
    plates: [...DEFAULT_PLATES],
    barWeightLb: DEFAULT_BAR_LB,
    platesLb: [...DEFAULT_PLATES_LB],
    bodyLog: [],
    weeklyGoal: 2,
    showHints: true,
    restSound: true,
    restVibrate: true,
    restNotify: false,
    keepAwake: true,
    showRpe: true,
    effortScale: 'rpe',
    unit: 'kg',
    showTimeLeft: true,
    theme: 'dark',
    largeText: false,
    autoJump: true,
    weightButtons: true,
    recapDismissed: null,
    yearReviewHidden: [],
    stallDismissed: {},
    favorites: [],
    keyLifts: [],
    droppedExercises: [],
    importMatches: {},
    gyms: [{ id: 'gym-default', name: 'Mit gym', barWeight: DEFAULT_BAR, plates: [...DEFAULT_PLATES], missingEquipment: [] }],
    activeGymId: 'gym-default',
    bodyWeight: null,
    setTargets: { ...DEFAULT_SET_TARGETS },
    trainingDays: [],
    goals: [],
    breaks: [],
    activities: [],
    activitiesCount: false,
    program: [],
    programSkip: { after: null, n: 0 },
    lastBackupAt: null,
    backupSnoozeUntil: null,
    starterCardDismissed: false,
    installPrompt: { dismissedAt: null, asks: 0, openDays: [] },
    forgottenSnoozed: {},
    onThisDayHidden: null,
    targetWeight: null,
    settingsAt: 0,
    deleted: {},
  };
}

/* ---------- Beregninger ---------- */

export function num(v: string): number {
  const n = parseFloat(v.replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

/** Estimeret 1RM med Epley-formlen. 1 rep = selve vægten. */
export function estimate1RM(weight: number, reps: number): number {
  if (weight <= 0 || reps <= 0) return 0;
  if (reps === 1) return weight;
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}

/** Udført arbejdssæt (ikke opvarmning) */
export function isWorkSet(s: SetEntry): boolean {
  return s.done && !s.warmup;
}

/** Drop-sæt (#243): et lettere sæt lige efter et tungt – tæller i volumen, men ikke som rekord eller "sidste gang" */
export function isDropSet(s: SetEntry): boolean {
  return s.tag === 'drop';
}

/** Udført hovedsæt: arbejdssæt, der ikke er drop-sæt (#243). Bruges til rekorder, forslag, "Forrige" og "vs. sidst". */
export function isMainSet(s: SetEntry): boolean {
  return isWorkSet(s) && !isDropSet(s);
}

/** Bogstav og dansk navn for et sæt-mærke (#243) */
export const SET_TAGS: Record<SetTag, { letter: string; name: string }> = {
  drop: { letter: 'D', name: 'Drop-sæt' },
  failure: { letter: 'F', name: 'Til failure' },
  amrap: { letter: 'A', name: 'AMRAP' },
};

export function setTagInfo(tag: SetTag | undefined): { letter: string; name: string } | null {
  return tag && tag in SET_TAGS ? SET_TAGS[tag] : null;
}

/** Hvilken nummerrække et sæt hører til (#244): opvarmning (O), drop-sæt (D) eller arbejdssæt (1, 2, 3 …) */
export type SetKind = 'warmup' | 'drop' | 'work';
export function setKind(s: SetEntry): SetKind {
  return s.warmup ? 'warmup' : isDropSet(s) ? 'drop' : 'work';
}

/**
 * Nummer og visning for sættet på plads `idx` (#244): arbejdssæt tælles 1, 2, 3 … uden opvarmning og drop-sæt,
 * så "Forrige" passer. Mærkede sæt viser deres bogstav (O / D / F / A) i stedet for tallet.
 */
export function setLabel(sets: SetEntry[], idx: number): { kind: SetKind; no: number; text: string } {
  const s = sets[idx];
  const kind = setKind(s);
  const no = sets.slice(0, idx).filter((x) => setKind(x) === kind).length + 1;
  const text = s.warmup ? 'O' : (setTagInfo(s.tag)?.letter ?? String(no));
  return { kind, no, text };
}

/** Vægt til et drop-sæt (#243): ~20 % lettere, rundet til nærmeste 2,5 kg, aldrig under 0. Tom vægt → tom. */
export function dropSetWeight(weight: string): string {
  if (!weight.trim()) return '';
  const w = Math.max(0, Math.round((num(weight) * 0.8) / 2.5) * 2.5);
  return String(w).replace('.', ',');
}

/** Tids- eller distancesæt (#133): har sekunder eller meter, men ingen reps */
export function isTimedSet(s: SetEntry): boolean {
  return !s.reps.trim() && ((s.seconds ?? '').trim() !== '' || (s.meters ?? '').trim() !== '');
}

/** Løftet vægt i et sæt. Tids- og distancesæt tæller ikke med (#136). */
export function setVolume(s: SetEntry): number {
  if (isTimedSet(s)) return 0;
  return num(s.weight) * totalReps(s);
}

/* ---------- Venstre og højre side (#395) ---------- */

/** Reps for venstre og højre side, når begge er udfyldt med et tal > 0. Ellers null (et almindeligt sæt). */
export function sideReps(s: Pick<SetEntry, 'repsLeft' | 'repsRight'>): { left: number; right: number } | null {
  const left = num(s.repsLeft ?? '');
  const right = num(s.repsRight ?? '');
  return left > 0 && right > 0 ? { left, right } : null;
}

/** Reps i alt i et sæt: begge sider lagt sammen for et V/H-sæt, ellers `reps` */
export function totalReps(s: SetEntry): number {
  const sides = sideReps(s);
  return sides ? sides.left + sides.right : num(s.reps);
}

/**
 * Holder `reps` i takt med V/H-felterne (#395): `reps` er den svageste side, så 1RM, rekorder og
 * progressionsforslag regnes ud fra den. Er kun én side udfyldt, bruges den.
 */
export function withSideReps(s: SetEntry): SetEntry {
  if (s.repsLeft === undefined && s.repsRight === undefined) return s;
  const sides = sideReps(s);
  const reps = sides
    ? String(Math.min(sides.left, sides.right))
    : (s.repsLeft ?? '').trim() || (s.repsRight ?? '').trim();
  return reps === s.reps ? s : { ...s, reps };
}

/**
 * Ændring til et V/H-felt i træningen (#396). Skriver man i V, kopieres værdien til H, indtil H er
 * ændret for sig – så lige sider kun kræver én indtastning. Et sæt med kun `reps` (fx fra et forslag)
 * bruger `reps` som udgangspunkt for begge sider.
 */
export function sideRepsPatch(s: SetEntry, side: 'left' | 'right', value: string): Partial<SetEntry> {
  const left = s.repsLeft ?? s.reps;
  const right = s.repsRight ?? s.reps;
  if (side === 'right') return { repsLeft: left, repsRight: value };
  return { repsLeft: value, repsRight: right === left || !right.trim() ? value : right };
}

/** Tages øvelsen én side ad gangen? (#395) */
export function isUnilateral(state: Pick<AppState, 'exercises'>, exerciseId: string): boolean {
  return state.exercises.find((e) => e.id === exerciseId)?.unilateral === true;
}

export interface SideBalance {
  left: number;
  right: number;
  /** Den svageste side – null når forskellen er under 5 % (lige stærke) */
  weaker: 'left' | 'right' | null;
  /** Hvor meget svagere den svage side er, i hele procent */
  pct: number;
}

export const SIDE_BALANCE_DAYS = 28;
const SIDE_BALANCE_MIN_PCT = 5;

/**
 * Balance mellem siderne de sidste 4 uger (#395): samlede reps for venstre og højre side i arbejdssæt
 * med begge sider udfyldt. null = ingen sådanne sæt.
 */
export function sideBalance(history: Workout[], exerciseId: string, now: number): SideBalance | null {
  const since = now - SIDE_BALANCE_DAYS * 86_400_000;
  let left = 0;
  let right = 0;
  for (const w of history) {
    if (w.startedAt < since || w.startedAt > now) continue;
    for (const we of w.exercises) {
      if (we.exerciseId !== exerciseId) continue;
      for (const s of we.sets) {
        const sides = isWorkSet(s) ? sideReps(s) : null;
        if (!sides) continue;
        left += sides.left;
        right += sides.right;
      }
    }
  }
  if (!left || !right) return null;
  const pct = Math.round((1 - Math.min(left, right) / Math.max(left, right)) * 100);
  const weaker = pct < SIDE_BALANCE_MIN_PCT ? null : left < right ? 'left' : 'right';
  return { left, right, weaker, pct };
}

/** "Balance"-linjen på øvelsessiden (#397). null = ingen sæt med begge sider de sidste 4 uger. */
export function sideBalanceText(b: SideBalance | null): string | null {
  if (!b) return null;
  if (!b.weaker) return 'Begge sider lige stærke ✓';
  return `${b.weaker === 'right' ? 'Højre' : 'Venstre'} side ${b.pct} % svagere de sidste 4 uger`;
}

/** Tip på øvelseskortet i træningen (#397): start med den svage side, så den sætter tempoet. */
export function weakSideFirstHint(b: SideBalance | null): string | null {
  if (!b?.weaker) return null;
  return `Start med ${b.weaker === 'right' ? 'højre' : 'venstre'} side`;
}

export function workoutVolume(w: Workout): number {
  return w.exercises.reduce(
    (sum, ex) => sum + ex.sets.filter(isWorkSet).reduce((a, s) => a + setVolume(s), 0),
    0,
  );
}

export function doneSetCount(w: Workout): number {
  return w.exercises.reduce((n, ex) => n + ex.sets.filter((s) => s.done).length, 0);
}

/** Hvordan en øvelse logges (#133). Ukendte øvelser og øvelser uden type er vægt × reps. */
export function exerciseKind(state: Pick<AppState, 'exercises'>, exerciseId: string): ExerciseKind {
  const kind = state.exercises.find((e) => e.id === exerciseId)?.kind;
  return kind === 'time' || kind === 'distance' ? kind : 'reps';
}

/** Er sættets hovedfelt udfyldt? Reps for vægt × reps, sekunder for tid, meter for distance. */
export function isSetFilled(s: SetEntry, kind: ExerciseKind = 'reps'): boolean {
  const v = kind === 'time' ? s.seconds : kind === 'distance' ? s.meters : s.reps;
  return (v ?? '').trim() !== '';
}

/** Sæt der er udfyldt, men som ikke er krydset af */
export function uncheckedFilledCount(w: Workout, state?: Pick<AppState, 'exercises'>): number {
  return w.exercises.reduce(
    (n, ex) => n + ex.sets.filter((s) => !s.done && isSetFilled(s, state ? exerciseKind(state, ex.exerciseId) : 'reps')).length,
    0,
  );
}

/** Bedste sæt (højeste estimerede 1RM) for en øvelse i en træning */
export function bestSet(sets: SetEntry[]): SetEntry | null {
  let best: SetEntry | null = null;
  let bestScore = -1;
  for (const s of sets) {
    if (!isMainSet(s)) continue;
    const score = estimate1RM(num(s.weight), num(s.reps)) || num(s.reps) || num(s.meters ?? '') || num(s.seconds ?? '');
    if (score > bestScore) {
      best = s;
      bestScore = score;
    }
  }
  return best;
}
