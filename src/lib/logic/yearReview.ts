// Year review and its slides.

import type { AppState, WeightUnit, Workout } from '../types';
import { estimate1RM, exerciseKind, isMainSet, isTimedSet, isWorkSet, num, workoutVolume } from './core';
import { formatWeight } from './format';
import { addToRecords, brokenKinds, recordsFrom, validSets } from './records';
import type { PersonalRecords, RecordKind } from './records';
import { formatTotalTime, monthNameDa } from './summary';
import { yearHeatmap } from './calendar';
import { loadedState } from './milestones';
import { dayStart } from './muscles';
import { formatTons } from './stats';
import { workoutDuration } from './reducer';

/* ---------- Dit træningsår (#307) ---------- */

/** Ting at sammenligne årets løftede vægt med, tungeste først (kg pr. stk.) */
export const VOLUME_COMPARISONS: { kg: number; one: string; many: string; icon: string }[] = [
  { kg: 150_000, one: 'blåhval', many: 'blåhvaler', icon: '🐋' },
  { kg: 6_000, one: 'elefant', many: 'elefanter', icon: '🐘' },
  { kg: 1_500, one: 'bil', many: 'biler', icon: '🚗' },
  { kg: 500, one: 'hest', many: 'heste', icon: '🐎' },
  { kg: 75, one: 'vaskemaskine', many: 'vaskemaskiner', icon: '🧺' },
  { kg: 7, one: 'bowlingkugle', many: 'bowlingkugler', icon: '🎳' },
];

export interface VolumeComparison {
  count: number;
  /** "elefanter" / "elefant" */
  name: string;
  icon: string;
  /** "= 4 elefanter" */
  text: string;
}

/** Sjov sammenligning af en vægt: den tungeste ting, der giver mindst 1 stk. (1–999). null under 7 kg. */
export function volumeComparison(kg: number): VolumeComparison | null {
  for (const c of VOLUME_COMPARISONS) {
    const count = Math.round(kg / c.kg);
    if (count < 1) continue;
    if (count > 999 && c !== VOLUME_COMPARISONS[0]) return null;
    const name = count === 1 ? c.one : c.many;
    return { count, name, icon: c.icon, text: `= ${count.toLocaleString('da-DK')} ${name}` };
  }
  return null;
}

export interface YearReview {
  year: number;
  workouts: number;
  /** Samlet træningstid i ms (pauser tæller ikke med) */
  durationMs: number;
  /** Løftet vægt i kg (arbejdssæt; kropsvægtsøvelser tæller med kropsvægten) */
  volume: number;
  comparison: VolumeComparison | null;
  /** Dage med mindst én træning */
  trainingDays: number;
  /** Øvelsen i flest træninger (ved lighed flest arbejdssæt) */
  favourite: { exerciseId: string; name: string; workouts: number; sets: number } | null;
  /** Måneden med mest løftet vægt (0 = januar) */
  strongestMonth: { month: number; name: string; volume: number } | null;
  /** Rekorder 🏆 sat i året (samme optælling som under træningen) */
  records: number;
  /** Årets største 1RM-rekord: det største spring i estimeret 1RM (kun vægt × reps-øvelser) */
  biggestRecord: { exerciseId: string; name: string; from: number; to: number; date: number } | null;
  /** Flest ISO-uger i træk med mindst én træning inden for året */
  longestWeekStreak: number;
  /** Op til 3 øvelser med højest estimeret 1RM ved årets slutning: bedste e1RM i første træningsmåned mod hele året */
  liftGrowth: LiftGrowth[];
}

export interface LiftGrowth {
  exerciseId: string;
  name: string;
  /** Bedste e1RM i den første måned øvelsen blev trænet i året */
  start: number;
  /** Bedste e1RM i hele året */
  end: number;
  /** Fremgang i hele procent */
  pct: number;
}

/** Rekorder sat i `year` i én gennemgang af hele historikken (ældste først) */
function yearRecords(state: AppState, year: number): Pick<YearReview, 'records' | 'biggestRecord'> {
  const names = new Map(state.exercises.map((e) => [e.id, e.name]));
  const prev = new Map<string, PersonalRecords>();
  let records = 0;
  let biggestRecord: YearReview['biggestRecord'] = null;
  for (const w of [...state.history].sort((a, b) => a.startedAt - b.startedAt)) {
    const inYear = new Date(w.startedAt).getFullYear() === year;
    const kinds = new Map<string, Set<RecordKind>>();
    for (const we of w.exercises) {
      const kind = exerciseKind(state, we.exerciseId);
      for (const s of validSets(we.sets, w.startedAt, kind)) {
        const r = prev.get(we.exerciseId);
        if (inYear && r) {
          const broken = brokenKinds(r, s, kind);
          if (broken.length) {
            const set = kinds.get(we.exerciseId) ?? new Set<RecordKind>();
            for (const k of broken) set.add(k);
            kinds.set(we.exerciseId, set);
          }
          if (broken.includes('1rm') && r.best1RM) {
            const to = estimate1RM(s.weight, s.reps);
            if (!biggestRecord || to - r.best1RM.value > biggestRecord.to - biggestRecord.from)
              biggestRecord = { exerciseId: we.exerciseId, name: names.get(we.exerciseId) ?? we.exerciseId, from: r.best1RM.value, to, date: w.startedAt };
          }
        }
        if (r) addToRecords(r, s);
        else prev.set(we.exerciseId, recordsFrom([s]));
      }
    }
    for (const set of kinds.values()) records += set.size;
  }
  return { records, biggestRecord };
}

