// Goals, programs, starter programs and swap suggestions.

import { isLibraryExtra } from '../exerciseLibrary';
import type { AppState, Exercise, LiftGoal, StarterProgram, Template, Workout } from '../types';
import { STARTER_PROGRAMS } from '../starterPrograms';
import { estimate1RM, initialState, isWorkSet, num } from './core';
import { MONTHS_DA } from './summary';
import { DAY_MS } from './calendar';
import { roundTo5, templateDurationEstimate } from './interval';
import { gymLacks } from './gyms';

/* ---------- Løftemål (#197) ---------- */

/** Bedste estimerede 1RM for en øvelse ud fra arbejdssæt i afsluttede træninger (0 = ingen) */
export function bestE1RM(history: Workout[], exerciseId: string): number {
  let best = 0;
  for (const w of history)
    for (const we of w.exercises)
      if (we.exerciseId === exerciseId)
        for (const s of we.sets) if (isWorkSet(s)) best = Math.max(best, estimate1RM(num(s.weight), num(s.reps)));
  return best;
}

/** Målets fremskridt: din bedste e1RM mod målets e1RM, `pct` 0–100 */
export function goalProgress(
  state: Pick<AppState, 'history' | 'goals'>,
  goalId: string,
): { current: number; target: number; pct: number } | null {
  const goal = (state.goals ?? []).find((g) => g.id === goalId);
  if (!goal) return null;
  const target = estimate1RM(goal.weight, goal.reps);
  const current = bestE1RM(state.history, goal.exerciseId);
  const pct = goal.achievedAt ? 100 : target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0;
  return { current, target, pct };
}

/** Når en træning afsluttes: åbne mål, hvor et arbejdssæt har vægt ≥ mål og reps ≥ mål, er nået */
export function markGoalsReached(goals: LiftGoal[], w: Workout): LiftGoal[] {
  if (!goals.length) return goals;
  let changed = false;
  const out = goals.map((g) => {
    if (g.achievedAt) return g;
    const hit = w.exercises.some(
      (we) =>
        we.exerciseId === g.exerciseId && we.sets.some((s) => isWorkSet(s) && num(s.weight) >= g.weight && num(s.reps) >= g.reps),
    );
    if (!hit) return g;
    changed = true;
    return { ...g, achievedAt: w.finishedAt ?? w.startedAt };
  });
  return changed ? out : goals;
}


/** "I dette tempo" (#198): lineær trend gennem bedste e1RM pr. træning de sidste 8 uger → dato for målets e1RM.
 * null ved under 3 træninger, flad/faldende trend eller mere end et år ude. Nåede mål giver null. */
export function goalEta(state: Pick<AppState, 'history' | 'goals'>, goalId: string, now: number): number | null {
  const goal = (state.goals ?? []).find((g) => g.id === goalId);
  if (!goal || goal.achievedAt) return null;
  const target = estimate1RM(goal.weight, goal.reps);
  const since = now - 56 * DAY_MS;
  const pts: { x: number; y: number }[] = [];
  for (const w of state.history) {
    if (w.startedAt < since || w.startedAt > now) continue;
    let best = 0;
    for (const we of w.exercises)
      if (we.exerciseId === goal.exerciseId)
        for (const s of we.sets) if (isWorkSet(s)) best = Math.max(best, estimate1RM(num(s.weight), num(s.reps)));
    if (best > 0) pts.push({ x: (w.startedAt - now) / DAY_MS, y: best });
  }
  if (pts.length < 3) return null;
  const mx = pts.reduce((a, p) => a + p.x, 0) / pts.length;
  const my = pts.reduce((a, p) => a + p.y, 0) / pts.length;
  let sxy = 0;
  let sxx = 0;
  for (const p of pts) {
    sxy += (p.x - mx) * (p.y - my);
    sxx += (p.x - mx) ** 2;
  }
  if (sxx === 0) return null;
  const slope = sxy / sxx; // kg pr. dag
  if (slope <= 1e-6) return null;
  const nowValue = my - slope * mx; // linjens værdi i dag (x = 0)
  const days = Math.max(0, (target - nowValue) / slope);
  if (days > 365) return null;
  return now + Math.round(days * DAY_MS);
}

