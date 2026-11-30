// Milestones, body weight on a date and set loads.

import type { AppState, BodyMeasurement, SetEntry, Workout } from '../types';
import { exerciseKind, isTimedSet, isWorkSet, num, workoutVolume } from './core';
import { prevCountedWeek, startOfWeek } from './calendar';

/* ---------- Milepæle (#182) ---------- */

export type MilestoneGroup = 'workouts' | 'volume' | 'streak' | 'lift';

export interface Milestone {
  id: string;
  group: MilestoneGroup;
  /** Dansk navn, fx "10 træninger" */
  label: string;
  icon: string;
  /** Målet (antal træninger, kg i alt, uger i træk eller kg i ét sæt). null = ukendt (ingen kropsvægt). */
  target: number | null;
  /** Hvor langt man er nu (samme enhed som target) */
  current: number;
  /** Tidspunkt for træningen, der låste den op (null = låst) */
  unlockedAt: number | null;
  unlockedBy: string | null;
}

const MILESTONE_DEFS: { id: string; group: MilestoneGroup; label: string; icon: string; target?: number }[] = [
  { id: 'workouts-1', group: 'workouts', label: 'Første træning', icon: '🎯', target: 1 },
  { id: 'workouts-10', group: 'workouts', label: '10 træninger', icon: '💪', target: 10 },
  { id: 'workouts-25', group: 'workouts', label: '25 træninger', icon: '🔥', target: 25 },
  { id: 'workouts-50', group: 'workouts', label: '50 træninger', icon: '⭐', target: 50 },
  { id: 'workouts-100', group: 'workouts', label: '100 træninger', icon: '🏅', target: 100 },
  { id: 'workouts-250', group: 'workouts', label: '250 træninger', icon: '👑', target: 250 },
  { id: 'volume-1t', group: 'volume', label: '1 ton løftet', icon: '🧱', target: 1_000 },
  { id: 'volume-10t', group: 'volume', label: '10 tons løftet', icon: '🚚', target: 10_000 },
  { id: 'volume-100t', group: 'volume', label: '100 tons løftet', icon: '🐋', target: 100_000 },
  { id: 'volume-1000t', group: 'volume', label: '1000 tons løftet', icon: '🏔️', target: 1_000_000 },
  { id: 'streak-4', group: 'streak', label: '4 uger i træk', icon: '📅', target: 4 },
  { id: 'streak-12', group: 'streak', label: '12 uger i træk', icon: '🗓️', target: 12 },
  { id: 'streak-26', group: 'streak', label: '26 uger i træk', icon: '⚡', target: 26 },
  { id: 'streak-52', group: 'streak', label: '52 uger i træk', icon: '🏆', target: 52 },
  { id: 'lift-bodyweight', group: 'lift', label: 'Løftet din kropsvægt', icon: '🦍' },
  { id: 'lift-100', group: 'lift', label: '100 kg i ét løft', icon: '🏋️', target: 100 },
];

/** Kropsvægten på en dato: seneste måling før/på datoen, ellers den tidligste måling. null = ingen målinger. */
export function bodyWeightAt(bodyLog: BodyMeasurement[], at: number): number | null {
  const withWeight = bodyLog.filter((m) => (m.weight ?? 0) > 0).sort((a, b) => a.date - b.date);
  if (!withWeight.length) return null;
  let found = withWeight[0];
  for (const m of withWeight) if (m.date <= at) found = m;
  return found.weight!;
}

/** Logges øvelsen som kropsvægt + ekstra vægt × reps (#208)? Kropsvægtsøvelser af typen vægt × reps (ikke fx planke). */
export function isBodyweightReps(state: Pick<AppState, 'exercises'>, exerciseId: string): boolean {
  return isBodyweight(state, exerciseId) && exerciseKind(state, exerciseId) === 'reps';
}

/** Er øvelsen en kropsvægtsøvelse (#206)? Det er øvelser med udstyret "Kropsvægt" – indbyggede og egne. */
export function isBodyweight(state: Pick<AppState, 'exercises'>, exerciseId: string): boolean {
  return state.exercises.find((e) => e.id === exerciseId)?.equipment === 'Kropsvægt';
}

