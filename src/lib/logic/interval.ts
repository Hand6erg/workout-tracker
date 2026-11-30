// Duration estimates, interval timers and finishers.

import type { AppState, Finisher, IntervalConfig, IntervalMode, IntervalRun, Workout } from '../types';
import { uid } from './core';
import { restFor } from './rest';
import { workoutDuration } from './reducer';

/* ---------- Estimeret træningstid (#279) ---------- */

/** Ca. tid for selve sættet (uden pause), når der ikke er historik */
export const SET_WORK_SECONDS = 40;
const MIN_REAL_WORKOUT_MS = 5 * 60_000;
const MAX_REAL_WORKOUT_MS = 4 * 3_600_000;

export interface DurationEstimate {
  /** Minutter, rundet til nærmeste 5 */
  minutes: number;
  /** 'history' = gennemsnit af dine seneste træninger, 'estimate' = regnet ud fra sæt og pauser */
  basis: 'history' | 'estimate';
}

export function roundTo5(min: number): number {
  return Math.max(5, Math.round(min / 5) * 5);
}

/**
 * Hvor lang tid en skabelon ca. tager (#279): gennemsnit af de seneste op til 5 afsluttede
 * træninger fra skabelonen (pauser fraregnet, under 5 min og over 4 timer ignoreres).
 * Uden historik: sæt × (≈40 sek + øvelsens pausetid); et supersæt holder kun én pause pr. runde.
 * null hvis skabelonen ikke findes eller er tom.
 */
export function templateDurationEstimate(state: AppState, templateId: string): DurationEstimate | null {
  const tpl = state.templates.find((t) => t.id === templateId);
  if (!tpl) return null;
  const recent = state.history
    .filter((w) => w.templateId === templateId && w.finishedAt)
    .map((w) => ({ at: w.startedAt, ms: workoutDuration(w, w.finishedAt!) }))
    .filter((d) => d.ms >= MIN_REAL_WORKOUT_MS && d.ms <= MAX_REAL_WORKOUT_MS)
    .sort((a, b) => b.at - a.at)
    .slice(0, 5);
  if (recent.length) {
    const avg = recent.reduce((n, d) => n + d.ms, 0) / recent.length;
    return { minutes: roundTo5(avg / 60_000), basis: 'history' };
  }
  if (!tpl.exercises.some((e) => e.sets > 0)) return null;
  let seconds = 0;
  const seenGroups = new Set<string>();
  for (const te of tpl.exercises) {
    seconds += te.sets * SET_WORK_SECONDS;
    if (!te.supersetId) {
      seconds += te.sets * restFor(state, te.exerciseId);
    } else if (!seenGroups.has(te.supersetId)) {
      seenGroups.add(te.supersetId);
      const group = tpl.exercises.filter((e) => e.supersetId === te.supersetId);
      const rounds = Math.max(...group.map((e) => e.sets));
      seconds += rounds * Math.max(...group.map((e) => restFor(state, e.exerciseId)));
    }
  }
  return { minutes: roundTo5(seconds / 60), basis: 'estimate' };
}

/**
 * Ca. minutter tilbage af den aktive træning (#279): sæt der mangler × tid pr. sæt.
 * Tid pr. sæt = gennemsnit i denne træning, når mindst 3 sæt er udført, ellers ≈40 sek + pausetid.
 * null når der ikke er en træning, eller alle sæt er udført.
 */
export function timeLeftEstimate(state: AppState, now: number): number | null {
  const w = state.active;
  if (!w) return null;
  const all = w.exercises.flatMap((we) => we.sets.map((s) => ({ we, s })));
  const left = all.filter((x) => !x.s.done);
  if (!left.length) return null;
  const doneCount = all.length - left.length;
  let seconds: number;
  if (doneCount >= 3) {
    seconds = (workoutDuration(w, now) / 1000 / doneCount) * left.length;
  } else {
    seconds = left.reduce((n, x) => n + SET_WORK_SECONDS + restFor(state, x.we.exerciseId), 0);
  }
  return Math.max(1, Math.round(seconds / 60));
}

/* ---------- Intervaltimer til finishers (#329) ---------- */

export const INTERVAL_MODES: IntervalMode[] = ['emom', 'tabata', 'amrap'];
export type { IntervalConfig, IntervalMode };

export const INTERVAL_DEFAULTS: Record<IntervalMode, IntervalConfig> = {
  emom: { mode: 'emom', minutes: 10, workSeconds: 60, restSeconds: 0, rounds: 10 },
  tabata: { mode: 'tabata', minutes: 4, workSeconds: 20, restSeconds: 10, rounds: 8 },
  amrap: { mode: 'amrap', minutes: 12, workSeconds: 0, restSeconds: 0, rounds: 1 },
};

/** Grænser for felterne pr. tilstand: [min, max] */
export const INTERVAL_LIMITS = {
  minutes: [1, 60],
  emomWorkSeconds: [10, 60],
  workSeconds: [5, 300],
  restSeconds: [0, 300],
  rounds: [1, 50],
} as const;

