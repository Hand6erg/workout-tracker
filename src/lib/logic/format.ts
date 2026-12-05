// Formatting of durations, weights, units, clocks and sets.

import type { SetEntry, WeightUnit, Workout } from '../types';
import { isMainSet, num, setTagInfo, sideReps } from './core';
import { cleanVariation } from './variations';

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(h ? 2 : 1, '0');
  const ss = String(s).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatKg(n: number): string {
  return `${Math.round(n * 10) / 10} kg`.replace('.', ',');
}

/* ---------- Pund (#344): data er altid i kg ---------- */

/** 1 lb i kg (international definition) */
export const KG_PER_LB = 0.45359237;

export function isWeightUnit(v: unknown): v is WeightUnit {
  return v === 'kg' || v === 'lb';
}

/** En vægt i kg vist i den valgte enhed, afrundet til 0,1 (fx 100 kg → 220,5 lb) */
export function toDisplay(kg: number, unit: WeightUnit): number {
  const v = unit === 'lb' ? kg / KG_PER_LB : kg;
  return Math.round(v * 10) / 10;
}

/**
 * En vægt indtastet i den valgte enhed som kg til gemning. Pund gemmes med 4 decimaler,
 * så fx 225 lb vises som 225 lb igen (102,0582 kg).
 */
export function fromDisplay(value: number, unit: WeightUnit): number {
  if (unit === 'kg') return value;
  return Math.round(value * KG_PER_LB * 10000) / 10000;
}

/** Tal med dansk komma og uden ",0" (fx 102.5 → "102,5", 225 → "225") */
export function displayNumber(n: number): string {
  return String(Math.round(n * 10) / 10).replace('.', ',');
}

/** En vægt i kg som tekst i den valgte enhed: "102,5 kg" eller "225 lb" */
export function formatWeight(kg: number, unit: WeightUnit = 'kg'): string {
  return unit === 'lb' ? `${displayNumber(toDisplay(kg, 'lb'))} lb` : formatKg(kg);
}

/**
 * Teksten i vægtfeltet i træningen (#345). Sættet gemmer kg; med lb vises vægten omregnet (225),
 * og en kg-værdi gemt fra pund (102.0582) vises afrundet (102,1). Almindelige kg-indtastninger vises som skrevet.
 */
export function weightInputText(kg: string, unit: WeightUnit): string {
  const t = kg.trim();
  if (!t) return '';
  if (unit === 'kg' && !/[.,]\d{3,}$/.test(t)) return kg;
  const n = parseFloat(t.replace(',', '.'));
  return Number.isFinite(n) ? displayNumber(toDisplay(n, unit)) : kg;
}

/** Det man skriver i vægtfeltet som kg-tekst til sættet (#345): kg gemmes som skrevet, lb omregnes. */
export function weightFromInput(text: string, unit: WeightUnit): string {
  if (unit === 'kg') return text;
  const t = text.trim();
  if (!t) return '';
  const n = parseFloat(t.replace(',', '.'));
  return Number.isFinite(n) ? String(fromDisplay(n, 'lb')) : text;
}

