// Smarter exercise search (#610): English names, nicknames, muscle, equipment and one small typo.

import { LIBRARY_INFO } from '../exerciseLibrary';
import type { Exercise } from '../types';

/** Hvorfor en øvelse matchede søgningen */
export type SearchReason = 'name' | 'alias' | 'muscle' | 'equipment' | 'typo';

export interface ExerciseSearchHit {
  exercise: Exercise;
  reason: SearchReason;
  /** Det alias, der matchede (ved 'alias' og evt. 'typo') */
  alias?: string;
  /** Om aliaset er et engelsk navn eller et kælenavn */
  aliasKind?: 'english' | 'nickname';
}

interface Aliases {
  english: string[];
  nicknames?: string[];
}

/** Engelske navne og kælenavne for de indbyggede øvelser (efter id) */
export const EXERCISE_ALIASES: Record<string, Aliases> = {
  bench: { english: ['bench', 'bench press', 'flat bench'] },
  'incline-db': { english: ['incline bench', 'incline dumbbell press', 'incline db press'] },
  dips: { english: ['dip', 'chest dip', 'triceps dip'] },
  'cable-fly': { english: ['cable fly', 'cable crossover', 'chest fly'] },
  deadlift: { english: ['deadlift', 'conventional deadlift'], nicknames: ['dl'] },
  pullup: { english: ['pull up', 'pullups'] },
  row: { english: ['barbell row', 'bent over row', 'row'] },
  'lat-pulldown': { english: ['lat pulldown', 'pulldown'], nicknames: ['lats'] },
  'face-pull': { english: ['face pull', 'rear delt pull'] },
  squat: { english: ['squat', 'back squat'], nicknames: ['knæbøj'] },
  rdl: { english: ['romanian deadlift'], nicknames: ['rdl'] },
  'leg-press': { english: ['leg press'] },
  lunge: { english: ['lunge'], nicknames: ['udfald'] },
  'leg-curl': { english: ['leg curl', 'hamstring curl'], nicknames: ['lårcurl'] },
  'leg-ext': { english: ['leg extension', 'quad extension'], nicknames: ['benstræk'] },
  calf: { english: ['calf raise', 'calves'], nicknames: ['tåhævning'] },
  ohp: { english: ['overhead press', 'ohp', 'military press', 'shoulder press', 'strict press'], nicknames: ['skulderpres'] },
  lateral: { english: ['lateral raise', 'side raise'] },
  curl: { english: ['bicep curl', 'biceps curl', 'curl'] },
  hammer: { english: ['hammer curl'] },
  pushdown: { english: ['triceps pushdown', 'tricep pushdown', 'pressdown'] },
  skullcrusher: { english: ['skull crusher', 'lying triceps extension'], nicknames: ['fransk pres'] },
  plank: { english: ['plank'] },
  'dead-hang': { english: ['dead hang', 'hang'] },
  'farmers-walk': { english: ['farmers walk', 'farmers carry', 'loaded carry'] },
  rower: { english: ['rowing machine', 'rower', 'erg'], nicknames: ['roergometer'] },
  crunch: { english: ['cable crunch', 'crunch'] },
  ...LIBRARY_INFO,
};

/**
 * Søgenøgle: små bogstaver, accenter fjernet (men æ/ø/å bevares), og kun bogstaver og tal
 * – så "Pull-up", "pull up" og "pullup" er ens.
 */
export function searchKey(text: string): string {
  let out = '';
  for (const ch of text.toLowerCase()) {
    const c = 'æøå'.includes(ch) ? ch : ch.normalize('NFD').replace(/[̀-ͯ]/g, '');
    out += c;
  }
  return out.replace(/[^a-z0-9æøå]+/g, '');
}

/** Højst én lille tastefejl: ét bogstav for meget, for lidt, byttet om eller ændret */
export function withinOneTypo(a: string, b: string): boolean {
  if (a === b) return true;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  if (la === lb) {
    const diff: number[] = [];
    for (let i = 0; i < la; i++) if (a[i] !== b[i]) diff.push(i);
    if (diff.length === 1) return true;
    return diff.length === 2 && diff[1] === diff[0] + 1 && a[diff[0]] === b[diff[1]] && a[diff[1]] === b[diff[0]];
  }
  const [short, long] = la < lb ? [a, b] : [b, a];
  let i = 0;
  while (i < short.length && short[i] === long[i]) i++;
  return short.slice(i) === long.slice(i + 1);
}