function clampInt(v: unknown, [lo, hi]: readonly [number, number], fallback: number): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(hi, Math.max(lo, Math.round(n)));
}

/** Gør vilkårlige (gemte/indtastede) indstillinger gyldige: ukendt tilstand → EMOM, tal klemmes ind i grænserne. */
export function cleanIntervalConfig(raw: unknown): IntervalConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof IntervalConfig, unknown>>;
  const mode: IntervalMode = INTERVAL_MODES.includes(r.mode as IntervalMode) ? (r.mode as IntervalMode) : 'emom';
  const d = INTERVAL_DEFAULTS[mode];
  const minutes = clampInt(r.minutes, INTERVAL_LIMITS.minutes, d.minutes);
  if (mode === 'emom') {
    const workSeconds = clampInt(r.workSeconds, INTERVAL_LIMITS.emomWorkSeconds, d.workSeconds);
    return { mode, minutes, workSeconds, restSeconds: 60 - workSeconds, rounds: minutes };
  }
  if (mode === 'tabata') {
    const workSeconds = clampInt(r.workSeconds, INTERVAL_LIMITS.workSeconds, d.workSeconds);
    const restSeconds = clampInt(r.restSeconds, INTERVAL_LIMITS.restSeconds, d.restSeconds);
    const rounds = clampInt(r.rounds, INTERVAL_LIMITS.rounds, d.rounds);
    const total = rounds * (workSeconds + restSeconds) - restSeconds;
    return { mode, minutes: Math.max(1, Math.ceil(total / 60)), workSeconds, restSeconds, rounds };
  }
  return { mode, minutes, workSeconds: minutes * 60, restSeconds: 0, rounds: 1 };
}

export type IntervalPhase = 'work' | 'rest';

interface IntervalSegment {
  round: number;
  phase: IntervalPhase;
  start: number;
  end: number;
}

/** Hele forløbet som faser i sekunder fra start. Tabata slutter på sidste arbejdsperiode (ingen pause bagefter). */
function intervalSegments(config: IntervalConfig): IntervalSegment[] {
  const c = cleanIntervalConfig(config);
  const segs: IntervalSegment[] = [];
  if (c.mode === 'amrap') return [{ round: 1, phase: 'work', start: 0, end: c.minutes * 60 }];
  let t = 0;
  for (let round = 1; round <= c.rounds; round++) {
    segs.push({ round, phase: 'work', start: t, end: t + c.workSeconds });
    t += c.workSeconds;
    const last = round === c.rounds;
    if (c.restSeconds > 0 && !(last && c.mode === 'tabata')) {
      segs.push({ round, phase: 'rest', start: t, end: t + c.restSeconds });
      t += c.restSeconds;
    }
  }
  return segs;
}

/** Samlet varighed i sekunder */
export function intervalTotalSeconds(config: IntervalConfig): number {
  const segs = intervalSegments(config);
  return segs[segs.length - 1].end;
}

export interface IntervalStatus {
  round: number;
  rounds: number;
  phase: IntervalPhase;
  /** Hele sekunder tilbage af den aktuelle fase (rundet op) */
  phaseLeft: number;
  /** Hele sekunder tilbage i alt (rundet op) */
  totalLeft: number;
  /** Sekunder gået siden start */
  elapsed: number;
  done: boolean;
}

/** Hvor er vi i forløbet? Beregnes kun ud fra tidsstempler, så den er rigtig, også efter at skærmen har været slukket. */
export function intervalStatus(config: IntervalConfig, startedAt: number, now: number): IntervalStatus {
  const segs = intervalSegments(config);
  const total = segs[segs.length - 1].end;
  const rounds = segs[segs.length - 1].round;
  const elapsed = Math.max(0, (now - startedAt) / 1000);
  if (elapsed >= total) {
    const last = segs[segs.length - 1];
    return { round: last.round, rounds, phase: last.phase, phaseLeft: 0, totalLeft: 0, elapsed: total, done: true };
  }
  const seg = segs.find((s) => elapsed < s.end) ?? segs[segs.length - 1];
  return {
    round: seg.round,
    rounds,
    phase: seg.phase,
    phaseLeft: Math.ceil(seg.end - elapsed),
    totalLeft: Math.ceil(total - elapsed),
    elapsed,
    done: false,
  };
}

/** `count` = kort bip 3-2-1 før et faseskift, `phase` = ny fase starter, `end` = langt bip, finisheren er slut. */
export type IntervalCueKind = 'count' | 'phase' | 'end';
export interface IntervalCue {
  /** Sekunder fra start */
  at: number;
  kind: IntervalCueKind;
}

