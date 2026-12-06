// Share a template 1/3 (#798): pack a template into a short URL-safe code and add it from one.
// Everything lives in the link itself – no server needed. Built-in exercises travel by id; own
// exercises travel with their name, kind and muscle so the receiver can get them created.

import { EQUIPMENT, EXERCISE_KINDS, MAX_TEMPLATE_REPS, MUSCLES } from '../types';
import type { AppState, Equipment, Exercise, ExerciseKind, Muscle, Template, TemplateExercise } from '../types';
import { uid } from './core';
import { MAX_REST, normalizeSupersets } from './rest';
import { parseTempo } from './tempo';
import { cleanVariation } from './variations';

/** Formatversion i koden – nyere versioner afvises, så gamle apps ikke læser dem forkert */
export const SHARE_VERSION = 1;
/** Længste kode, der læses (tegn) */
export const SHARE_MAX_CODE = 6000;
/** Flest øvelser og sæt pr. øvelse i en delt skabelon */
const MAX_EXERCISES = 40;
const MAX_SETS = 20;
const MAX_NAME = 60;
/** Delen af adressen efter `#`, der bærer koden */
export const SHARE_HASH_KEY = 'del';

/** En egen øvelse i en delt skabelon */
export interface SharedExercise {
  name: string;
  muscle: Muscle;
  equipment: Equipment;
  kind?: ExerciseKind;
  restSeconds?: number;
}

/** En linje i en delt skabelon: en indbygget øvelse (`exerciseId`) eller en egen (`custom`) */
export interface SharedTemplateLine extends Omit<TemplateExercise, 'exerciseId' | 'supersetId'> {
  exerciseId?: string;
  custom?: SharedExercise;
  /** Supersæt-gruppe (samme tal = samme supersæt) */
  group?: number;
}

/** En delt skabelon, læst fra en kode */
export interface SharedTemplate {
  name: string;
  lines: SharedTemplateLine[];
}