/** Hvordan de stærkeste løft voksede i året (op til 3, højeste e1RM først) */
function yearLiftGrowth(state: AppState, list: Workout[]): LiftGrowth[] {
  const names = new Map(state.exercises.map((e) => [e.id, e.name]));
  const per = new Map<string, { firstMonth: number; start: number; end: number; workouts: Set<string> }>();
  for (const w of [...list].sort((a, b) => a.startedAt - b.startedAt)) {
    const month = new Date(w.startedAt).getMonth();
    for (const we of w.exercises) {
      if (exerciseKind(state, we.exerciseId) !== 'reps') continue;
      let best = 0;
      for (const s of we.sets) if (isMainSet(s) && !isTimedSet(s)) best = Math.max(best, estimate1RM(num(s.weight), num(s.reps)));
      if (best <= 0) continue;
      const e = per.get(we.exerciseId) ?? { firstMonth: month, start: 0, end: 0, workouts: new Set<string>() };
      if (month === e.firstMonth) e.start = Math.max(e.start, best);
      e.end = Math.max(e.end, best);
      e.workouts.add(w.id);
      per.set(we.exerciseId, e);
    }
  }
  return [...per.entries()]
    .filter(([, e]) => e.workouts.size > 1)
    .sort((a, b) => b[1].end - a[1].end)
    .slice(0, 3)
    .map(([exerciseId, e]) => ({
      exerciseId,
      name: names.get(exerciseId) ?? exerciseId,
      start: e.start,
      end: e.end,
      pct: Math.round(((e.end - e.start) / e.start) * 100),
    }));
}

/** Afsluttede træninger i et kalenderår */
function workoutsInYear(history: Workout[], year: number): Workout[] {
  return history.filter((w) => new Date(w.startedAt).getFullYear() === year);
}

/** Årets træning (#307): tal for alle afsluttede træninger i `year`. Intet gemmes – alt beregnes fra historikken. */
export function yearReview(state: AppState, year: number): YearReview {
  state = loadedState(state);
  const list = workoutsInYear(state.history, year);
  const names = new Map(state.exercises.map((e) => [e.id, e.name]));
  const exStats = new Map<string, { workouts: number; sets: number }>();
  const monthVolume = new Array<number>(12).fill(0);
  const days = new Set<number>();
  let durationMs = 0;
  let volume = 0;
  for (const w of list) {
    durationMs += workoutDuration(w, w.finishedAt ?? w.startedAt);
    const v = workoutVolume(w);
    volume += v;
    monthVolume[new Date(w.startedAt).getMonth()] += v;
    days.add(dayStart(w.startedAt));
    const setsHere = new Map<string, number>();
    for (const we of w.exercises) {
      const n = we.sets.filter(isWorkSet).length;
      if (n) setsHere.set(we.exerciseId, (setsHere.get(we.exerciseId) ?? 0) + n);
    }
    for (const [id, n] of setsHere) {
      const e = exStats.get(id) ?? { workouts: 0, sets: 0 };
      exStats.set(id, { workouts: e.workouts + 1, sets: e.sets + n });
    }
  }
  let favourite: YearReview['favourite'] = null;
  for (const [exerciseId, e] of exStats) {
    if (!favourite || e.workouts > favourite.workouts || (e.workouts === favourite.workouts && e.sets > favourite.sets))
      favourite = { exerciseId, name: names.get(exerciseId) ?? exerciseId, ...e };
  }
  const top = Math.max(...monthVolume);
  const month = monthVolume.indexOf(top);
  return {
    year,
    workouts: list.length,
    durationMs,
    volume,
    comparison: volumeComparison(volume),
    trainingDays: days.size,
    favourite,
    strongestMonth: top > 0 ? { month, name: monthNameDa(month), volume: top } : null,
    ...yearRecords(state, year),
    longestWeekStreak: yearHeatmap(state.history, year).longestWeekStreak,
    liftGrowth: yearLiftGrowth(state, list),
  };
}

/** Årene med mindst én afsluttet træning, nyeste først */
export function yearsWithWorkouts(state: Pick<AppState, 'history'>): number[] {
  return [...new Set(state.history.map((w) => new Date(w.startedAt).getFullYear()))].sort((a, b) => b - a);
}

/**
 * Året, hvis "Dit træningsår"-kort skal vises øverst i Historik (#309): i december det igangværende år,
 * i januar året der lige er slut. null resten af året, hvis året ikke har træninger, eller hvis kortet er skjult.
 */
