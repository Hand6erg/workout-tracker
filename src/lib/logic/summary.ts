// Month recap, workout summary, "vs. last time" and share cards.

import type { AppState, ExerciseKind, Muscle, SetEntry, WeightUnit, Workout } from '../types';
import { doneSetCount, exerciseKind, isDropSet, isMainSet, isWorkSet, num, setVolume, workoutVolume } from './core';
import { formatDuration, formatWeight, sameVariation, toDisplay } from './format';
import { recordCount, recordsInMonth, workoutRecords, workoutsInMonth } from './records';
import type { RecordKind } from './records';
import { loadedState, withLoads } from './milestones';
import { workoutDuration } from './reducer';
import { cleanVariation, exerciseLabel, workoutVariation } from './variations';

/* ---------- Månedens opsummering (#168) ---------- */

export interface MonthStats {
  workouts: number;
  /** Samlet træningstid i ms (pauser tæller ikke med) */
  durationMs: number;
  /** Løftet vægt i kg (udførte arbejdssæt) */
  volume: number;
  /** Rekorder 🏆 sat i måneden */
  records: number;
  /** Muskelgruppen med flest arbejdssæt (null = ingen sæt) */
  topMuscle: Muscle | null;
  /** Øvelsen med flest arbejdssæt */
  favourite: { exerciseId: string; name: string; sets: number } | null;
  /** Flest træningsdage i træk */
  longestStreak: number;
}

export interface MonthRecap extends MonthStats {
  year: number;
  /** 0 = januar */
  month: number;
  /** "2026-10" */
  key: string;
  /** Samme tal for måneden før */
  previous: MonthStats;
  /** Træninger i forhold til måneden før (+3 / -1) */
  workoutsDiff: number;
  /** Ændring i volumen i hele procent (null når måneden før var tom) */
  volumeChangePct: number | null;
}