/** "ca. marts" / "ca. marts 2027" / "inden for en uge" */
export function etaText(date: number, now: number): string {
  if (date - now <= 7 * DAY_MS) return 'inden for en uge';
  const d = new Date(date);
  const sameYear = d.getFullYear() === new Date(now).getFullYear();
  return `ca. ${MONTHS_DA[d.getMonth()]}${sameYear ? '' : ` ${d.getFullYear()}`}`;
}

/** Med måldato: er estimatet før datoen? null uden måldato eller estimat. Nåede mål er altid på sporet. */
export function goalOnTrack(state: Pick<AppState, 'history' | 'goals'>, goalId: string, now: number): boolean | null {
  const goal = (state.goals ?? []).find((g) => g.id === goalId);
  if (!goal || !goal.targetDate) return null;
  if (goal.achievedAt) return true;
  const eta = goalEta(state, goalId, now);
  if (eta === null) return goalProgress(state, goalId)!.pct >= 100 ? true : null;
  return eta <= goal.targetDate;
}

/** Alle mål til Profil (#200): åbne mål sorteret efter fremskridt (tættest på først), nåede mål nyeste først */
export function goalsOverview(
  state: Pick<AppState, 'history' | 'goals' | 'exercises'>,
): { open: { goal: LiftGoal; pct: number }[]; reached: LiftGoal[] } {
  const known = new Set(state.exercises.map((e) => e.id));
  const goals = (state.goals ?? []).filter((g) => known.has(g.exerciseId));
  const open = goals
    .filter((g) => !g.achievedAt)
    .map((goal) => ({ goal, pct: goalProgress(state, goal.id)!.pct }))
    .sort((a, b) => b.pct - a.pct || a.goal.createdAt - b.goal.createdAt);
  const reached = goals.filter((g) => g.achievedAt).sort((a, b) => (b.achievedAt ?? 0) - (a.achievedAt ?? 0));
  return { open, reached };
}

/* ---------- Program (#106) ---------- */

/** Programmets skabeloner i rækkefølge – slettede skabeloner springes over */
export function programTemplates(state: AppState): Template[] {
  const byId = new Map(state.templates.map((t) => [t.id, t]));
  return (state.program ?? []).map((id) => byId.get(id)).filter((t): t is Template => !!t);
}

/** Den seneste træning fra programmet, og hvor mange gange der er sprunget over siden */
export function programPosition(state: AppState): { lastWorkoutId: string | null; lastTemplateId: string | null; skips: number } {
  const ids = new Set(programTemplates(state).map((t) => t.id));
  const last = state.history.find((w) => w.templateId && ids.has(w.templateId)) ?? null; // historikken er nyeste først
  const lastWorkoutId = last?.id ?? null;
  const skip = state.programSkip ?? { after: null, n: 0 };
  return { lastWorkoutId, lastTemplateId: last?.templateId ?? null, skips: skip.after === lastWorkoutId ? skip.n : 0 };
}

/**
 * Næste skabelon i programmet: den efter skabelonen fra den seneste træning i programmet (starter forfra efter
 * den sidste), flyttet med antallet af "Spring over". Uden træninger endnu er det den første. Null uden program.
 * Træninger fra skabeloner uden for programmet flytter ikke rækkefølgen.
 */
export function nextInProgram(state: AppState): Template | null {
  const list = programTemplates(state);
  if (!list.length) return null;
  const { lastTemplateId, skips } = programPosition(state);
  const start = lastTemplateId ? list.findIndex((t) => t.id === lastTemplateId) + 1 : 0;
  return list[(start + skips) % list.length];
}

/* ---------- Færdige programmer (#423) ---------- */

export { STARTER_PROGRAMS };