/**
 * Kropsvægten på en dato til kropsvægtsøvelser (#206): seneste kropsmål på/før datoen, ellers den første
 * måling efter, ellers indstillingen i Profil, ellers null (ukendt).
 */
export function bodyWeightOn(state: Pick<AppState, 'bodyLog' | 'bodyWeight'>, date: number): number | null {
  const measured = bodyWeightAt(state.bodyLog ?? [], date);
  if (measured !== null) return measured;
  const setting = state.bodyWeight;
  return typeof setting === 'number' && setting > 0 ? setting : null;
}

/**
 * Belastningen i et sæt i kg (#207). For kropsvægtsøvelser er vægtfeltet ekstra vægt (+10 = vægtbælte,
 * −20 = assistance, tomt = 0), og belastningen er kropsvægten på træningens dato + ekstra (aldrig under 0).
 * Kendes kropsvægten ikke, tæller kun den ekstra vægt – som før. Andre øvelser: bare vægten.
 */
export function setLoad(
  state: Pick<AppState, 'exercises' | 'bodyLog' | 'bodyWeight'>,
  workout: Pick<Workout, 'startedAt'>,
  exerciseId: string,
  set: SetEntry,
): number {
  const extra = num(set.weight);
  if (LOADED_SETS.has(set) || !isBodyweight(state, exerciseId)) return extra;
  const bw = bodyWeightOn(state, workout.startedAt) ?? 0;
  return Math.max(0, Math.round((bw + extra) * 100) / 100);
}

/** Sæt og træninger, hvor vægtfeltet allerede er belastningen – så den aldrig lægges til to gange */
export const LOADED_SETS = new WeakSet<SetEntry>();
const LOADED_WORKOUTS = new WeakSet<Workout>();
const loadCache = new WeakMap<Workout, { ctx: unknown[]; out: Workout }>();

/**
 * Træningen med belastningen (#207) i vægtfeltet for kropsvægtsøvelser – til tal (volumen, rekorder, statistik).
 * Gemte data ændres ikke; det beregnes, når det vises. Visning af sæt bruger stadig den rå træning.
 */
export function withLoads(state: Pick<AppState, 'exercises' | 'bodyLog' | 'bodyWeight'>, w: Workout): Workout {
  if (LOADED_WORKOUTS.has(w)) return w;
  const ctx = [state.exercises, state.bodyLog, state.bodyWeight];
  const hit = loadCache.get(w);
  if (hit && hit.ctx.every((x, i) => x === ctx[i])) return hit.out;
  let out = w;
  if (w.exercises.some((we) => isBodyweight(state, we.exerciseId))) {
    out = {
      ...w,
      exercises: w.exercises.map((we) => {
        if (!isBodyweight(state, we.exerciseId)) return we;
        return {
          ...we,
          sets: we.sets.map((s) => {
            if (LOADED_SETS.has(s) || isTimedSet(s)) return s;
            const loaded = { ...s, weight: String(setLoad(state, w, we.exerciseId, s)) };
            LOADED_SETS.add(loaded);
            return loaded;
          }),
        };
      }),
    };
  }
  LOADED_WORKOUTS.add(out);
  loadCache.set(w, { ctx, out });
  return out;
}

const stateCache = new WeakMap<AppState, AppState>();

/** Hele tilstanden med belastning i historikken og den aktive træning (#207) – til beregninger */
export function loadedState(state: AppState): AppState {
  const hit = stateCache.get(state);
  if (hit) return hit;
  const load = (w: Workout | null) => (w ? withLoads(state, w) : w);
  const history = state.history.map((w) => withLoads(state, w));
  const changed = history.some((w, i) => w !== state.history[i]) || load(state.active) !== state.active;
  const out = changed ? { ...state, history, active: load(state.active) } : state;
  stateCache.set(state, out);
  stateCache.set(out, out);
  return out;
}

/** Tungeste udførte arbejdssæt (vægt × reps, mindst 1 rep) i en træning */
function heaviestSet(w: Workout): number {
  let best = 0;
  for (const we of w.exercises)
    for (const s of we.sets) if (isWorkSet(s) && !isTimedSet(s) && num(s.reps) > 0) best = Math.max(best, num(s.weight));
  return best;
}

