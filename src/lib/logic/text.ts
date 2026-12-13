// Workout as text and record chances.

import type { AppState, SetEntry, WeightUnit, Workout, WorkoutExercise } from '../types';
import { estimate1RM, exerciseKind, isMainSet, isTimedSet, isWorkSet, num, setTagInfo, sideReps } from './core';
import { bodyweightText, displayNumber, formatSet, formatWeight, onlyVariation, toDisplay } from './format';
import { personalRecords, recordsBrokenBy } from './records';
import { bodyWeightOn, isBodyweight, loadedState } from './milestones';
import { nearestLoadableKg } from './plates';
import { supersetGroups } from './rest';
import { workoutDuration } from './reducer';
import { finisherLabel } from './interval';
import { weightStep } from './weightStep';
import { tempoSuffix } from './tempo';
import { setNoteSuffix } from './setNotes';
import { compactEffortText, effortScaleOf } from './effort';

/* ---------- Kopiér træning som tekst (#409) ---------- */

/** Ét sæt i kort tekstform til tekst-kopien: "80×8", "KV +10×8", "60 sek.", "20×10/8 (V/H)" */
function compactSet(s: SetEntry, bodyweight: boolean, unit: WeightUnit): string {
  if (isTimedSet(s)) return formatSet(s, false, unit);
  const sides = sideReps(s);
  const reps = sides ? `${sides.left}/${sides.right} (V/H)` : s.reps.trim();
  if (bodyweight) return `${bodyweightText(s.weight, unit)}×${reps}`;
  const w = num(s.weight);
  if (!w) return `${reps} reps`;
  const wt = unit === 'lb' ? displayNumber(toDisplay(w, 'lb')) : s.weight.trim().replace('.', ',');
  return `${wt}×${reps}`;
}

/**
 * En afsluttet træning som læsbar tekst til en træner eller en ven (#409), fx
 * "Push – 23. nov · 52 min" efterfulgt af "Bænkpres: 80×8 ×2, 80×7 (F)".
 * Opvarmning udelades, ens sæt i træk slås sammen, rekorder får 🏆 og noter kommer til sidst.
 * Ukendt træning eller ingen udførte sæt → null.
 */
export function workoutAsText(state: AppState, workoutId: string): string | null {
  const w = state.history.find((x) => x.id === workoutId);
  if (!w) return null;
  const unit = state.unit ?? 'kg';
  const scale = effortScaleOf(state);
  const names = new Map(state.exercises.map((e) => [e.id, e.name]));
  const nameOf = (id: string) => names.get(id) ?? id;
  // Rekorder pr. sæt: sammenlignet med træninger før denne og de tidligere sæt i den (som workoutRecords)
  const loaded = loadedState(state);
  const before: AppState = { ...loaded, history: loaded.history.filter((x) => x.startedAt < w.startedAt), active: w };

  const exerciseLine = (we: WorkoutExercise): string | null => {
    const bw = isBodyweight(state, we.exerciseId);
    const parts: string[] = [];
    let last = '';
    let count = 0;
    const flush = () => {
      if (count) parts.push(count > 1 ? `${last} ×${count}` : last);
    };
    for (const s of we.sets) {
      if (!isWorkSet(s)) continue;
      const rpe = compactEffortText(s.rpe, scale);
      const tag = setTagInfo(s.tag);
      const record = recordsBrokenBy(before, we.exerciseId, s).length ? ' 🏆' : '';
      const text = `${compactSet(s, bw, unit)}${rpe}${tag ? ` (${tag.letter})` : ''}${record}${setNoteSuffix(s.note)}`;
      if (text === last) count++;
      else {
        flush();
        last = text;
        count = 1;
      }
    }
    flush();
    return parts.length ? `${nameOf(we.exerciseId)}: ${parts.join(', ')}${tempoSuffix(we.tempo)}` : null;
  };

  const body: string[] = [];
  for (const group of supersetGroups(w.exercises)) {
    const lines = group.map(exerciseLine).filter((l): l is string => !!l);
    if (!lines.length) continue;
    if (group.length > 1) body.push(`Supersæt: ${group.map((we) => nameOf(we.exerciseId)).join(' + ')}`);
    body.push(...lines);
  }
  for (const f of w.finishers ?? []) body.push(`Finisher: ${finisherLabel(f)}`);
  if (!body.length) return null;

  const date = new Date(w.startedAt).toLocaleDateString('da-DK', { day: 'numeric', month: 'short' }).replace(/\.$/, '');
  const min = Math.round(workoutDuration(w, w.finishedAt ?? w.startedAt) / 60_000);
  const header = `${w.name} – ${date}${min > 0 ? ` · ${min} min` : ''}${unit === 'lb' ? ' · lb' : ''}`;
  const notes = w.exercises
    .filter((we) => we.note?.trim())
    .map((we) => `${nameOf(we.exerciseId)}: ${we.note!.trim()}`);
  if (w.note?.trim()) notes.push(`Note: ${w.note.trim()}`);
  return [header, ...body, ...(notes.length ? ['', ...notes] : [])].join('\n');
}