/** Navnet foran programmets skabeloner: "Helkrop 3 dage", eller "Helkrop 3 dage (2)" hvis det allerede er brugt */
export function starterPrefix(state: AppState, p: StarterProgram): string {
  const names = new Set(state.templates.map((t) => t.name));
  for (let n = 1; ; n++) {
    const prefix = n === 1 ? p.name : `${p.name} (${n})`;
    if (!p.workouts.some((w) => names.has(`${prefix} · ${w.name}`))) return prefix;
  }
}

/**
 * Skal start-skærmen vise "Kom i gang med et færdigt program" (#425)? Kun for nye brugere:
 * intet program, højst 3 skabeloner (fx de indbyggede), ingen træning i gang, og ikke lukket med "Nej tak".
 */
export function showStarterCard(state: AppState): boolean {
  return !state.starterCardDismissed && !state.active && state.program.length === 0 && state.templates.length <= 3;
}

/** "3 dage om ugen · ca. 50 min": dage pr. uge og ca. minutter pr. træning (gennemsnit, rundet til 5) */
export function starterProgramInfo(p: StarterProgram, state: AppState = initialState()): { days: number; minutes: number } {
  const mins = p.workouts.map((w, i) => {
    const id = `starter-${p.id}-${i}`;
    const s = { ...state, history: [], templates: [{ id, name: w.name, exercises: w.exercises }] };
    return templateDurationEstimate(s, id)?.minutes ?? 0;
  });
  const avg = mins.reduce((a, b) => a + b, 0) / Math.max(1, mins.length);
  return { days: p.daysPerWeek, minutes: roundTo5(avg) };
}

/* ---------- Byt øvelse (#126) ---------- */

/** Kan et byt i den aktive træning gemmes i skabelonen, den blev startet fra? (#128) */
export function canSwapInTemplate(state: AppState, templateId: string | undefined, fromExerciseId: string): boolean {
  const tpl = templateId ? state.templates.find((t) => t.id === templateId) : undefined;
  return !!tpl && tpl.exercises.some((e) => e.exerciseId === fromExerciseId);
}

/** Højst så mange forslag, når en øvelse byttes */
export const SWAP_SUGGESTIONS_MAX = 6;

/**
 * Forslag til en øvelse at bytte til: samme muskelgruppe, helst andet udstyr, derefter dem brugeren har
 * logget flest gange, og grundøvelserne før resten af biblioteket. Øvelser det valgte træningssted mangler udstyr til kommer kun med uden alternativ. Aldrig øvelsen selv eller øvelser, der allerede er med i træningen.
 */
export function swapSuggestions(state: AppState, exerciseId: string, workout: Workout | null = state.active): Exercise[] {
  const ex = state.exercises.find((e) => e.id === exerciseId);
  if (!ex) return [];
  const taken = new Set((workout?.exercises ?? []).map((e) => e.exerciseId));
  taken.add(exerciseId);
  const logged = new Map<string, number>();
  for (const w of state.history) {
    for (const id of new Set(w.exercises.map((e) => e.exerciseId))) logged.set(id, (logged.get(id) ?? 0) + 1);
  }
  // Skjulte øvelser foreslås aldrig (#654)
  const same = state.exercises.filter((e) => e.muscle === ex.muscle && !taken.has(e.id) && !e.hidden);
  // Øvelser stedet ikke har udstyr til springes over, når der findes andre (#505)
  const here = same.filter((e) => !gymLacks(state, e));
  return (here.length ? here : same)
    .map((e) => ({ e, other: e.equipment !== ex.equipment ? 1 : 0, n: logged.get(e.id) ?? 0 }))
    .sort((a, b) => b.other - a.other || b.n - a.n || Number(isLibraryExtra(a.e)) - Number(isLibraryExtra(b.e)) || a.e.name.localeCompare(b.e.name, 'da'))
    .slice(0, SWAP_SUGGESTIONS_MAX)
    .map((x) => x.e);
}