/** Sekunder som m:ss (fx 125 → "2:05") */
export function formatClock(seconds: number): string {
  const t = Math.max(0, Math.round(seconds));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

/** Læser en tid skrevet som "2:05" (m:ss) eller "125" (sekunder). Tom/ugyldig = null. */
export function parseClock(text: string): number | null {
  const m = /^\s*(\d+)\s*(?:[:.,]\s*(\d{0,2}))?\s*$/.exec(text);
  if (!m) return null;
  return m[2] === undefined ? Number(m[1]) : Number(m[1]) * 60 + Number(m[2] || 0);
}

/** Sekunder et kørende stopur har talt (0 hvis det ikke kører) */
export function stopwatchSeconds(s: SetEntry, now: number): number {
  return s.timerStartedAt ? Math.max(0, Math.round((now - s.timerStartedAt) / 1000)) : 0;
}

/** Stopper et kørende stopur: sekunderne skrives i sættet */
export function stopTimer(s: SetEntry, now: number): SetEntry {
  if (!s.timerStartedAt) return s;
  const { timerStartedAt: _t, ...rest } = s;
  return { ...rest, seconds: String(stopwatchSeconds(s, now)) };
}

/**
 * Vægtfeltet for en kropsvægtsøvelse som tekst (#208): "KV" (ingen ekstra), "KV +10" (vægtbælte)
 * eller "KV −20" (assistance).
 */
export function bodyweightText(weight: string, unit: WeightUnit = 'kg'): string {
  const extra = num(weight);
  if (!extra) return 'KV';
  const abs = unit === 'lb' ? displayNumber(toDisplay(Math.abs(extra), 'lb')) : String(Math.abs(extra)).replace('.', ',');
  return `KV ${extra > 0 ? '+' : '\u2212'}${abs}`;
}

/**
 * Sættet som tekst. Typen følger de udfyldte felter, så gamle sæt (kun reps) vises som før.
 * `bodyweight` = kropsvægtsøvelse: vises som "KV +10 × 8" (#208).
 */
export function formatSet(s: SetEntry, bodyweight = false, unit: WeightUnit = 'kg'): string {
  if ((s.meters ?? '').trim()) {
    const sec = num(s.seconds ?? '');
    return `${s.meters!.trim().replace('.', ',')} m${sec > 0 ? ` · ${formatClock(sec)}` : ''}`;
  }
  if ((s.seconds ?? '').trim() && !s.reps.trim()) return `${num(s.seconds!)} sek.`;
  // V/H-sæt (#395): "20 kg × 10/8 (V/H)"
  const sides = sideReps(s);
  const reps = sides ? `${sides.left}/${sides.right} (V/H)` : s.reps;
  if (bodyweight) return `${bodyweightText(s.weight, unit)} × ${reps}`;
  const w = num(s.weight);
  if (!w) return `${reps} reps`;
  return unit === 'lb' ? `${formatWeight(w, 'lb')} × ${reps}` : `${s.weight.replace('.', ',')} kg × ${reps}`;
}

/** Mærke-tekst efter et sæt i Historik og på øvelsessiden (#245), fx " (drop-sæt)". Tom for almindelige sæt. */
export function setTagSuffix(s: SetEntry): string {
  const name = setTagInfo(s.tag)?.name;
  if (!name) return '';
  return ` (${s.tag === 'amrap' ? name : name.toLowerCase()})`;
}

/** De seneste udførte sæt for en øvelse (fra historikken, nyeste først) */
export function previousSets(history: Workout[], exerciseId: string, skipDeload = false): SetEntry[] {
  if (skipDeload) {
    // Let uge (#362): sammenlign med seneste normale træning; findes kun lette uger, bruges de
    const normal = previousSets(history.filter((w) => !w.deload), exerciseId);
    if (normal.length) return normal;
  }
  for (const w of history) {
    const ex = w.exercises.find((e) => e.exerciseId === exerciseId);
    if (ex) {
      const done = ex.sets.filter(isMainSet);
      if (done.length) return done;
    }
  }
  return [];
}

/** Samme variant (#481)? Store/små bogstaver og mellemrum tæller ikke. Ingen variant = standardudgaven. */
export function sameVariation(e: { variation?: string }, variation: string): boolean {
  return cleanVariation(e.variation).toLowerCase() === cleanVariation(variation).toLowerCase();
}

/** Historikken med kun de forekomster af øvelsen, der har varianten (#481). Andre øvelser er uændrede. */
export function onlyVariation(history: Workout[], exerciseId: string, variation: string): Workout[] {
  return history.map((w) =>
    w.exercises.some((e) => e.exerciseId === exerciseId && !sameVariation(e, variation))
      ? { ...w, exercises: w.exercises.filter((e) => e.exerciseId !== exerciseId || sameVariation(e, variation)) }
      : w,
  );
}

/**
 * Variant-filter på øvelsessiden (#482): null = "Alle", '' = "Standard", ellers en variant.
 * Giver historikken med kun de forekomster af øvelsen, der passer til filteret.
 */
export function historyForVariation(history: Workout[], exerciseId: string, filter: string | null): Workout[] {
  return filter === null ? history : onlyVariation(history, exerciseId, filter);
}

/**
 * De seneste sæt for en øvelse i en bestemt variant (#481). Uden historik i varianten bruges standardudgaven,
 * når `fallback` er slået til. Uden variationer i historikken er resultatet det samme som previousSets.
 */
export function previousSetsOfVariation(
  history: Workout[],
  exerciseId: string,
  variation: string | undefined,
  { skipDeload = false, fallback = true }: { skipDeload?: boolean; fallback?: boolean } = {},
): SetEntry[] {
  const v = cleanVariation(variation);
  const same = previousSets(onlyVariation(history, exerciseId, v), exerciseId, skipDeload);
  if (same.length || !v || !fallback) return same;
  return previousSets(onlyVariation(history, exerciseId, ''), exerciseId, skipDeload);
}

/**
 * "Forrige" sæt for en øvelse i en træning: fra den gentagne træning (#149), ellers seneste gang.
 * Med en variant (#481): seneste gang i samme variant, ellers standardudgaven.
 */
export function previousSetsFor(
  history: Workout[],
  w: Pick<Workout, 'id' | 'repeatOf'> | null | undefined,
  exerciseId: string,
  variation?: string,
): SetEntry[] {
  if (w?.repeatOf) {
    const src = history.find((h) => h.id === w.repeatOf && h.id !== w.id);
    const sets = src?.exercises.find((e) => e.exerciseId === exerciseId && sameVariation(e, variation ?? ''))?.sets.filter(isMainSet) ?? [];
    if (sets.length) return sets;
  }
  return previousSetsOfVariation(history, exerciseId, variation);
}