// ---- Kodning ----

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(code: string): string | null {
  if (!/^[A-Za-z0-9_-]+$/.test(code)) return null;
  try {
    const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/** Kompakt form i koden (korte nøgler, så linket bliver kort) */
interface PackedLine {
  /** Indbygget øvelses-id (tekst) eller indeks i `c` (tal) */
  x: string | number;
  s: number;
  g?: number;
  r?: [number, number];
  b?: 1;
  v?: string;
  t?: string;
}
interface PackedCustom {
  n: string;
  m: Muscle;
  q: Equipment;
  k?: ExerciseKind;
  p?: number;
}
interface Packed {
  v: number;
  n: string;
  e: PackedLine[];
  c?: PackedCustom[];
}

/** Skabelonen som delekode – eller null, hvis skabelonen ikke findes eller er tom */
export function templateShareCode(state: Pick<AppState, 'templates' | 'exercises'>, templateId: string): string | null {
  const tpl = state.templates.find((t) => t.id === templateId);
  if (!tpl) return null;
  const byId = new Map(state.exercises.map((e) => [e.id, e]));
  const customs: PackedCustom[] = [];
  const customIdx = new Map<string, number>();
  const groups = new Map<string, number>();
  const lines: PackedLine[] = [];
  for (const te of normalizeSupersets(tpl.exercises).slice(0, MAX_EXERCISES)) {
    const ex = byId.get(te.exerciseId);
    if (!ex) continue;
    let x: string | number = ex.id;
    if (ex.custom) {
      if (!customIdx.has(ex.id)) {
        customIdx.set(ex.id, customs.length);
        customs.push({
          n: ex.name,
          m: ex.muscle,
          q: ex.equipment,
          ...(ex.kind && ex.kind !== 'reps' ? { k: ex.kind } : {}),
          ...(ex.restSeconds ? { p: ex.restSeconds } : {}),
        });
      }
      x = customIdx.get(ex.id)!;
    }
    const line: PackedLine = { x, s: te.sets };
    if (te.supersetId) {
      if (!groups.has(te.supersetId)) groups.set(te.supersetId, groups.size + 1);
      line.g = groups.get(te.supersetId);
    }
    if (te.repMin != null && te.repMax != null) line.r = [te.repMin, te.repMax];
    if (te.backOff) line.b = 1;
    if (te.variation) line.v = te.variation;
    if (te.tempo) line.t = te.tempo;
    lines.push(line);
  }
  if (!lines.length) return null;
  const packed: Packed = { v: SHARE_VERSION, n: tpl.name.slice(0, MAX_NAME), e: lines, ...(customs.length ? { c: customs } : {}) };
  return toBase64Url(JSON.stringify(packed));
}

const isInt = (n: unknown, min: number, max: number): n is number => typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max;

function readCustom(c: unknown): SharedExercise | null {
  if (!c || typeof c !== 'object') return null;
  const p = c as Partial<PackedCustom>;
  const name = typeof p.n === 'string' ? p.n.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME) : '';
  if (!name || !MUSCLES.includes(p.m as Muscle) || !EQUIPMENT.includes(p.q as Equipment)) return null;
  const kind = EXERCISE_KINDS.includes(p.k as ExerciseKind) && p.k !== 'reps' ? p.k : undefined;
  return {
    name,
    muscle: p.m as Muscle,
    equipment: p.q as Equipment,
    ...(kind ? { kind } : {}),
    ...(isInt(p.p, 1, MAX_REST) ? { restSeconds: p.p } : {}),
  };
}

/** Læs en delekode. Ødelagte, tomme, for lange eller nyere koder giver null – aldrig en fejl. */
export function parseSharedTemplate(code: unknown): SharedTemplate | null {
  if (typeof code !== 'string') return null;
  const trimmed = code.trim();
  if (!trimmed || trimmed.length > SHARE_MAX_CODE) return null;
  const json = fromBase64Url(trimmed);
  if (json == null) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Partial<Packed>;
  if (p.v !== SHARE_VERSION) return null;
  const name = typeof p.n === 'string' ? p.n.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME) : '';
  if (!name || !Array.isArray(p.e) || p.e.length > MAX_EXERCISES) return null;
  const customs = Array.isArray(p.c) ? p.c.map(readCustom) : [];
  const lines: SharedTemplateLine[] = [];
  for (const item of p.e as unknown[]) {
    if (!item || typeof item !== 'object') return null;
    const l = item as Partial<PackedLine>;
    if (!isInt(l.s, 1, MAX_SETS)) return null;
    const line: SharedTemplateLine = { sets: l.s };
    if (typeof l.x === 'string' && l.x && l.x.length <= 80) line.exerciseId = l.x;
    else if (isInt(l.x, 0, customs.length - 1) && customs[l.x]) line.custom = customs[l.x]!;
    else return null;
    if (isInt(l.g, 1, MAX_EXERCISES)) line.group = l.g;
    if (Array.isArray(l.r) && isInt(l.r[0], 1, MAX_TEMPLATE_REPS) && isInt(l.r[1], l.r[0], MAX_TEMPLATE_REPS)) {
      line.repMin = l.r[0];
      line.repMax = l.r[1];
    }
    if (l.b === 1) line.backOff = true;
    const variation = cleanVariation(l.v);
    if (variation) line.variation = variation;
    const tempo = parseTempo(l.t);
    if (tempo) line.tempo = tempo;
    lines.push(line);
  }
  if (!lines.length) return null;
  return { name, lines };
}

/** Delelinket: appens adresse (uden en gammel `#…`) + `#del=<kode>`. Virker også på testversionen. */
export function sharedTemplateLink(baseUrl: string, code: string): string {
  const base = baseUrl.split('#')[0];
  return `${base}#${SHARE_HASH_KEY}=${code}`;
}

/** Koden fra adressens `#del=…` – eller null, hvis adressen ikke er et delelink */
export function shareCodeFromHash(hash: string): string | null {
  const m = /^#?del=(.*)$/.exec(hash);
  return m ? m[1] : null;
}