/** Alle bip i forløbet, sorteret efter tid */
export function intervalCueTimeline(config: IntervalConfig): IntervalCue[] {
  const segs = intervalSegments(config);
  const total = segs[segs.length - 1].end;
  const cues: IntervalCue[] = [];
  for (const s of segs) {
    for (let k = 3; k >= 1; k--) {
      const at = s.end - k;
      if (at > s.start) cues.push({ at, kind: 'count' });
    }
    cues.push({ at: s.end, kind: s.end === total ? 'end' : 'phase' });
  }
  return cues;
}

/** Længere spring end dette mellem to tik (fx skærm slukket) giver kun det seneste bip, ikke en hel stribe. */
export const INTERVAL_CUE_CATCHUP_S = 2;

/**
 * Hvilke bip skal gives mellem to tik? Et bip hører til tikket, hvor dets tidspunkt ligger i (prevNow, now],
 * så intet bip gives to gange eller springes over. Efter et langt spring gives kun det seneste.
 */
export function intervalCues(config: IntervalConfig, startedAt: number, prevNow: number, now: number): IntervalCue[] {
  if (now <= prevNow) return [];
  const from = (prevNow - startedAt) / 1000;
  const to = (now - startedAt) / 1000;
  const due = intervalCueTimeline(config).filter((c) => c.at > from && c.at <= to);
  if (to - from > INTERVAL_CUE_CATCHUP_S && due.length > 1) return [due[due.length - 1]];
  return due;
}

/** Dansk tekst til en finisher, fx "EMOM 10 min", "Tabata 8 × 20/10 s", "AMRAP 12 min · 7 runder". */
export function describeFinisher(config: IntervalConfig, rounds?: number | null): string {
  const c = cleanIntervalConfig(config);
  const base =
    c.mode === 'emom'
      ? `EMOM ${c.minutes} min`
      : c.mode === 'tabata'
        ? `Tabata ${c.rounds} × ${c.workSeconds}/${c.restSeconds} s`
        : `AMRAP ${c.minutes} min`;
  if (rounds == null || !Number.isFinite(rounds) || rounds < 0) return base;
  const n = Math.round(rounds);
  return `${base} · ${n} ${n === 1 ? 'runde' : 'runder'}`;
}

/* ---------- Gemte finishers (#331) ---------- */

/** En stoppet AMRAP gemmes kun, hvis den har kørt mindst så længe (sekunder) */
export const AMRAP_MIN_SAVE_SECONDS = 60;

/**
 * Finisheren, som den kørende intervaltimer svarer til ved `now`. EMOM og Tabata tæller kun hele runder
 * (arbejdet i runden er lavet); en stoppet EMOM på 4 af 10 min gemmes som "EMOM 4 min". null = intet at gemme.
 */
export function finisherFromRun(run: IntervalRun, now: number, rounds?: number | null): Finisher | null {
  const config = cleanIntervalConfig(run.config);
  const s = intervalStatus(config, run.startedAt, now);
  const seconds = Math.floor(s.elapsed);
  const base = { id: uid(), seconds, at: now };
  if (config.mode === 'amrap') {
    if (!s.done && seconds < AMRAP_MIN_SAVE_SECONDS) return null;
    const r = rounds != null && Number.isFinite(rounds) && rounds >= 0 ? Math.min(999, Math.round(rounds)) : undefined;
    const minutes = s.done ? config.minutes : Math.max(1, Math.floor(seconds / 60));
    return { ...base, config: cleanIntervalConfig({ ...config, minutes }), ...(r !== undefined ? { rounds: r } : {}) };
  }
  const completed = s.done ? s.rounds : s.phase === 'rest' ? s.round : s.round - 1;
  if (completed < 1) return null;
  const done = config.mode === 'emom' ? { ...config, minutes: completed } : { ...config, rounds: completed };
  return { ...base, config: cleanIntervalConfig(done) };
}

/** "EMOM 10 min", "Tabata 8 × 20/10 s" eller "AMRAP 12 min · 7 runder" */
export function finisherLabel(f: Finisher): string {
  return describeFinisher(f.config, f.config.mode === 'amrap' ? f.rounds : null);
}

export function withFinisher(w: Workout, f: Finisher): Workout {
  return { ...w, finishers: [...(w.finishers ?? []), f] };
}

/** Navn på en træning, der kun er en finisher (#332) */
export const FINISHER_WORKOUT_NAMES: Record<IntervalMode, string> = { emom: 'EMOM', tabata: 'Tabata', amrap: 'AMRAP' };

/**
 * En afsluttet træning uden øvelser med kun finisheren (#332). Den tæller i kalender, stime og måned som enhver
 * anden træning, men har ingen sæt – så den rører hverken volumen eller rekorder. null = for kort til at gemme.
 */
export function finisherWorkout(run: IntervalRun, now: number, rounds?: number | null): Workout | null {
  const f = finisherFromRun(run, now, rounds);
  if (!f) return null;
  return {
    id: uid(),
    name: FINISHER_WORKOUT_NAMES[f.config.mode],
    startedAt: run.startedAt,
    finishedAt: run.startedAt + f.seconds * 1000,
    exercises: [],
    finishers: [f],
  };
}