/* ---------- Rekordchancer (#416) ---------- */

export interface RecordChance {
  /** 'reps' = én rep mere end din bedste på en vægt; '1rm' = en vægt × dine sædvanlige reps, der slår bedste 1RM */
  kind: 'reps' | '1rm';
  /** Vægten i kg som den skrives i vægtfeltet (for kropsvægtsøvelser: den ekstra vægt) */
  weight: number;
  reps: number;
  /** Estimeret 1RM for chancen (med kropsvægt for kropsvægtsøvelser) */
  e1rm: number;
}

/** Hvor meget over den nuværende bedste 1RM en chance højst må være (realistisk) */
export const RECORD_CHANCE_CAP = 1.05;
/** Antal seneste træninger med øvelsen, chancerne bygger på */
const RECORD_CHANCE_SESSIONS = 3;

/**
 * Dagens rekordchancer for en øvelse (#416), bedst (mest realistisk) først, højst 2:
 * (a) én rep mere end din bedste på en vægt fra de seneste 3 træninger, og
 * (b) den mindste vægt, der kan lægges på, som med dine sædvanlige reps slår din bedste estimerede 1RM.
 * Aldrig mere end +5 % over bedste 1RM. Tids- og distanceøvelser og øvelser uden historik giver ingen.
 */