/** Antal øvelser og sæt i en delt skabelon (til forhåndsvisningen) */
export function sharedTemplateSize(t: SharedTemplate): { exercises: number; sets: number } {
  return { exercises: t.lines.length, sets: t.lines.reduce((n, l) => n + l.sets, 0) };
}

const sameName = (a: string, b: string) => a.trim().toLocaleLowerCase('da') === b.trim().toLocaleLowerCase('da');

/** Et ledigt skabelonnavn: "Push", ellers "Push (2)", "Push (3)" … */
export function freeTemplateName(templates: Pick<Template, 'name'>[], name: string): string {
  if (!templates.some((t) => sameName(t.name, name))) return name;
  for (let i = 2; ; i++) {
    const candidate = `${name} (${i})`;
    if (!templates.some((t) => sameName(t.name, candidate))) return candidate;
  }
}

/**
 * Tilføj en delt skabelon (#798): ny skabelon med nye id'er. Indbyggede øvelser findes via id
 * (ukendte springes over), egne øvelser genbruges ved samme navn – ellers oprettes de.
 */
export function addSharedTemplate(state: AppState, shared: SharedTemplate, now: number, templateId: string = uid()): AppState {
  const exercises: Exercise[] = [...state.exercises];
  const created = new Map<string, string>();
  const groupIds = new Map<number, string>();
  const lines: TemplateExercise[] = [];
  for (const l of shared.lines) {
    let exerciseId: string | undefined;
    if (l.custom) {
      const c = l.custom;
      const key = c.name.toLocaleLowerCase('da');
      exerciseId = created.get(key) ?? exercises.find((e) => sameName(e.name, c.name))?.id;
      if (!exerciseId) {
        exerciseId = uid();
        exercises.push({
          id: exerciseId,
          name: c.name,
          muscle: c.muscle,
          equipment: c.equipment,
          custom: true,
          ...(c.kind ? { kind: c.kind } : {}),
          ...(c.restSeconds ? { restSeconds: c.restSeconds } : {}),
          updatedAt: now,
        });
      }
      created.set(key, exerciseId);
    } else if (l.exerciseId && exercises.some((e) => e.id === l.exerciseId)) {
      exerciseId = l.exerciseId;
    }
    if (!exerciseId) continue;
    const te: TemplateExercise = { exerciseId, sets: l.sets };
    if (l.group != null) {
      if (!groupIds.has(l.group)) groupIds.set(l.group, uid());
      te.supersetId = groupIds.get(l.group);
    }
    if (l.repMin != null && l.repMax != null) {
      te.repMin = l.repMin;
      te.repMax = l.repMax;
    }
    if (l.backOff) te.backOff = true;
    if (l.variation) te.variation = l.variation;
    if (l.tempo) te.tempo = l.tempo;
    lines.push(te);
  }
  if (!lines.length) return state;
  const tpl: Template = { id: templateId, name: freeTemplateName(state.templates, shared.name), exercises: normalizeSupersets(lines), updatedAt: now };
  return { ...state, exercises, templates: [...state.templates, tpl] };
}

/** "Push – 5 øvelser, 15 sæt" (#799) – til del-teksten og forhåndsvisningen */
export function sharedTemplateSummary(name: string, size: { exercises: number; sets: number }): string {
  return `${name} – ${size.exercises} ${size.exercises === 1 ? 'øvelse' : 'øvelser'}, ${size.sets} sæt`;
}

/** Linjerne i en delt skabelon med navn til forhåndsvisningen (#799). `isNew` = en egen øvelse, modtageren ikke har. */
export function sharedTemplatePreview(state: Pick<AppState, 'exercises'>, t: SharedTemplate): { name: string; sets: number; isNew: boolean }[] {
  const out: { name: string; sets: number; isNew: boolean }[] = [];
  for (const l of t.lines) {
    if (l.custom) {
      const c = l.custom;
      out.push({ name: c.name, sets: l.sets, isNew: !state.exercises.some((e) => sameName(e.name, c.name)) });
    } else {
      const ex = state.exercises.find((e) => e.id === l.exerciseId);
      if (ex) out.push({ name: ex.name, sets: l.sets, isNew: false });
    }
  }
  return out;
}