/**
 * Alle milepæle med status og fremskridt (#182). Beregnes fra historikken og kropsmål – intet gemmes.
 * Træningerne gennemgås i tidsorden; en milepæl låses op af den træning, der krydser grænsen.
 * Opvarmning tæller aldrig. "Uger i træk" bruger det nuværende ugemål.
 */
export function milestones(state: AppState): Milestone[] {
  const out: Milestone[] = MILESTONE_DEFS.map((d) => ({
    id: d.id, group: d.group, label: d.label, icon: d.icon, target: d.target ?? null, current: 0, unlockedAt: null, unlockedBy: null,
  }));
  const goal = Math.max(1, state.weeklyGoal || 1);
  const weekCount = new Map<number, number>();
  const weekRun = new Map<number, number>();
  let count = 0;
  let volume = 0;
  let longest = 0;
  let heaviest = 0;
  const unlock = (m: Milestone, w: Workout) => {
    if (m.unlockedAt === null) { m.unlockedAt = w.startedAt; m.unlockedBy = w.id; }
  };
  for (const w of [...state.history].sort((a, b) => a.startedAt - b.startedAt)) {
    count++;
    volume += workoutVolume(withLoads(state, w));
    const ws = startOfWeek(w.startedAt);
    const n = (weekCount.get(ws) ?? 0) + 1;
    weekCount.set(ws, n);
    if (n === goal) {
      // Pauseuger (#430) springes over, ligesom i weekStreak
      const prev = prevCountedWeek(state, ws);
      const run = (prev ? (weekRun.get(prev.week) ?? 0) : 0) + 1;
      weekRun.set(ws, run);
      longest = Math.max(longest, run);
    }
    const top = heaviestSet(w);
    heaviest = Math.max(heaviest, top);
    const bw = bodyWeightAt(state.bodyLog, w.startedAt);
    const bodyWeightLift = bw !== null && top >= bw;
    for (const m of out) {
      const reached =
        m.group === 'workouts' ? count >= m.target! :
        m.group === 'volume' ? volume >= m.target! :
        m.group === 'streak' ? longest >= m.target! :
        m.id === 'lift-100' ? heaviest >= 100 :
        bodyWeightLift;
      if (reached) unlock(m, w);
    }
  }
  const bwNow = bodyWeightAt(state.bodyLog, Date.now());
  for (const m of out) {
    if (m.group === 'workouts') m.current = count;
    else if (m.group === 'volume') m.current = Math.round(volume);
    else if (m.group === 'streak') m.current = longest;
    else if (m.id === 'lift-100') m.current = heaviest;
    else {
      m.target = bwNow;
      m.current = heaviest;
    }
  }
  return out;
}

/** Milepælene, som en bestemt (afsluttet) træning låste op (#182) – til fejringen på opsummeringen */
export function milestonesUnlockedBy(state: AppState, workoutId: string): Milestone[] {
  return milestones(state).filter((m) => m.unlockedBy === workoutId);
}

/** Fremskridt som tekst, fx "38 / 50 træninger", "4,2 / 10 t" (#182) */
export function milestoneProgressText(m: Milestone): string {
  const n = (v: number) => v.toLocaleString('da-DK', { maximumFractionDigits: 1 });
  if (m.target === null) return 'Kræver en kropsvægt';
  switch (m.group) {
    case 'workouts': return `${n(Math.min(m.current, m.target))} / ${n(m.target)} træninger`;
    case 'volume': return `${n(Math.floor(Math.min(m.current, m.target) / 100) / 10)} / ${n(m.target / 1000)} t`;
    case 'streak': return `${n(Math.min(m.current, m.target))} / ${n(m.target)} uger`;
    case 'lift': return `${n(Math.min(m.current, m.target))} / ${n(m.target)} kg`;
  }
}

/** Tilgængelig etiket til en milepæl-flise (#183), fx "10 træninger – låst, 1 af 10 træninger" */
export function milestoneTileLabel(m: Milestone): string {
  if (m.unlockedAt !== null) {
    const d = new Date(m.unlockedAt).toLocaleDateString('da-DK', { day: 'numeric', month: 'short', year: 'numeric' });
    return `${m.label} – låst op ${d}`;
  }
  if (m.target === null) return `${m.label} – låst, kræver en kropsvægt`;
  return `${m.label} – låst, ${milestoneProgressText(m).replace(' / ', ' af ')}`;
}
