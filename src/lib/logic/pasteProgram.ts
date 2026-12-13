// Paste a program 1/3 (#691): read pasted program text ("Squat 3×5") into template lines,
// and create a template from them.

import type { AppState, Exercise, Template, TemplateExercise } from '../types';
import { MAX_TEMPLATE_REPS } from '../types';
import { uid } from './core';
import { matchImportExercise } from './importMatch';
import { EXERCISE_ALIASES, searchKey } from './search';
import { freeTemplateName } from './shareTemplate';

/** Højeste antal sæt, en indsat linje kan give */
export const MAX_PASTE_SETS = 20;

/** Én læst linje fra et indsat program */
export interface ProgramLine {
  /** Den oprindelige tekst (uden mellemrum i enderne) */
  text: string;
  /** Øvelsesnavnet, som det stod i teksten, fx "Bænkpres" */
  name: string;
  /** Løfts øvelse – null = ukendt navn */
  exerciseId: string | null;
  sets: number;
  /** Rep-interval; begge mangler ved AMRAP eller uden reps */
  repMin?: number;
  repMax?: number;
  /** "AMRAP" / "max" – så mange reps som muligt */
  amrap?: boolean;
}

// "3×5", "4x8-12", "3 x AMRAP", "3 sæt á 10", "3 sets of 8"
const SETS_REPS =
  /(\d{1,2})\s*(?:[x×*]|sæt|sets?)\s*(?:(?:á|à|a|af|of|med|x|×)\s+)?(\d{1,3}(?:\s*[-–]\s*\d{1,3})?|amrap|max)(?:\s*(?:reps?|gentagelser|wdh))?/i;

/** Fjern punkttegn og nummerering i starten af en linje: "- ", "• ", "1. ", "2) " */
function stripBullet(line: string): string {
  return line.replace(/^\s*(?:[-*•–·]+|\d{1,2}[.)])\s*/, '').trim();
}

/** Rens et øvelsesnavn: fjern ":" / "-" / "–" og mellemrum i enderne */
function cleanName(name: string): string {
  return name.replace(/^[\s:–—-]+|[\s:–—,-]+$/g, '').trim();
}

/** Løfts øvelse til et navn fra en indsat tekst: dansk navn, engelsk navn eller kælenavn. null = ukendt. */
export function matchProgramExercise(state: Pick<AppState, 'exercises'>, name: string): string | null {
  const direct = matchImportExercise(state, name);
  if (direct) return direct;
  const key = searchKey(name);
  if (!key) return null;
  const sameKey = state.exercises.find((e) => searchKey(e.name) === key);
  if (sameKey) return sameKey.id;
  const byAlias = state.exercises.find((e: Exercise) => {
    if (e.custom) return false;
    const a = EXERCISE_ALIASES[e.id];
    if (!a) return false;
    return [...a.english, ...(a.nicknames ?? [])].some((t) => {
      const k = searchKey(t);
      return k === key || `${k}s` === key;
    });
  });
  return byAlias?.id ?? null;
}

/** Læs én linje. null = ingen øvelse på linjen (tom eller vrøvl). */
export function parseProgramLine(state: Pick<AppState, 'exercises'>, raw: string): ProgramLine | null {
  const text = raw.trim();
  const line = stripBullet(text);
  if (!line) return null;
  const m = SETS_REPS.exec(line);
  if (!m) {
    // En linje med kun et kendt øvelsesnavn giver 3 sæt uden reps
    const name = cleanName(line);
    const exerciseId = matchProgramExercise(state, name);
    return exerciseId ? { text, name, exerciseId, sets: 3 } : null;
  }
  const name = cleanName(line.slice(0, m.index));
  if (!name || !/[a-zæøå]/i.test(name)) return null;
  const sets = Math.min(MAX_PASTE_SETS, Math.max(1, Number(m[1])));
  const out: ProgramLine = { text, name, exerciseId: matchProgramExercise(state, name), sets };
  const reps = m[2].toLowerCase();
  if (reps === 'amrap' || reps === 'max') {
    out.amrap = true;
  } else {
    const [a, b = a] = reps.split(/\s*[-–]\s*/).map(Number);
    const min = Math.min(a, b);
    const max = Math.max(a, b);
    if (min >= 1 && max <= MAX_TEMPLATE_REPS) {
      out.repMin = min;
      out.repMax = max;
    }
  }
  return out;
}

/** Læs en hel indsat tekst – én øvelse pr. linje; tomme linjer og linjer uden øvelse springes over */
export function parseProgramText(state: Pick<AppState, 'exercises'>, text: string): ProgramLine[] {
  return text
    .split(/\r?\n/)
    .map((l) => parseProgramLine(state, l))
    .filter((l): l is ProgramLine => l !== null);
}

