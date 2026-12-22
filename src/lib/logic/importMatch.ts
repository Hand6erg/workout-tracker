// Import from another app 2/4 (#473): match imported exercise names to Løft's exercises
// and add imported workouts to History without duplicates.

import { LIBRARY_EXERCISES, LIBRARY_INFO } from '../exerciseLibrary';
import type { AppState, Equipment, Exercise, ExerciseKind, Muscle, Workout } from '../types';
import type { ImportedWorkout } from './importCsv';
import { importHash } from './importCsv';

/** Navn → sammenligningsnøgle: små bogstaver, kun bogstaver/tal, ét mellemrum */
export function importNameKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9æøå]+/g, ' ')
    .trim();
}

/**
 * Almindelige engelske navne fra andre apps → indbyggede øvelser (nøgler som `importNameKey`).
 * Navne med udstyr i parentes står med deres udstyr, så "Bench Press (Dumbbell)" ikke bliver til stang-bænkpres.
 */
export const ENGLISH_NAMES: Record<string, string> = {
  'bench press': 'bench',
  'bench press barbell': 'bench',
  'barbell bench press': 'bench',
  'flat bench press': 'bench',
  'incline bench press dumbbell': 'incline-db',
  'incline dumbbell press': 'incline-db',
  'incline dumbbell bench press': 'incline-db',
  dips: 'dips',
  dip: 'dips',
  'chest dip': 'dips',
  'triceps dip': 'dips',
  'cable fly': 'cable-fly',
  'cable flyes': 'cable-fly',
  'cable crossover': 'cable-fly',
  'chest fly cable': 'cable-fly',
  deadlift: 'deadlift',
  'deadlift barbell': 'deadlift',
  'barbell deadlift': 'deadlift',
  'conventional deadlift': 'deadlift',
  'pull up': 'pullup',
  'pull ups': 'pullup',
  pullup: 'pullup',
  pullups: 'pullup',
  'bent over row barbell': 'row',
  'bent over row': 'row',
  'barbell row': 'row',
  'row barbell': 'row',
  'lat pulldown': 'lat-pulldown',
  'lat pulldown cable': 'lat-pulldown',
  'lat pull down': 'lat-pulldown',
  'face pull': 'face-pull',
  'face pull cable': 'face-pull',
  squat: 'squat',
  'squat barbell': 'squat',
  'back squat': 'squat',
  'barbell squat': 'squat',
  'back squat barbell': 'squat',
  'romanian deadlift': 'rdl',
  'romanian deadlift barbell': 'rdl',
  rdl: 'rdl',
  'leg press': 'leg-press',
  'leg press machine': 'leg-press',
  lunge: 'lunge',
  lunges: 'lunge',
  'lunge dumbbell': 'lunge',
  'leg curl': 'leg-curl',
  'lying leg curl machine': 'leg-curl',
  'leg curl machine': 'leg-curl',
  'leg extension': 'leg-ext',
  'leg extension machine': 'leg-ext',
  'calf raise': 'calf',
  'standing calf raise': 'calf',
  'standing calf raise machine': 'calf',
  'calf raise machine': 'calf',
  'overhead press': 'ohp',
  'overhead press barbell': 'ohp',
  'military press': 'ohp',
  'shoulder press barbell': 'ohp',
  'strict press': 'ohp',
  'lateral raise': 'lateral',
  'lateral raise dumbbell': 'lateral',
  'side lateral raise': 'lateral',
  'bicep curl': 'curl',
  'biceps curl': 'curl',
  'bicep curl dumbbell': 'curl',
  'hammer curl': 'hammer',
  'hammer curl dumbbell': 'hammer',
  'triceps pushdown': 'pushdown',
  'tricep pushdown': 'pushdown',
  'triceps pushdown cable': 'pushdown',
  'tricep pushdown cable': 'pushdown',
  'skullcrusher': 'skullcrusher',
  'skullcrusher barbell': 'skullcrusher',
  'skull crusher': 'skullcrusher',
  'lying triceps extension barbell': 'skullcrusher',
  plank: 'plank',
  'dead hang': 'dead-hang',
  rowing: 'rower',
  'rowing machine': 'rower',
  rower: 'rower',
  'cable crunch': 'crunch',
};

/** Andre apps skriver tit udstyret til sidst: "Incline Bench Press (Barbell)" */
const EQUIPMENT_ENGLISH: Partial<Record<Equipment, string>> = {
  Stang: 'barbell',
  Håndvægt: 'dumbbell',
  Kabel: 'cable',
  Maskine: 'machine',
};

// Resten af biblioteket: hvert engelsk navn, også med udstyret sidst. Navnene ovenfor går forud.
for (const { id, equipment } of LIBRARY_EXERCISES) {
  const word = EQUIPMENT_ENGLISH[equipment];
  for (const alias of LIBRARY_INFO[id].english) {
    const key = importNameKey(alias);
    ENGLISH_NAMES[key] ??= id;
    if (word) {
      const bare = key.split(' ').filter((w) => w !== word).join(' ');
      ENGLISH_NAMES[`${bare} ${word}`] ??= id;
    }
  }
}

