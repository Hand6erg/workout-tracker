// Typo check (#443): spot sets that look like a typo ("800 kg" instead of 80) compared to your own history.

import type { AppState, SetEntry, WeightUnit, Workout } from '../types';
import { formatWeight } from './format';
import { exerciseKind, isWorkSet, num } from './core';

/** Et sæt, der ligner en tastefejl: feltet, den indtastede værdi og forslaget */
export interface SuspectFlag {
  field: 'weight' | 'reps';
  value: number;
  suggestion: number;
}

/** Et mistænkeligt sæt i Historik (#443) */
export interface SuspectHistorySet {
  workoutId: string;
  workoutName: string;
  startedAt: number;
  weId: string;
  exerciseId: string;
  set: SetEntry;
  flag: SuspectFlag;
}

/** Mindst så mange tidligere sæt af øvelsen, før et sæt kan markeres */
export const TYPO_MIN_EARLIER_SETS = 3;

interface EarlierStats {
  count: number;
  maxWeight: number;
  maxReps: number;
}

const emptyStats = (): EarlierStats => ({ count: 0, maxWeight: 0, maxReps: 0 });

function addSet(stats: EarlierStats, s: SetEntry): void {
  if (!isWorkSet(s)) return;
  stats.count++;
  stats.maxWeight = Math.max(stats.maxWeight, num(s.weight));
  stats.maxReps = Math.max(stats.maxReps, num(s.reps));
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Forslag til en vægt: delt med 10, eller med ét gentaget ciffer fjernet (1000 → 100) – det, der ligger tættest på din bedste vægt */
export function weightSuggestion(value: number, best: number): number {
  const candidates = [round1(value / 10)];
  const text = String(value);
  for (let i = 1; i < text.length; i++) {
    if (text[i] === text[i - 1] && /\d/.test(text[i])) {
      const n = Number(text.slice(0, i) + text.slice(i + 1));
      if (Number.isFinite(n) && n > 0) candidates.push(n);
    }
  }
  const off = (c: number) => Math.abs(Math.log(c / best));
  return candidates.reduce((a, b) => (off(b) < off(a) ? b : a));
}

function flagAgainst(stats: EarlierStats, set: SetEntry): SuspectFlag | null {
  if (set.warmup || set.confirmed || stats.count < TYPO_MIN_EARLIER_SETS) return null;
  const weight = num(set.weight);
  const best = stats.maxWeight;
  if (best > 0 && weight >= best * 3 && weight >= best + 20) {
    return { field: 'weight', value: weight, suggestion: weightSuggestion(weight, best) };
  }
  const reps = num(set.reps);
  if (stats.maxReps > 0 && reps >= stats.maxReps * 3 && reps >= 40) {
    return { field: 'reps', value: reps, suggestion: Math.max(1, Math.round(reps / 10)) };
  }
  return null;
}

/**
 * Ligner sættet en tastefejl (#443)? Sammenligner med dine egne arbejdssæt af øvelsen i færdige
 * træninger før `before`. Opvarmning, tid/distance og bekræftede sæt markeres aldrig.
 */
export function suspectSet(
  state: Pick<AppState, 'history' | 'exercises'>,
  exerciseId: string,
  set: SetEntry,
  before: number,
): SuspectFlag | null {
  if (exerciseKind(state, exerciseId) !== 'reps') return null;
  const stats = emptyStats();
  for (const w of state.history) {
    if (w.startedAt >= before) continue;
    for (const we of w.exercises) if (we.exerciseId === exerciseId) we.sets.forEach((s) => addSet(stats, s));
  }
  return flagAgainst(stats, set);
}

/** Alle mistænkelige sæt i Historik (#443), nyeste først – hvert sæt sammenlignes kun med sæt før det */
export function suspectSetsInHistory(state: Pick<AppState, 'history' | 'exercises'>): SuspectHistorySet[] {
  const ordered: Workout[] = [...state.history].sort((a, b) => a.startedAt - b.startedAt);
  const stats = new Map<string, EarlierStats>();
  const kinds = new Map<string, boolean>();
  const isReps = (id: string) => {
    if (!kinds.has(id)) kinds.set(id, exerciseKind(state, id) === 'reps');
    return kinds.get(id)!;
  };
  const found: SuspectHistorySet[] = [];
  let i = 0;
  while (i < ordered.length) {
    // Træninger med samme starttid sammenlignes ikke med hinanden
    let j = i;
    while (j < ordered.length && ordered[j].startedAt === ordered[i].startedAt) j++;
    const group = ordered.slice(i, j);
    for (const w of group) {
      for (const we of w.exercises) {
        if (!isReps(we.exerciseId)) continue;
        const st = stats.get(we.exerciseId) ?? emptyStats();
        for (const set of we.sets) {
          if (!set.done) continue;
          const flag = flagAgainst(st, set);
          if (flag) found.push({ workoutId: w.id, workoutName: w.name, startedAt: w.startedAt, weId: we.id, exerciseId: we.exerciseId, set, flag });
        }
      }
    }
    for (const w of group) {
      for (const we of w.exercises) {
        if (!stats.has(we.exerciseId)) stats.set(we.exerciseId, emptyStats());
        we.sets.forEach((s) => addSet(stats.get(we.exerciseId)!, s));
      }
    }
    i = j;
  }
  return found.sort((a, b) => b.startedAt - a.startedAt);
}

/** Rettelsen til et mistænkeligt sæt (#444): forslaget som ny vægt (kg-tekst med komma) eller nye reps */
export function suspectFixPatch(flag: SuspectFlag): Pick<SetEntry, 'weight'> | Pick<SetEntry, 'reps'> {
  return flag.field === 'weight'
    ? { weight: String(flag.suggestion).replace('.', ',') }
    : { reps: String(flag.suggestion) };
}

/** Forslaget som tekst (#444): "80 kg", "176,4 lb" eller "15 reps" */
export function suspectSuggestionText(flag: SuspectFlag, unit: WeightUnit = 'kg'): string {
  return flag.field === 'weight' ? formatWeight(flag.suggestion, unit) : `${flag.suggestion} reps`;
}