export function recordChances(state: AppState, exerciseId: string, unit: WeightUnit = 'kg', now = Date.now(), variation = ''): RecordChance[] {
  if (exerciseKind(state, exerciseId) !== 'reps') return [];
  // Rekorder gælder pr. variant (#481): kun historik i samme variant ('' = standardudgaven)
  state = { ...state, history: onlyVariation(state.history, exerciseId, variation) };
  const bodyweight = isBodyweight(state, exerciseId);
  const loaded = loadedState(state);
  const best = personalRecords(state, exerciseId, variation).best1RM?.value ?? 0;
  if (best <= 0) return [];
  const cap = best * RECORD_CHANCE_CAP;

  // De seneste 3 træninger med arbejdssæt i øvelsen (rå sæt + sæt med belastning)
  const sessions = state.history
    .map((w, i) => ({ raw: w, load: loaded.history[i] }))
    .filter(({ raw }) => raw.exercises.some((we) => we.exerciseId === exerciseId && we.sets.some(isMainSet)))
    .sort((a, b) => b.raw.startedAt - a.raw.startedAt)
    .slice(0, RECORD_CHANCE_SESSIONS);
  if (!sessions.length) return [];
  const setsOf = (w: Workout) =>
    w.exercises.filter((we) => we.exerciseId === exerciseId).flatMap((we) => we.sets.filter((s) => isMainSet(s) && !isTimedSet(s) && num(s.reps) > 0));
  const recentRaw = sessions.flatMap(({ raw }) => setsOf(raw));
  const bw = bodyweight ? (bodyWeightOn(state, now) ?? 0) : 0;
  const chances: RecordChance[] = [];

  // (a) Én rep mere på en vægt fra de seneste træninger – flest reps nogensinde på den vægt (som skrevet i feltet)
  const bestReps = new Map<number, number>();
  for (const w of state.history) for (const s of setsOf(w)) {
    const wt = num(s.weight);
    bestReps.set(wt, Math.max(bestReps.get(wt) ?? 0, num(s.reps)));
  }
  const recentWeights = [...new Set(recentRaw.map((s) => num(s.weight)))].sort((a, b) => b - a);
  for (const wt of recentWeights) {
    const load = bodyweight ? bw + wt : wt;
    if (load <= 0) continue;
    const reps = (bestReps.get(wt) ?? 0) + 1;
    const e = estimate1RM(load, reps);
    if (e > cap) continue;
    chances.push({ kind: 'reps', weight: wt, reps, e1rm: e });
    break; // den tungeste realistiske vægt
  }

  // (b) Sædvanlige reps (oftest brugte i de seneste træninger; ved lige: færrest) og mindste vægt der slår bedste 1RM
  const counts = new Map<number, number>();
  for (const s of recentRaw) counts.set(num(s.reps), (counts.get(num(s.reps)) ?? 0) + 1);
  const usual = [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? 0;
  if (usual > 0) {
    const equipment = state.exercises.find((e) => e.id === exerciseId)?.equipment;
    const step = weightStep(state, exerciseId);
    const need = usual === 1 ? best : best / (1 + usual / 30);
    let found: number | null = null;
    if (equipment === 'Stang') {
      // Gå op i små skridt og tag den første vægt, der kan lægges på stangen og slår rekorden
      for (let t = need; t <= cap; t += 0.25) {
        const c = nearestLoadableKg(t, state, unit);
        if (estimate1RM(c, usual) > best) {
          found = c;
          break;
        }
      }
    } else {
      let extra = Math.ceil((need - bw) / step) * step;
      while (estimate1RM(bw + extra, usual) <= best) extra += step;
      found = extra;
    }
    if (found !== null) {
      const load = bodyweight ? bw + found : found;
      const e = estimate1RM(load, usual);
      if (load > 0 && e > best && e <= cap) chances.push({ kind: '1rm', weight: Math.round(found * 100) / 100, reps: usual, e1rm: e });
    }
  }

  // Samme sæt to gange (en rep mere er også en 1RM-rekord) → kun én
  const unique = chances.filter((c, i) => chances.findIndex((x) => x.weight === c.weight && x.reps === c.reps) === i);
  return unique.sort((a, b) => a.e1rm - b.e1rm).slice(0, 2);
}

/** Rekordchancen som kort tekst: "1 rep mere på 80 kg" eller "82,5 kg × 5 slår din bedste 1RM" */
export function recordChanceText(c: RecordChance, bodyweight: boolean, unit: WeightUnit = 'kg'): string {
  const w = bodyweight ? bodyweightText(String(c.weight), unit) : formatWeight(c.weight, unit);
  if (c.kind === '1rm') return `${w} × ${c.reps} slår din bedste 1RM`;
  return bodyweight && !c.weight ? `1 rep mere end din bedste (${c.reps} reps)` : `1 rep mere på ${w}`;
}

/** Antal øvelser i en skabelon med mindst én rekordchance i dag (#416) */
export function templateRecordChances(state: AppState, templateId: string, unit: WeightUnit = 'kg', now = Date.now()): number {
  return templateRecordChanceList(state, templateId, unit, now).length;
}

/** Skabelonens øvelser med deres bedste rekordchance i dag, i skabelonens rækkefølge (#418) */
export function templateRecordChanceList(
  state: AppState,
  templateId: string,
  unit: WeightUnit = 'kg',
  now = Date.now(),
): { exerciseId: string; chance: RecordChance }[] {
  const t = state.templates.find((x) => x.id === templateId);
  if (!t) return [];
  const ids = [...new Set(t.exercises.map((e) => e.exerciseId))];
  return ids.flatMap((exerciseId) => {
    // Variant fra skabelonen (#481): første forekomst af øvelsen
    const variation = t.exercises.find((e) => e.exerciseId === exerciseId)?.variation ?? '';
    const chance = recordChances(state, exerciseId, unit, now, variation)[0];
    return chance ? [{ exerciseId, chance }] : [];
  });
}

/** Er rekordchancen slået af et afkrydset arbejdssæt i øvelsen (samme eller tungere vægt og mindst lige så mange reps)? (#417) */
export function recordChanceBeaten(we: WorkoutExercise, c: RecordChance): boolean {
  return we.sets.some((s) => s.done && isMainSet(s) && !isTimedSet(s) && num(s.weight) >= c.weight && num(s.reps) >= c.reps);
}