/**
 * Løfts øvelse til et importeret navn (#473): huskede valg først, så samme navn (fx "Bænkpres"),
 * så kendte engelske navne. null = ukendt.
 */
export function matchImportExercise(state: Pick<AppState, 'exercises'> & Partial<Pick<AppState, 'importMatches'>>, name: string): string | null {
  const ids = new Set(state.exercises.map((e) => e.id));
  const remembered = state.importMatches?.[name];
  if (remembered && ids.has(remembered)) return remembered;
  const key = importNameKey(name);
  if (!key) return null;
  const same = state.exercises.find((e) => importNameKey(e.name) === key);
  if (same) return same.id;
  const known = ENGLISH_NAMES[key];
  return known && ids.has(known) ? known : null;
}

/** Id til en øvelse, der oprettes fra et importeret navn – det samme hver gang */
export function importExerciseId(name: string): string {
  return `import-ex-${importHash(importNameKey(name) || name)}`;
}

/** Gæt øvelsens type ud fra de importerede sæt: vægt/reps → reps, ellers distance eller tid */
export function guessImportKind(workouts: ImportedWorkout[], name: string): ExerciseKind {
  const sets = workouts.flatMap((w) => w.exercises.filter((e) => e.name === name).flatMap((e) => e.sets));
  if (sets.some((s) => s.weight || s.reps)) return 'reps';
  if (sets.some((s) => s.meters)) return 'distance';
  if (sets.some((s) => s.seconds)) return 'time';
  return 'reps';
}

const EQUIPMENT_WORDS: [RegExp, Equipment][] = [
  [/\b(barbell|ez bar|trap bar|smith)\b/, 'Stang'],
  [/\b(dumbbells?|kettlebell)\b/, 'Håndvægt'],
  [/\b(cable|band)\b/, 'Kabel'],
  [/\b(machine|plate loaded)\b/, 'Maskine'],
  [/\b(bodyweight|assisted|weighted)\b/, 'Kropsvægt'],
];

const MUSCLE_WORDS: [RegExp, Muscle][] = [
  [/\b(leg|legs|squat|lunges?|calf|calves|hip|glute|glutes|step up|run|running|bike|cycling|walk|walking|hamstring|quad)/, 'Ben'],
  [/\b(crunch|plank|ab|abs|sit up|core|leg raise|russian twist)/, 'Mave'],
  [/\b(curl|bicep|biceps|tricep|triceps|skull|pushdown|kickback)/, 'Arme'],
  [/\b(shoulder|overhead|military|lateral|delt|arnold|shrug|upright)/, 'Skuldre'],
  [/\b(bench|chest|fly|flye|flyes|push up|pec|dip)/, 'Bryst'],
  [/\b(row|pull|pulldown|chin|lat|deadlift|back|hyperextension)/, 'Ryg'],
];

/** Gæt muskelgruppe og udstyr for en ny øvelse ud fra det engelske navn. Kan rettes bagefter på øvelsessiden. */
export function guessImportExercise(name: string): { muscle: Muscle; equipment: Equipment } {
  const key = importNameKey(name);
  const equipment = EQUIPMENT_WORDS.find(([re]) => re.test(key))?.[1] ?? 'Maskine';
  const muscle = MUSCLE_WORDS.find(([re]) => re.test(key))?.[1] ?? 'Ben';
  return { muscle, equipment };
}

/** Rens huskede navnevalg fra gemte data (#473): kun tekst → kendt øvelses-id. Mangler i gamle data. */
export function cleanImportMatches(v: unknown, ids: Set<string>): Record<string, string> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: Record<string, string> = {};
  for (const [name, id] of Object.entries(v as Record<string, unknown>)) {
    if (name && typeof id === 'string' && ids.has(id)) out[name] = id;
  }
  return out;
}

/** Valg for et importeret navn: en eksisterende øvelses id eller "create" (opret som egen øvelse) */
export type ImportChoice = string;
export const IMPORT_CREATE = 'create';

/**
 * Tilføj importerede træninger (#473). Navne uden valg matches automatisk; ukendte navne (eller "create")
 * bliver egne øvelser én gang. Træninger, der allerede ligger i Historik, springes over.
 */