/** Skabelonlinjerne for de læste linjer med en kendt øvelse */
export function programTemplateExercises(lines: ProgramLine[]): TemplateExercise[] {
  return lines
    .filter((l): l is ProgramLine & { exerciseId: string } => !!l.exerciseId)
    .map((l) => ({
      exerciseId: l.exerciseId,
      sets: l.sets,
      ...(l.repMin != null && l.repMax != null ? { repMin: l.repMin, repMax: l.repMax } : {}),
    }));
}

/**
 * Opret en almindelig skabelon (#691): ukendte øvelser springes over, sæt holdes inden for 1–20,
 * og ugyldige rep-intervaller droppes. Ingen gyldige linjer = ingen ændring.
 */
export function createTemplate(state: AppState, name: string, exercises: TemplateExercise[], now: number, templateId: string = uid()): AppState {
  const ids = new Set(state.exercises.map((e) => e.id));
  const lines: TemplateExercise[] = exercises
    .filter((e) => ids.has(e.exerciseId))
    .map((e) => {
      const te: TemplateExercise = { exerciseId: e.exerciseId, sets: Math.min(MAX_PASTE_SETS, Math.max(1, Math.round(e.sets) || 1)) };
      if (e.repMin != null && e.repMax != null && e.repMin >= 1 && e.repMin <= e.repMax && e.repMax <= MAX_TEMPLATE_REPS) {
        te.repMin = e.repMin;
        te.repMax = e.repMax;
      }
      return te;
    });
  if (!lines.length) return state;
  const tpl: Template = { id: templateId, name: freeTemplateName(state.templates, name.trim() || 'Mit program'), exercises: lines, updatedAt: now };
  return { ...state, templates: [...state.templates, tpl] };
}

// Paste a program 3/3 (#693): several days in one paste become several templates.

/** Én dag i et indsat program */
export interface ProgramDay {
  /** Overskriften, fx "Dag 1" eller "Mandag – Push"; null = linjer før første overskrift / ingen overskrifter */
  title: string | null;
  lines: ProgramLine[];
}

const WEEKDAYS = 'mandag|tirsdag|onsdag|torsdag|fredag|lørdag|søndag|monday|tuesday|wednesday|thursday|friday|saturday|sunday';
// "Dag 1", "Day A", "Dag 2 – Ben", "Uge 1 dag 2", "Mandag", "Mandag – Push"
const DAY_HEADING = new RegExp(`^(?:(?:dag|day|workout|træning|session)\\s*(?:\\d{1,2}|[a-f])\\b|(?:uge|week)\\s*\\d{1,2}\\b|(?:${WEEKDAYS})\\b)`, 'i');

/** Overskriften på en linje, der starter en ny dag – null hvis linjen ikke er en dagsoverskrift */
export function programDayHeading(raw: string): string | null {
  const line = stripBullet(raw.replace(/^#+\s*/, ''));
  if (!line || SETS_REPS.test(line)) return null;
  const isHeading = DAY_HEADING.test(line) || (/:\s*$/.test(line) && /[a-zæøå]/i.test(line));
  if (!isHeading) return null;
  const title = cleanName(line).replace(/\s+/g, ' ');
  return title ? title.slice(0, 60) : null;
}

/** Del en indsat tekst op i dage ved overskrifter; dage uden øvelser droppes */
export function parseProgramDays(state: Pick<AppState, 'exercises'>, text: string): ProgramDay[] {
  const days: ProgramDay[] = [{ title: null, lines: [] }];
  for (const raw of text.split(/\r?\n/)) {
    const title = programDayHeading(raw);
    if (title) {
      days.push({ title, lines: [] });
      continue;
    }
    const line = parseProgramLine(state, raw);
    if (line) days[days.length - 1].lines.push(line);
  }
  return days.filter((d) => d.lines.length > 0);
}

/** Skabelonnavnet for en dag: "Program – Dag 1", "Dag 1" eller programnavnet */
export function programDayName(programName: string, title: string | null): string {
  const name = programName.trim();
  if (!title) return name || 'Mit program';
  return name ? `${name} – ${title}` : title;
}

/** Opret flere skabeloner på én gang (#693) – hver får et ledigt navn; tomme springes over */
export function createTemplates(state: AppState, templates: { name: string; exercises: TemplateExercise[]; id?: string }[], now: number): AppState {
  return templates.reduce((s, t) => createTemplate(s, t.name, t.exercises, now, t.id), state);
}
