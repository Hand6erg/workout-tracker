// Import from another app 1/4 (#472): read a "one row per set" CSV export into workouts.
// Pure functions only – matching names to Løft's exercises and saving comes in 2/4.

import type { SetEntry } from '../types';
import { KG_PER_LB } from './format';

export interface ImportedExercise {
  /** Navnet som det står i filen, fx "Bench Press (Barbell)" */
  name: string;
  sets: SetEntry[];
}

export interface ImportedWorkout {
  /** Stabilt id ud fra dato + navn, så samme fil altid giver samme id'er */
  id: string;
  name: string;
  startedAt: number;
  /** Kun når filen har træningens varighed */
  finishedAt?: number;
  exercises: ImportedExercise[];
  note?: string;
}

export interface ImportParseResult {
  workouts: ImportedWorkout[];
  /** De forskellige øvelsesnavne i filen, i den rækkefølge de første gang optræder */
  exerciseNames: string[];
  /** Rækker der ikke kunne læses (på dansk, med rækkenummer) */
  problems: string[];
  /** Hele filen kan ikke bruges (fx mangler kolonner). null = ok */
  error: string | null;
}

/* ---------- CSV ---------- */

/** Gæt skilletegnet ud fra overskriftslinjen: komma, semikolon eller tabulator */
function detectDelimiter(text: string): string {
  let inQ = false;
  const count: Record<string, number> = { ',': 0, ';': 0, '\t': 0 };
  for (const ch of text) {
    if (ch === '"') inQ = !inQ;
    else if (!inQ && (ch === '\n' || ch === '\r')) break;
    else if (!inQ && ch in count) count[ch]++;
  }
  const [best, n] = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
  return n > 0 ? best : ',';
}

/** RFC 4180-agtig CSV: citerede felter med skilletegn, linjeskift og "" indeni; \r\n og \n */
export function parseCsvRows(text: string, delimiter?: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const d = delimiter ?? detectDelimiter(src);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQ = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQ) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else inQ = false;
      } else field += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === d) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

/* ---------- Kolonner ---------- */

type Col = 'date' | 'workout' | 'exercise' | 'setOrder' | 'weight' | 'reps' | 'distance' | 'seconds' | 'duration' | 'workoutNotes' | 'rpe' | 'unit';

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9æøå]+/g, ' ')
    .trim();

const ALIASES: Record<Col, string[]> = {
  date: ['date', 'dato', 'start time', 'starttime', 'workout date', 'start', 'started at'],
  workout: ['workout name', 'workout', 'træning', 'træningsnavn', 'session', 'name', 'title', 'routine'],
  exercise: ['exercise name', 'exercise', 'øvelse', 'øvelsesnavn', 'exercise title', 'movement'],
  setOrder: ['set order', 'set', 'set number', 'set no', 'sæt', 'set index'],
  weight: ['weight', 'weight kg', 'weight lb', 'weight lbs', 'vægt', 'vægt kg', 'load', 'kg', 'lbs', 'lb'],
  reps: ['reps', 'repetitions', 'rep', 'gentagelser'],
  distance: ['distance', 'distance m', 'distance km', 'distance mi', 'distance miles', 'meters', 'distance meters'],
  seconds: ['seconds', 'duration sec', 'duration seconds', 'duration s', 'time s', 'time sec', 'sekunder', 'sec', 'time'],
  duration: ['duration', 'workout duration', 'varighed'],
  workoutNotes: ['workout notes', 'workout note', 'træningsnote', 'note til træningen'],
  rpe: ['rpe'],
  unit: ['weight unit', 'unit', 'units', 'enhed'],
};

function findColumns(header: string[]): Partial<Record<Col, number>> {
  const names = header.map(norm);
  const cols: Partial<Record<Col, number>> = {};
  (Object.keys(ALIASES) as Col[]).forEach((c) => {
    const i = names.findIndex((n, k) => ALIASES[c].includes(n) && !Object.values(cols).includes(k));
    if (i >= 0) cols[c] = i;
  });
  return cols;
}

/* ---------- Værdier ---------- */