export function importWorkouts(state: AppState, workouts: ImportedWorkout[], choices: Record<string, ImportChoice> = {}): AppState {
  const historyIds = new Set(state.history.map((w) => w.id));
  const fresh = workouts.filter((w) => !historyIds.has(w.id));
  if (!fresh.length) return state;

  const exercises: Exercise[] = [...state.exercises];
  const ids = new Set(exercises.map((e) => e.id));
  const matches: Record<string, string> = { ...(state.importMatches ?? {}) };
  const resolved = new Map<string, string>();
  const created: string[] = [];
  const resolve = (name: string): string => {
    const hit = resolved.get(name);
    if (hit) return hit;
    const choice = choices[name];
    let id = choice && choice !== IMPORT_CREATE && ids.has(choice) ? choice : choice === IMPORT_CREATE ? null : matchImportExercise({ exercises, importMatches: matches }, name);
    if (!id) {
      id = importExerciseId(name);
      if (!ids.has(id)) {
        const kind = guessImportKind(workouts, name);
        exercises.push({
          id,
          name: name.trim(),
          ...guessImportExercise(name),
          custom: true,
          ...(kind !== 'reps' ? { kind } : {}),
        });
        ids.add(id);
        created.push(id);
      }
    }
    resolved.set(name, id);
    matches[name] = id;
    return id;
  };

  const added: Workout[] = fresh.map((w) => ({
    id: w.id,
    name: w.name,
    startedAt: w.startedAt,
    finishedAt: w.finishedAt ?? w.startedAt,
    exercises: w.exercises.map((e, i) => ({ id: `${w.id}-e${i}`, exerciseId: resolve(e.name), sets: e.sets.map((s) => ({ ...s })) })),
    ...(w.note ? { note: w.note } : {}),
  }));

  // En træning eller øvelse, der før blev slettet og nu importeres igen, skal ikke slettes igen ved synkronisering
  const deleted = { ...state.deleted };
  let undeleted = false;
  for (const id of [...added.map((w) => w.id), ...created]) {
    if (id in deleted) {
      delete deleted[id];
      undeleted = true;
    }
  }

  return {
    ...state,
    exercises,
    importMatches: matches,
    history: [...state.history, ...added].sort((a, b) => b.startedAt - a.startedAt),
    ...(undeleted ? { deleted } : {}),
  };
}

export interface ImportPreview {
  /** Nye træninger, der vil blive tilføjet */
  workouts: number;
  /** Sæt i de nye træninger */
  sets: number;
  /** Træninger i filen, der allerede ligger i Historik */
  already: number;
  /** Første og sidste dato i hele filen (null = ingen træninger) */
  from: number | null;
  to: number | null;
  /** Øvelsesnavne i de nye træninger, der matcher en Løft-øvelse */
  matched: number;
  /** Øvelsesnavne, der bliver oprettet som egne øvelser */
  created: number;
}

export interface ImportNameRow {
  /** Navnet i den importerede fil */
  name: string;
  /** Løft-øvelsen, navnet bliver til – null = oprettes som ny egen øvelse */
  exerciseId: string | null;
  /** Antal sæt med navnet i de nye træninger */
  sets: number;
}

/**
 * Øvelsesnavnene i de nye træninger og hvad hvert navn bliver til (#475), med brugerens valg først.
 * Et navn, der før er oprettet som egen øvelse, tæller som matchet.
 */
export function importNameRows(state: AppState, workouts: ImportedWorkout[], choices: Record<string, ImportChoice> = {}): ImportNameRow[] {
  const historyIds = new Set(state.history.map((w) => w.id));
  const ids = new Set(state.exercises.map((e) => e.id));
  const sets = new Map<string, number>();
  for (const w of workouts) {
    if (historyIds.has(w.id)) continue;
    for (const e of w.exercises) sets.set(e.name, (sets.get(e.name) ?? 0) + e.sets.length);
  }
  return [...sets].map(([name, n]) => {
    const choice = choices[name];
    let exerciseId: string | null;
    if (choice === IMPORT_CREATE) exerciseId = null;
    else if (choice && ids.has(choice)) exerciseId = choice;
    else {
      exerciseId = matchImportExercise(state, name);
      if (!exerciseId && ids.has(importExerciseId(name))) exerciseId = importExerciseId(name);
    }
    return { name, exerciseId, sets: n };
  });
}

/** Forhåndsvisning af en import (#474): hvad der er nyt, og hvordan øvelsesnavnene bliver matchet (med valg, #475) */
export function importPreview(state: AppState, workouts: ImportedWorkout[], choices: Record<string, ImportChoice> = {}): ImportPreview {
  const historyIds = new Set(state.history.map((w) => w.id));
  const fresh = workouts.filter((w) => !historyIds.has(w.id));
  const rows = importNameRows(state, workouts, choices);
  const names = rows.map((r) => r.name);
  const matched = rows.filter((r) => r.exerciseId !== null).length;
  const times = workouts.map((w) => w.startedAt);
  return {
    workouts: fresh.length,
    sets: fresh.reduce((a, w) => a + w.exercises.reduce((b, e) => b + e.sets.length, 0), 0),
    already: workouts.length - fresh.length,
    from: times.length ? Math.min(...times) : null,
    to: times.length ? Math.max(...times) : null,
    matched,
    created: names.length - matched,
  };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const shortDate = (ms: number) => new Date(ms).toLocaleDateString('da-DK', { day: 'numeric', month: 'short', year: 'numeric' });

/** "12 træninger · 340 sæt · fra 3. jan. 2025 til 20. nov. 2026" (#474) */
export function importPreviewText(p: ImportPreview): string {
  const parts = [plural(p.workouts, 'træning', 'træninger'), plural(p.sets, 'sæt', 'sæt')];
  if (p.from !== null && p.to !== null) parts.push(p.from === p.to || shortDate(p.from) === shortDate(p.to) ? shortDate(p.from) : `fra ${shortDate(p.from)} til ${shortDate(p.to)}`);
  return parts.join(' · ');
}