/** "2026-10" for oktober 2026 (month: 0 = januar) */
export function monthKey(year: number, month: number): string {
  const d = new Date(year, month, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function monthStats(state: AppState, year: number, month: number): MonthStats {
  state = loadedState(state);
  const list = workoutsInMonth(state, year, month);
  const ex = new Map(state.exercises.map((e) => [e.id, e]));
  const muscleSets = new Map<Muscle, number>();
  const exSets = new Map<string, number>();
  const days = new Set<number>();
  let durationMs = 0;
  let volume = 0;
  for (const w of list) {
    durationMs += workoutDuration(w, w.finishedAt ?? w.startedAt);
    volume += workoutVolume(w);
    days.add(new Date(w.startedAt).getDate());
    for (const we of w.exercises) {
      const n = we.sets.filter(isWorkSet).length;
      if (!n) continue;
      exSets.set(we.exerciseId, (exSets.get(we.exerciseId) ?? 0) + n);
      const m = ex.get(we.exerciseId)?.muscle;
      if (m) muscleSets.set(m, (muscleSets.get(m) ?? 0) + n);
    }
  }
  const top = <K>(m: Map<K, number>): [K, number] | null =>
    [...m.entries()].reduce<[K, number] | null>((best, e) => (!best || e[1] > best[1] ? e : best), null);
  const topMuscle = top(muscleSets);
  const fav = top(exSets);
  let longestStreak = 0;
  let run = 0;
  for (let day = 1; day <= 31; day++) {
    run = days.has(day) ? run + 1 : 0;
    longestStreak = Math.max(longestStreak, run);
  }
  return {
    workouts: list.length,
    durationMs,
    volume,
    records: recordsInMonth(state, year, month),
    topMuscle: topMuscle?.[0] ?? null,
    favourite: fav ? { exerciseId: fav[0], name: ex.get(fav[0])?.name ?? fav[0], sets: fav[1] } : null,
    longestStreak,
  };
}

/** Månedens opsummering (#168): tal for måneden (0 = januar) og sammenligning med måneden før */
export function monthRecap(state: AppState, year: number, month: number): MonthRecap {
  const d = new Date(year, month, 1);
  const prev = new Date(d.getFullYear(), d.getMonth() - 1, 1);
  const stats = monthStats(state, d.getFullYear(), d.getMonth());
  const previous = monthStats(state, prev.getFullYear(), prev.getMonth());
  return {
    ...stats,
    year: d.getFullYear(),
    month: d.getMonth(),
    key: monthKey(d.getFullYear(), d.getMonth()),
    previous,
    workoutsDiff: stats.workouts - previous.workouts,
    volumeChangePct: previous.volume > 0 ? Math.round(((stats.volume - previous.volume) / previous.volume) * 100) : null,
  };
}

/** Antal dage ind i en ny måned, hvor sidste måneds opsummering vises i Historik (#169) */
export const RECAP_DAYS = 7;

/**
 * Sidste måneds opsummering, hvis den skal vises øverst i Historik (#169):
 * kun de første 7 dage af en ny måned, kun hvis måneden havde træninger, og ikke hvis brugeren har lukket den.
 */
export function recapToShow(state: AppState, now: number): MonthRecap | null {
  const d = new Date(now);
  if (d.getDate() > RECAP_DAYS) return null;
  const r = monthRecap(state, d.getFullYear(), d.getMonth() - 1);
  if (!r.workouts || state.recapDismissed === r.key) return null;
  return r;
}

/** Navnet på en måned på dansk (0 = januar) */
export function monthNameDa(month: number): string {
  return MONTHS_DA[((month % 12) + 12) % 12];
}

/** Samlet træningstid som "5 t 20 min" / "45 min" */
export function formatTotalTime(ms: number): string {
  const mins = Math.round(ms / 60000);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h ? (m ? `${h} t ${m} min` : `${h} t`) : `${m} min`;
}

/** "+3 træninger" og "+12 % volumen" i forhold til måneden før (tom liste når måneden før var tom) */
export function recapChangeTexts(r: MonthRecap): string[] {
  if (!r.previous.workouts) return [];
  const sign = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '±');
  const out = [`${sign(r.workoutsDiff)}${Math.abs(r.workoutsDiff)} ${Math.abs(r.workoutsDiff) === 1 ? 'træning' : 'træninger'}`];
  if (r.volumeChangePct !== null) out.push(`${sign(r.volumeChangePct)}${Math.abs(r.volumeChangePct)} % volumen`);
  return out;
}

/* ---------- Opsummering af en træning (#142) ---------- */

export interface WorkoutSummary {
  workoutId: string;
  name: string;
  startedAt: number;
  /** Varighed i ms (pauser tæller ikke med) */
  durationMs: number;
  /** Løftet vægt i kg (udførte arbejdssæt) */
  volume: number;
  /** Udførte sæt */
  sets: number;
  /** Nye rekorder pr. øvelse i denne træning */
  records: { exerciseId: string; name: string; kinds: RecordKind[] }[];
  recordCount: number;
  /** Ændring i volumen i hele procent siden sidste træning fra samme skabelon (null = intet at sammenligne med) */
  volumeChangePct: number | null;
  previousVolume: number | null;
  /** Løftemål nået i denne træning (#201) */
  goals: { goalId: string; exerciseId: string; name: string; weight: number; reps: number }[];
}

/** Den seneste afsluttede træning fra samme skabelon før `w` */
function previousFromTemplate(history: Workout[], w: Workout): Workout | null {
  if (!w.templateId) return null;
  const earlier = history
    .filter((x) => x.id !== w.id && x.templateId === w.templateId && x.finishedAt && x.startedAt < w.startedAt)
    .sort((a, b) => b.startedAt - a.startedAt);
  // Let uge (#362): en let træning sammenlignes ikke med – medmindre der kun er lette træninger
  return earlier.find((x) => !x.deload) ?? earlier[0] ?? null;
}

/** Opsummering af en afsluttet træning: varighed, volumen, sæt, nye rekorder og sammenligning med sidst */
export function workoutSummary(state: AppState, workoutId: string): WorkoutSummary | null {
  state = loadedState(state);
  const w = state.history.find((x) => x.id === workoutId);
  if (!w) return null;
  const names = new Map(state.exercises.map((e) => [e.id, e.name]));
  const recs = workoutRecords(state, w.id);
  const records = Object.entries(recs).map(([exerciseId, kinds]) => ({
    exerciseId,
    // Variant (#480): "Bænkpres · Pause", når øvelsen kun blev lavet i én variant
    name: exerciseLabel(names.get(exerciseId) ?? exerciseId, workoutVariation(w, exerciseId)),
    kinds,
  }));
  const volume = workoutVolume(w);
  const prev = previousFromTemplate(state.history, w);
  const previousVolume = prev ? workoutVolume(prev) : null;
  const volumeChangePct = previousVolume ? Math.round(((volume - previousVolume) / previousVolume) * 100) : null;
  return {
    workoutId: w.id,
    name: w.name,
    startedAt: w.startedAt,
    durationMs: workoutDuration(w, w.finishedAt ?? w.startedAt),
    volume,
    sets: doneSetCount(w),
    records,
    recordCount: recordCount(recs),
    volumeChangePct,
    previousVolume: previousVolume || null,
    goals: (state.goals ?? [])
      .filter((g) => g.achievedAt !== undefined && g.achievedAt === (w.finishedAt ?? w.startedAt) && w.exercises.some((we) => we.exerciseId === g.exerciseId))
      .map((g) => ({ goalId: g.id, exerciseId: g.exerciseId, name: names.get(g.exerciseId) ?? g.exerciseId, weight: g.weight, reps: g.reps })),
  };
}


/* ---------- Mod sidst (#175) ---------- */

export type VsStatus = 'up' | 'same' | 'down';

export interface VsLastRow {
  /** Øvelsen i den igangværende træning */
  weId: string;
  exerciseId: string;
  name: string;
  /** Hvad der sammenlignes: kg (vægt × reps), sekunder (tid) eller meter (distance) */
  unit: 'kg' | 'sek' | 'm';
  /** Udførte arbejdssæt indtil nu */
  doneSets: number;
  /** Alle arbejdssæt i øvelsen er krydset af (og der er mindst ét) */
  complete: boolean;
  /** Værdien denne gang (udførte arbejdssæt) */
  now: number;
  /** Værdien sidst for det samme antal sæt. null = øvelsen blev ikke lavet sidst (ingen sammenligning). */
  last: number | null;
  /** Hele sidste gang (alle arbejdssæt). null = øvelsen blev ikke lavet sidst. */
  lastTotal: number | null;
  /** Kun når alle sæt er krydset af og der er noget at sammenligne med */
  status: VsStatus | null;
}

export interface VsLastTime {
  /** Træningen, der sammenlignes med */
  previousId: string;
  previousDate: number;
  /** Samlet forskel i kg "på samme sted" (kun vægt × reps-øvelser med en sammenligning) */
  diffKg: number;
  /** Mindst ét arbejdssæt med en sammenligning er krydset af */
  started: boolean;
  rows: VsLastRow[];
}

function setValue(s: SetEntry, kind: ExerciseKind): number {
  if (kind === 'time') return num(s.seconds ?? '');
  if (kind === 'distance') return num(s.meters ?? '');
  return setVolume(s);
}

function compareValues(now: number, last: number): VsStatus {
  const d = Math.round((now - last) * 100) / 100;
  return d > 0 ? 'up' : d < 0 ? 'down' : 'same';
}

/**
 * Den igangværende træning mod sidste gang samme skabelon blev lavet (#175).
 * Pr. øvelse sammenlignes de udførte arbejdssæt med lige så mange arbejdssæt fra sidst ("på samme sted").
 * Opvarmningssæt tæller aldrig. Tids- og distanceøvelser sammenlignes i sekunder/meter og tæller ikke i kg.
 * null = ingen skabelon eller skabelonen er ikke lavet før.
 */
export function vsLastTime(state: AppState, workout: Workout | null): VsLastTime | null {
  if (!workout) return null;
  state = loadedState(state);
  workout = withLoads(state, workout);
  const prev = previousFromTemplate(state.history, workout);
  if (!prev) return null;
  const names = new Map(state.exercises.map((e) => [e.id, e.name]));
  const seen = new Map<string, number>();
  let diffKg = 0;
  let started = false;
  const rows: VsLastRow[] = workout.exercises.map((we) => {
    // Samme øvelse flere gange: n'te forekomst sammenlignes med n'te forekomst sidst – i samme variant (#481)
    const key = `${we.exerciseId}|${cleanVariation(we.variation).toLowerCase()}`;
    const occurrence = seen.get(key) ?? 0;
    seen.set(key, occurrence + 1);
    const kind = exerciseKind(state, we.exerciseId);
    const unit = kind === 'time' ? 'sek' : kind === 'distance' ? 'm' : 'kg';
    // Drop-sæt (#243) ændrer ikke "vs. sidst"
    const work = we.sets.filter((s) => !s.warmup && !isDropSet(s));
    const done = work.filter((s) => s.done);
    const complete = work.length > 0 && done.length === work.length;
    const now = done.reduce((a, s) => a + setValue(s, kind), 0);
    const lastWe = prev.exercises.filter((e) => e.exerciseId === we.exerciseId && sameVariation(e, we.variation ?? ''))[occurrence];
    const lastSets = lastWe ? lastWe.sets.filter(isMainSet) : [];
    let last: number | null = null;
    let status: VsStatus | null = null;
    const lastTotal = lastSets.length ? lastSets.reduce((a, s) => a + setValue(s, kind), 0) : null;
    if (lastSets.length) {
      // Når øvelsen er færdig, sammenlignes med hele sidste gang – ellers med de første sæt
      const compared = complete ? lastSets : lastSets.slice(0, done.length);
      last = compared.reduce((a, s) => a + setValue(s, kind), 0);
      if (done.length) {
        started = true;
        if (kind === 'reps') diffKg += now - last;
      }
      if (complete) {
        // Ren kropsvægt (0 kg begge gange): sammenlign reps i stedet
        const repsOnly = kind === 'reps' && now === 0 && last === 0;
        status = repsOnly
          ? compareValues(done.reduce((a, s) => a + num(s.reps), 0), lastSets.reduce((a, s) => a + num(s.reps), 0))
          : compareValues(now, last);
      }
    }
    return { weId: we.id, exerciseId: we.exerciseId, name: names.get(we.exerciseId) ?? we.exerciseId, unit, doneSets: done.length, complete, now, last, lastTotal, status };
  });
  return { previousId: prev.id, previousDate: prev.startedAt, diffKg: Math.round(diffKg * 100) / 100, started, rows };
}

function vsValueText(n: number, unit: VsLastRow['unit'], weightUnit: WeightUnit = 'kg'): string {
  if (unit === 'kg' && weightUnit === 'lb') return `${toDisplay(n, 'lb').toLocaleString('da-DK', { maximumFractionDigits: 1 })} lb`;
  const v = (Math.round(n * 10) / 10).toLocaleString('da-DK', { maximumFractionDigits: 1 });
  return unit === 'sek' ? `${v} sek.` : `${v} ${unit}`;
}

/**
 * Teksten i "Mod sidst"-oversigten for én øvelse (#177): denne gang / sidst.
 * Ikke lavet sidst → "Ny i dag". Ikke startet endnu → "–" denne gang og hele sidste gang.
 */
export function vsRowCells(row: VsLastRow, weightUnit: WeightUnit = 'kg'): { now: string; last: string } {
  const now = row.doneSets ? vsValueText(row.now, row.unit, weightUnit) : '–';
  if (row.last === null || row.lastTotal === null) return { now, last: 'Ny i dag' };
  return { now, last: vsValueText(row.doneSets ? row.last : row.lastTotal, row.unit, weightUnit) };
}
export const MONTHS_DA = ['januar', 'februar', 'marts', 'april', 'maj', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'december'];

/** Navne på rekordtyper, som de vises for brugeren */
export const RECORD_NAMES: Record<RecordKind, string> = {
  heaviest: 'tungeste vægt',
  '1rm': 'estimeret 1RM',
  reps: 'flest reps',
  hold: 'længste hold',
  distance: 'længste distance',
  pace: 'hurtigste tid',
};

/** "+25 % volumen siden sidst" (null når der ikke er noget at sammenligne med) */
export function volumeChangeText(pct: number | null): string | null {
  if (pct === null) return null;
  return `${pct > 0 ? '+' : pct < 0 ? '−' : '±'}${Math.abs(pct)} % volumen siden sidst`;
}

export interface ShareCard {
  app: string;
  date: string;
  title: string;
  stats: { label: string; value: string }[];
  change: string | null;
  records: string[];
  fileName: string;
}

/** Teksten til delebilledet af en opsummering (#144) – ren funktion, så den kan testes */
export function shareCardLines(s: WorkoutSummary, unit: WeightUnit = 'kg'): ShareCard {
  const d = new Date(s.startedAt);
  const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return {
    app: 'Løft',
    date: `${d.getDate()}. ${MONTHS_DA[d.getMonth()]} ${d.getFullYear()}`,
    title: s.name,
    stats: [
      { label: 'Tid', value: formatDuration(s.durationMs) },
      { label: 'Volumen', value: formatWeight(s.volume, unit) },
      { label: 'Sæt', value: `${s.sets} sæt` },
      { label: 'Rekorder', value: String(s.recordCount) },
    ],
    change: volumeChangeText(s.volumeChangePct),
    records: [
      ...(s.goals ?? []).map((g) => `🎯 Mål nået: ${g.name} ${formatWeight(g.weight, unit)} × ${g.reps}`),
      ...s.records.map((r) => `🏆 ${r.name} – ${r.kinds.map((k) => RECORD_NAMES[k]).join(', ')}`),
    ],
    fileName: `loeft-${iso}.png`,
  };
}