export function yearReviewCardYear(state: Pick<AppState, 'history' | 'yearReviewHidden'>, now: number): number | null {
  const d = new Date(now);
  const month = d.getMonth();
  if (month !== 11 && month !== 0) return null;
  const year = month === 11 ? d.getFullYear() : d.getFullYear() - 1;
  if ((state.yearReviewHidden ?? []).includes(year)) return null;
  return yearsWithWorkouts(state).includes(year) ? year : null;
}

export interface YearSlide {
  id: 'intro' | 'volume' | 'favourite' | 'records' | 'streak' | 'month' | 'growth' | 'end';
  icon: string;
  title: string;
  /** Det store tal/navn midt på sliden */
  big: string;
  lines: string[];
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('da-DK')} ${n === 1 ? one : many}`;

/** Sliderne i "Dit træningsår"-historien (#309). Slides uden data springes over. */
export function yearReviewSlides(r: YearReview, unit: WeightUnit = 'kg'): YearSlide[] {
  const slides: YearSlide[] = [
    {
      id: 'intro',
      icon: '🎉',
      title: `Dit træningsår ${r.year}`,
      big: plural(r.workouts, 'træning', 'træninger'),
      lines: [`${formatTotalTime(r.durationMs)} under stangen`, `${plural(r.trainingDays, 'dag', 'dage')} med træning`],
    },
  ];
  if (r.volume > 0)
    slides.push({
      id: 'volume',
      icon: r.comparison?.icon ?? '🏋️',
      title: 'Du løftede i alt',
      big: formatTons(r.volume, unit),
      lines: r.comparison ? [`Det svarer til ${r.comparison.text.replace(/^= /, '')}`] : [],
    });
  if (r.favourite)
    slides.push({
      id: 'favourite',
      icon: '❤️',
      title: 'Din favoritøvelse',
      big: r.favourite.name,
      lines: [`${plural(r.favourite.workouts, 'træning', 'træninger')} · ${plural(r.favourite.sets, 'sæt', 'sæt')}`],
    });
  if (r.records > 0)
    slides.push({
      id: 'records',
      icon: '🏆',
      title: 'Nye rekorder',
      big: plural(r.records, 'rekord', 'rekorder'),
      lines: r.biggestRecord
        ? [`Største spring: ${r.biggestRecord.name}`, `${formatWeight(r.biggestRecord.from, unit)} → ${formatWeight(r.biggestRecord.to, unit)} (est. 1RM)`]
        : [],
    });
  if (r.longestWeekStreak > 0)
    slides.push({
      id: 'streak',
      icon: '🔥',
      title: 'Længste stime',
      big: plural(r.longestWeekStreak, 'uge', 'uger'),
      lines: ['i træk med mindst én træning'],
    });
  if (r.strongestMonth)
    slides.push({
      id: 'month',
      icon: '📅',
      title: 'Din stærkeste måned',
      big: r.strongestMonth.name,
      lines: [`${formatTons(r.strongestMonth.volume, unit)} løftet`],
    });
  if (r.liftGrowth.length)
    slides.push({
      id: 'growth',
      icon: '📈',
      title: 'Sådan voksede dine løft',
      big: `+${r.liftGrowth[0].pct} %`,
      lines: r.liftGrowth.map((g) => `${g.name}: ${formatWeight(Math.round(g.start), unit)} → ${formatWeight(Math.round(g.end), unit)} (+${g.pct} %)`),
    });
  slides.push({
    id: 'end',
    icon: '💪',
    title: 'Godt gået!',
    big: `${r.year} er i bogen`,
    lines: ['Tak fordi du mødte op. Vi ses under stangen!'],
  });
  return slides;
}

export interface YearShareCard {
  app: string;
  title: string;
  stats: { label: string; value: string }[];
  lines: string[];
  fileName: string;
}

/** Teksten til delebilledet "Mit træningsår" (#310) – ren funktion, så den kan testes */
export function yearShareCardLines(r: YearReview, unit: WeightUnit = 'kg'): YearShareCard {
  return {
    app: 'Løft',
    title: `Mit træningsår ${r.year}`,
    stats: [
      { label: 'Træninger', value: r.workouts.toLocaleString('da-DK') },
      { label: 'Tid', value: formatTotalTime(r.durationMs) },
      { label: 'Løftet', value: formatTons(r.volume, unit) },
      { label: 'Længste stime', value: plural(r.longestWeekStreak, 'uge', 'uger') },
    ],
    lines: [
      ...(r.favourite ? [`❤️ Favoritøvelse: ${r.favourite.name}`] : []),
      ...(r.records ? [`🏆 ${plural(r.records, 'rekord', 'rekorder')}`] : []),
      ...(r.comparison ? [`${r.comparison.icon} Det svarer til ${r.comparison.text.replace(/^= /, '')}`] : []),
    ],
    fileName: `loeft-traeningsaar-${r.year}.png`,
  };
}