/** Mindste søgelængde (uden mellemrum), før en tastefejl tolereres */
export const TYPO_MIN_LENGTH = 4;

function aliasesOf(e: Exercise): { text: string; kind: 'english' | 'nickname' }[] {
  if (e.custom) return [];
  const a = EXERCISE_ALIASES[e.id];
  if (!a) return [];
  return [
    ...a.english.map((text) => ({ text, kind: 'english' as const })),
    ...(a.nicknames ?? []).map((text) => ({ text, kind: 'nickname' as const })),
  ];
}

/** Rang (lavere = bedre) og hvorfor – eller null, hvis øvelsen ikke matcher */
function rankExercise(e: Exercise, q: string): { rank: number; hit: Omit<ExerciseSearchHit, 'exercise'> } | null {
  const name = searchKey(e.name);
  if (name === q) return { rank: 0, hit: { reason: 'name' } };
  if (name.startsWith(q)) return { rank: 1, hit: { reason: 'name' } };
  if (name.includes(q)) return { rank: 2, hit: { reason: 'name' } };

  const aliases = aliasesOf(e).map((a) => ({ ...a, key: searchKey(a.text) }));
  const aliasTiers: [number, (k: string) => boolean][] = [
    [3, (k) => k === q],
    [4, (k) => k.startsWith(q)],
    [5, (k) => q.length >= 3 && k.includes(q)],
  ];
  for (const [rank, test] of aliasTiers) {
    const a = aliases.find((x) => test(x.key));
    if (a) return { rank, hit: { reason: 'alias', alias: a.text, aliasKind: a.kind } };
  }

  if (searchKey(e.muscle).startsWith(q)) return { rank: 6, hit: { reason: 'muscle' } };
  if (searchKey(e.equipment).startsWith(q)) return { rank: 7, hit: { reason: 'equipment' } };

  if (q.length >= TYPO_MIN_LENGTH) {
    const nameTypo = withinOneTypo(q, name) || (name.length > q.length && withinOneTypo(q, name.slice(0, q.length)));
    if (nameTypo) return { rank: 8, hit: { reason: 'typo' } };
    const a = aliases.find((x) => withinOneTypo(q, x.key));
    if (a) return { rank: 8, hit: { reason: 'typo', alias: a.text, aliasKind: a.kind } };
  }
  return null;
}

/**
 * Tilgivende øvelsessøgning (#610), bedste match først:
 * præcist navn > navnet starter med > navnet indeholder > engelsk navn/kælenavn > muskel > udstyr > én tastefejl.
 * Lige gode match sorteres efter navn. En tom søgning giver alle øvelser i den oprindelige rækkefølge.
 */
export function searchExercises(state: { exercises: Exercise[] }, query: string): ExerciseSearchHit[] {
  const q = searchKey(query);
  if (!q) return state.exercises.map((exercise) => ({ exercise, reason: 'name' as const }));
  const ranked: { rank: number; hit: ExerciseSearchHit }[] = [];
  for (const exercise of state.exercises) {
    const r = rankExercise(exercise, q);
    if (r) ranked.push({ rank: r.rank, hit: { exercise, ...r.hit } });
  }
  ranked.sort((a, b) => a.rank - b.rank || a.hit.exercise.name.localeCompare(b.hit.exercise.name, 'da'));
  return ranked.map((r) => r.hit);
}

/** Lille grå forklaring under navnet, når øvelsen ikke matchede på selve navnet (#611) */
export function searchHint(hit: ExerciseSearchHit): string | null {
  switch (hit.reason) {
    case 'alias':
      return hit.aliasKind === 'nickname' ? `kaldes også: ${hit.alias}` : `engelsk: ${hit.alias}`;
    case 'muscle':
      return `muskel: ${hit.exercise.muscle}`;
    case 'equipment':
      return `udstyr: ${hit.exercise.equipment}`;
    case 'typo':
      return `mente du ${hit.exercise.name}?`;
    default:
      return null;
  }
}