function parseNumber(v: string | undefined): number | null {
  const t = (v ?? '').trim().replace(/\s/g, '');
  if (!t) return null;
  const n = Number(t.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/** Dato og evt. klokkeslæt i lokal tid: 2025-01-03 17:30[:00], ISO med Z/offset, 3.1.2025, 1/3/2025 (M/D/Y) */
export function parseImportDate(v: string): number | null {
  const t = v.trim();
  if (!t) return null;
  if (/T.*(Z|[+-]\d\d:?\d\d)$/.test(t)) {
    const ms = Date.parse(t);
    return Number.isFinite(ms) ? ms : null;
  }
  const time = /(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?\s*(am|pm)?\s*$/i.exec(t.replace(/^[^\sT]+[\sT,]*/, ''));
  let h = 0;
  let mi = 0;
  let s = 0;
  if (time) {
    h = Number(time[1]);
    mi = Number(time[2]);
    s = Number(time[3] ?? 0);
    const ap = time[4]?.toLowerCase();
    if (ap === 'pm' && h < 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
  }
  let y: number;
  let m: number;
  let d: number;
  let p: RegExpExecArray | null;
  if ((p = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(t))) {
    [y, m, d] = [Number(p[1]), Number(p[2]), Number(p[3])];
  } else if ((p = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(t))) {
    // Skråstreg = amerikansk M/D/Y, medmindre det første tal ikke kan være en måned
    const a = Number(p[1]);
    const b = Number(p[2]);
    [y, m, d] = a > 12 ? [Number(p[3]), b, a] : [Number(p[3]), a, b];
  } else if ((p = /^(\d{1,2})[.-](\d{1,2})[.-](\d{4})/.exec(t))) {
    [y, m, d] = [Number(p[3]), Number(p[2]), Number(p[1])];
  } else return null;
  if (m < 1 || m > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) return null;
  const date = new Date(y, m - 1, d, h, mi, s);
  return date.getMonth() === m - 1 ? date.getTime() : null;
}

/** Træningens varighed i sekunder: "1h 5m", "45m", "1:05:00", "3900" */
export function parseImportDuration(v: string | undefined): number | null {
  const t = (v ?? '').trim().toLowerCase();
  if (!t) return null;
  const hm = /^(?:(\d+)\s*h)?\s*(?:(\d+)\s*m(?:in)?)?\s*(?:(\d+)\s*s)?$/.exec(t);
  if (hm && (hm[1] || hm[2] || hm[3])) return Number(hm[1] ?? 0) * 3600 + Number(hm[2] ?? 0) * 60 + Number(hm[3] ?? 0);
  const clock = /^(\d+):(\d{2})(?::(\d{2}))?$/.exec(t);
  if (clock) return clock[3] ? Number(clock[1]) * 3600 + Number(clock[2]) * 60 + Number(clock[3]) : Number(clock[1]) * 60 + Number(clock[2]);
  const n = parseNumber(t);
  return n !== null && n > 0 ? Math.round(n) : null;
}

/** Kort, stabil hash (FNV-1a) til id'er */
export function importHash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

const numText = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');

/* ---------- Hele filen ---------- */

const COL_NAMES: Partial<Record<Col, string>> = { date: 'Dato (Date)', exercise: 'Øvelse (Exercise Name)' };

/**
 * Læs en "én række pr. sæt"-eksport fra en anden træningsapp (#472). Rækker grupperes i træninger
 * (samme tidspunkt + træningsnavn) og øvelser (i den rækkefølge de optræder). Vægt i lb omregnes til kg.
 */
export function parseImportCsv(text: string): ImportParseResult {
  const empty = (error: string): ImportParseResult => ({ workouts: [], exerciseNames: [], problems: [], error });
  const rows = parseCsvRows(text);
  if (rows.length < 2) return empty('Filen er tom eller har ingen sæt. Vælg en CSV-eksport med én række pr. sæt.');
  const header = rows[0];
  const cols = findColumns(header);
  const missing = (['date', 'exercise'] as Col[]).filter((c) => cols[c] === undefined);
  if (missing.length) return empty(`Filen mangler kolonnerne: ${missing.map((c) => COL_NAMES[c]).join(', ')}.`);
  if (cols.weight === undefined && cols.reps === undefined && cols.seconds === undefined && cols.distance === undefined)
    return empty('Filen mangler kolonner med vægt, reps, tid eller distance.');
  // En "Duration" uden enhed er træningens varighed, medmindre der ikke er andre tidskolonner og tallene er sekunder
  const headerAt = (c: Col) => (cols[c] === undefined ? '' : header[cols[c]!].toLowerCase());
  const weightLb = /lb/.test(headerAt('weight'));
  const distFactor = /km/.test(headerAt('distance')) ? 1000 : /mi/.test(headerAt('distance')) ? 1609.344 : 1;

  const problems: string[] = [];
  const workouts = new Map<string, ImportedWorkout>();
  const exerciseNames: string[] = [];
  const get = (r: string[], c: Col) => (cols[c] === undefined ? '' : (r[cols[c]!] ?? '').trim());

  rows.slice(1).forEach((r, k) => {
    const line = k + 2;
    const order = get(r, 'setOrder');
    // Rækker som "Rest Timer" eller "Note" er ikke sæt
    if (order && !/^\d+$/.test(order) && !/^[wdf]$/i.test(order)) return;
    const name = get(r, 'exercise');
    const startedAt = parseImportDate(get(r, 'date'));
    if (startedAt === null) {
      problems.push(`Række ${line}: ukendt dato "${get(r, 'date')}".`);
      return;
    }
    if (!name) {
      problems.push(`Række ${line}: mangler øvelsens navn.`);
      return;
    }
    const weightN = parseNumber(get(r, 'weight'));
    const repsN = parseNumber(get(r, 'reps'));
    const secN = parseNumber(get(r, 'seconds'));
    const distN = parseNumber(get(r, 'distance'));
    const bad = [
      [get(r, 'weight'), weightN],
      [get(r, 'reps'), repsN],
      [get(r, 'seconds'), secN],
      [get(r, 'distance'), distN],
    ].find(([raw, n]) => raw !== '' && (n === null || (n as number) < 0));
    if (bad) {
      problems.push(`Række ${line}: kan ikke læse "${bad[0]}".`);
      return;
    }
    if (!(weightN || repsN || secN || distN)) return; // tom række (fx et sæt der aldrig blev lavet)

    const lb = weightLb || /^lbs?$/i.test(get(r, 'unit'));
    const kg = weightN ? (lb ? weightN * KG_PER_LB : weightN) : 0;
    const workoutName = get(r, 'workout') || 'Importeret træning';
    const key = `${startedAt}|${workoutName}`;
    let w = workouts.get(key);
    if (!w) {
      const id = `import-${importHash(key)}`;
      w = { id, name: workoutName, startedAt, exercises: [] };
      const dur = parseImportDuration(get(r, 'duration'));
      if (dur) w.finishedAt = startedAt + dur * 1000;
      workouts.set(key, w);
    }
    if (!w.note) {
      const note = get(r, 'workoutNotes');
      if (note) w.note = note;
    }
    let ex = w.exercises.find((e) => e.name === name);
    if (!ex) {
      ex = { name, sets: [] };
      w.exercises.push(ex);
    }
    if (!exerciseNames.includes(name)) exerciseNames.push(name);
    const set: SetEntry = {
      id: `${w.id}-${w.exercises.indexOf(ex)}-${ex.sets.length}`,
      weight: kg ? numText(kg) : '',
      reps: repsN ? String(Math.round(repsN)) : '',
      rpe: get(r, 'rpe') && parseNumber(get(r, 'rpe')) !== null ? numText(parseNumber(get(r, 'rpe'))!) : '',
      done: true,
    };
    if (secN) set.seconds = String(Math.round(secN));
    if (distN) set.meters = String(Math.round(distN * distFactor));
    if (/^w$/i.test(order)) set.warmup = true;
    if (/^d$/i.test(order)) set.tag = 'drop';
    if (/^f$/i.test(order)) set.tag = 'failure';
    ex.sets.push(set);
  });

  const list = [...workouts.values()].sort((a, b) => a.startedAt - b.startedAt);
  if (!list.length) return { workouts: [], exerciseNames: [], problems, error: 'Der blev ikke fundet nogen sæt i filen.' };
  return { workouts: list, exerciseNames, problems, error: null };
}
