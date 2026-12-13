// Actions, the reducer and undo.

import { STARTER_PROGRAMS } from '../starterPrograms';
import { MAX_TEMPLATE_REPS, MUSCLES } from '../types';
import type { ActivityKind, AppState, BodyMeasurement, BreakKind, EffortScale, Equipment, Exercise, ExerciseKind, IntervalConfig, LiftGoal, MovementPattern, Muscle, OneRmCalcInput, SetEntry, StrengthFormula, Template, TemplateExercise, Theme, WeightUnit, Workout, WorkoutExercise } from '../types';
import { DEFAULT_PLATES, DEFAULT_PLATES_LB, dropSetWeight, exerciseKind, isDropSet, isSetFilled, num, uid, withSideReps } from './core';
import { suspectFixPatch, suspectSet } from './typos';
import { dropFromTrash, emptyTrash, restoreFromTrash } from './trash';
import { fromDisplay, isWeightUnit, previousSetsFor, stopTimer, toDisplay } from './format';
import { DAY_MS, cleanTrainingDays } from './calendar';
import { clampSetTarget, setTargetsOf } from './muscles';
import { warmupBaseWeight, warmupSets, warmupSetsFor } from './plates';
import { MAX_REST, normalizeSupersets, restAfterSet, roundComplete, withFreshSupersetIds, workIdxOf } from './rest';
import { withNote } from './exercises';
import { createTemplate, createTemplates } from './pasteProgram';
import { addInjury, deleteInjury, endInjury, skipInjuredExercise, type NewInjury } from './injuries';
import { bumpWeightValue, validWeightStep, weightStep, weightStepLb } from './weightStep';
import { isBodyweight } from './milestones';
import { markGoalsReached, programPosition, programTemplates, starterPrefix } from './goals';
import { withFeeling } from './feeling';
import { WORKOUT_CHANGES, moveExerciseBlock } from './order';
import { parkExercise, unparkExercise } from './park';
import type { WorkoutChange } from './order';
import { cleanCues, mergeStates } from './sync';
import { BACKUP_SNOOZE_DAYS, cleanBreak, isTheme } from './storage';
import { cleanIntervalConfig, finisherFromRun, finisherWorkout, withFinisher } from './interval';
import { stallSessions } from './repMax';
import { isPattern } from './balance';
import { cleanSecondaryMuscles } from './secondaryMuscles';
import { workoutProgress } from './progress';
import { FORGOTTEN_SNOOZE_DAYS } from './forgotten';
import { cleanTargetWeight } from './bodyTrend';
import { PAST_DEFAULT_MINUTES, defaultPastStart } from './pastWorkout';
import { withHidden } from './hiddenExercises';
import { withSetNote } from './setNotes';
import { isEffortScale } from './effort';
import { pinKeyLift, unpinKeyLift } from './keyLifts';
import { backOffFill, backOffWeightText, validBackOffPct } from './backOff';
import { importWorkouts } from './importMatch';
import { duplicatePairKey, mergeExercises } from './mergeExercises';
import { exerciseLabel, variationOf, withVariation } from './variations';
import { tempoFillSetId, tempoOf, withTempo } from './tempo';
import { targetSecondsOf, withTargetSeconds } from './countdown';
import type { ImportChoice } from './importMatch';
import { dismissInstall, noteAppOpened } from './install';
import { applyTemplateChanges } from './templateUpdate';
import { fixWorkoutEnd, keepWorkoutGoing } from './unfinished';
import { addTemplateFolder, archiveTemplate, deleteTemplateFolder, moveTemplate, moveTemplateFolder, moveTemplateToFolder, renameTemplateFolder, toggleTemplateFolder } from './templateFolders';
import type { ImportedWorkout } from './importCsv';
import { isStrengthFormula } from './strength';
import { cleanActivity, sortActivities } from './activities';
import { cleanQuickPrefs, type QuickExercise, type QuickWorkoutPrefs } from './quickWorkout';
import { resolveStartAction, type StartAction } from './shortcuts';
import { CHALLENGE_PRESETS, markChallengesCompleted, newChallenge, type NewChallenge } from './challenges';
import { addSharedTemplate, type SharedTemplate } from './shareTemplate';
import { cleanCalcInput } from './oneRmCalc';
import { GYM_ACTIONS, reduceGym, withGymSync, type GymAction } from './gyms';

export type Action =
  | (WorkoutChange & { edit?: boolean })
  /** Træningssteder (#502) */
  | GymAction
  /** "Ret til 80 kg" i "Tjek for tastefejl" (#445): retter et mistænkeligt sæt i en færdig træning til forslaget */
  /** "Importér" fra en anden app (#473): træninger fra CSV-filen og valgte øvelser pr. navn (id eller "create") */
  | { type: 'IMPORT_WORKOUTS'; workouts: ImportedWorkout[]; choices?: Record<string, ImportChoice> }
  | { type: 'FIX_SUSPECT_SET'; workoutId: string; weId: string; setId: string }
  | { type: 'START_WORKOUT'; templateId?: string; now: number; /** Øvelser i en tom træning (#452) */ exerciseIds?: string[] }
  /** Genvej fra app-ikonet (#532): starter højst én træning og rører aldrig en kørende træning */
  /** Start en genereret træning fra "Lav en træning" (#596) */
  | { type: 'START_QUICK_WORKOUT'; plan: QuickExercise[]; name: string; now: number }
  /** Gem en genereret plan som skabelon (#597) */
  | { type: 'SAVE_QUICK_TEMPLATE'; plan: QuickExercise[]; name: string }
  /** Husk de sidste valg i "Lav en træning" (#597) */
  | { type: 'SET_QUICK_PREFS'; prefs: QuickWorkoutPrefs }
  /** Vælg formel til styrkescoren (#603) – null nulstiller */
  | { type: 'SET_STRENGTH_FORMULA'; formula: StrengthFormula | null }
  | { type: 'RUN_START_ACTION'; action: StartAction | null; now: number }
  /** Start en udfordring (#540) – en indbygget (`presetId`) eller ens egen (`challenge`) */
  | { type: 'START_CHALLENGE'; presetId?: string; challenge?: NewChallenge; now: number }
  | { type: 'CANCEL_CHALLENGE'; id: string; now: number }
  | { type: 'ADD_INJURY'; injury: NewInjury; now: number; id?: string }
  | { type: 'END_INJURY'; id: string; now: number }
  | { type: 'DELETE_INJURY'; id: string }
  | { type: 'SKIP_INJURED_EXERCISE'; weId: string }
  | { type: 'REPEAT_WORKOUT'; workoutId: string; now: number; replace?: boolean }
  | { type: 'CANCEL_WORKOUT' }
  | { type: 'FINISH_WORKOUT'; now: number; includeUnchecked?: boolean; endAt?: number }
  | { type: 'KEEP_WORKOUT_GOING'; now: number }
  | { type: 'FIX_WORKOUT_END'; workoutId: string; now: number }
  | { type: 'PAUSE_WORKOUT'; now: number }
  | { type: 'RESUME_WORKOUT'; now: number }
  | { type: 'EDIT_WORKOUT'; workoutId: string }
  | { type: 'SAVE_EDIT' }
  | { type: 'CANCEL_EDIT' }
  /** Opens a new past workout in the editor (#637). Defaults: yesterday at the current hour, 60 min. */
  | { type: 'NEW_PAST_WORKOUT'; now: number; templateId?: string; startedAt?: number; durationMin?: number }
  | { type: 'SET_EDIT_TIMING'; startedAt: number; durationMin: number; now: number }
  | { type: 'ADJUST_REST'; delta: number }
  | { type: 'SKIP_REST' }
  | { type: 'SET_INTERVAL_CONFIG'; config: IntervalConfig }
  | { type: 'START_INTERVAL'; config: IntervalConfig; now: number }
  | { type: 'STOP_INTERVAL' }
  | { type: 'SAVE_FINISHER'; now: number; rounds?: number | null }
  | { type: 'REMOVE_FINISHER'; finisherId: string; workoutId?: string }
  | { type: 'SAVE_FINISHER_AS_WORKOUT'; now: number; rounds?: number | null }
  | { type: 'SET_REST_SECONDS'; seconds: number }
  | { type: 'SET_EXERCISE_REST'; exerciseId: string; seconds?: number }
  /** Eget vægtspring for en øvelse (#437). `step` mangler = tilbage til forslaget; ugyldige værdier ignoreres */
  | { type: 'SET_WEIGHT_STEP'; exerciseId: string; step?: number }
  /** Skjul eller vis en øvelse i lister og vælgere (#652). Rører ikke historik, skabeloner eller den aktive træning */
  | { type: 'SET_EXERCISE_HIDDEN'; exerciseId: string; hidden: boolean }
  /** Back-off-procent pr. øvelse (#465), 5–30 i spring af 5. Uden pct = tilbage til 10 % */
  | { type: 'SET_BACK_OFF_PCT'; exerciseId: string; pct?: number }
  /** Gem/ryd en testet 1RM for en øvelse (#250). `weight` mangler eller ≤ 0 = ryd */
  | { type: 'SET_TESTED_1RM'; exerciseId: string; weight?: number }
  /** Egne teknik-tips på en egen øvelse (#337). Tom tekst = fjern */
  | { type: 'SET_EXERCISE_CUES'; exerciseId: string; cues: string }
  | { type: 'SET_BAR_WEIGHT'; weight: number }
  | { type: 'SET_WEEKLY_GOAL'; goal: number }
  | { type: 'SET_SHOW_HINTS'; on: boolean }
  | { type: 'SET_REST_SOUND'; on: boolean }
  | { type: 'SET_REST_VIBRATE'; on: boolean }
  | { type: 'SET_KEEP_AWAKE'; on: boolean }
  | { type: 'SET_REST_NOTIFY'; on: boolean }
  | { type: 'SET_SHOW_RPE'; on: boolean }
  | { type: 'SET_EFFORT_SCALE'; scale: EffortScale }
  | { type: 'PIN_KEY_LIFT'; exerciseId: string }
  | { type: 'UNPIN_KEY_LIFT'; exerciseId: string }
  | { type: 'SET_UNIT'; unit: WeightUnit }
  | { type: 'SET_SHOW_TIME_LEFT'; on: boolean }
  /** Farvetema (#293). Ukendte værdier ignoreres. */
  | { type: 'SET_THEME'; theme: Theme }
  | { type: 'SET_LARGE_TEXT'; on: boolean }
  | { type: 'SET_AUTO_JUMP'; on: boolean }
  | { type: 'SET_WEIGHT_BUTTONS'; on: boolean }
  | { type: 'BACKUP_TAKEN'; now: number }
  | { type: 'SNOOZE_BACKUP'; now: number }
  | { type: 'DISMISS_INSTALL'; now: number }
  | { type: 'APP_OPENED'; now: number }
  | { type: 'DISMISS_STARTER_CARD' }
  /** Kropsvægt i kg (#206). 0, negativ eller ugyldig = ikke angivet. */
  | { type: 'SET_BODY_WEIGHT'; kg: number }
  | { type: 'SET_TARGET_WEIGHT'; kg: number | null }
  /** Husk sidste vægt (kg) × reps i 1RM-beregneren (#547). null = glem */
  | { type: 'SET_CALC_INPUT'; input: OneRmCalcInput | null }
  | { type: 'SET_TRAINING_DAYS'; days: number[] }
  | { type: 'TOGGLE_FAVORITE'; exerciseId: string }
  | { type: 'DROP_EXERCISE'; exerciseId: string }
  | { type: 'UNDROP_EXERCISE'; exerciseId: string }
  | { type: 'SNOOZE_FORGOTTEN'; exerciseId: string; now: number }
  | { type: 'HIDE_ON_THIS_DAY'; workoutId: string }
  | { type: 'SET_PROGRAM'; templateIds: string[] }
  | { type: 'USE_STARTER_PROGRAM'; programId: string; now: number }
  | { type: 'SET_SET_TARGET'; muscle: Muscle; value: number | null }
  | { type: 'SKIP_PROGRAM' }
  | { type: 'ADD_MEASUREMENT'; id: string; date: number; weight?: number; bodyFat?: number; waist?: number }
  | { type: 'DELETE_MEASUREMENT'; id: string }
  | { type: 'TOGGLE_PLATE'; plate: number }
  /** Læg en egen øvelse sammen med en anden (#581) – al historik og alle indstillinger flyttes */
  | { type: 'MERGE_EXERCISES'; fromId: string; intoId: string; now: number }
  | { type: 'NOT_DUPLICATES'; aId: string; bId: string }
  | { type: 'ADD_CUSTOM_EXERCISE'; id: string; name: string; muscle: Muscle; equipment: Equipment; kind?: ExerciseKind; pattern?: MovementPattern; secondaryMuscles?: Muscle[] }
  /** Vælg bevægelsesmønster for en egen øvelse (#369) */
  | { type: 'SET_EXERCISE_PATTERN'; exerciseId: string; pattern: MovementPattern }
  /** Hjælpemuskler for en egen øvelse (#568) */
  | { type: 'SET_SECONDARY_MUSCLES'; exerciseId: string; muscles: Muscle[]; now: number }
  /** Én side ad gangen (#395) – for både egne og indbyggede øvelser */
  | { type: 'SET_EXERCISE_UNILATERAL'; exerciseId: string; on: boolean }
  | { type: 'SAVE_TEMPLATE_FROM_WORKOUT'; workoutId: string; name: string }
  | { type: 'ADD_SHARED_TEMPLATE'; shared: SharedTemplate; now: number; id?: string }
  | { type: 'CREATE_TEMPLATE'; name: string; exercises: TemplateExercise[]; now: number; id?: string }
  | { type: 'CREATE_TEMPLATES'; templates: { name: string; exercises: TemplateExercise[]; id?: string }[]; now: number }
  | { type: 'DELETE_TEMPLATE'; templateId: string }
  | { type: 'ADD_TEMPLATE_FOLDER'; name: string }
  | { type: 'MOVE_TEMPLATE_TO_FOLDER'; templateId: string; folder: string | null }
  | { type: 'RENAME_TEMPLATE_FOLDER'; from: string; to: string }
  | { type: 'DELETE_TEMPLATE_FOLDER'; name: string }
  | { type: 'ARCHIVE_TEMPLATE'; templateId: string; archived: boolean }
  | { type: 'MOVE_TEMPLATE'; templateId: string; dir: -1 | 1 }
  | { type: 'MOVE_TEMPLATE_FOLDER'; name: string; dir: -1 | 1 }
  | { type: 'TOGGLE_TEMPLATE_FOLDER'; name: string }
  | { type: 'SET_TEMPLATE_REPS'; templateId: string; index: number; min: number | null; max: number | null }
  /** "1 topsæt + back-off" på en øvelse i en skabelon (#467) */
  | { type: 'SET_TEMPLATE_BACK_OFF'; templateId: string; index: number; on: boolean }
  /** Løftetempo på en øvelse i en skabelon (#561); null = intet tempo. Ugyldigt tempo ignoreres. */
  | { type: 'SET_TEMPLATE_TEMPO'; templateId: string; index: number; tempo: string | null }
  | { type: 'SET_TEMPLATE_TARGET_SECONDS'; templateId: string; index: number; seconds: number | null }
  | { type: 'SWAP_IN_TEMPLATE'; templateId: string; fromExerciseId: string; toExerciseId: string }
  /** Ny rækkefølge for skabelonens øvelser (#375): alle øvelsernes exerciseId i den nye rækkefølge */
  | { type: 'REORDER_TEMPLATE'; templateId: string; exerciseIds: string[] }
  | { type: 'APPLY_TEMPLATE_CHANGES'; workoutId: string; changeIds: string[] }
  | { type: 'DELETE_WORKOUT'; workoutId: string }
  /** Maskinen er optaget (#627): flyt øvelsen (og dens supersæt) til sidst, eller hent den tilbage */
  | { type: 'PARK_EXERCISE'; weId: string }
  | { type: 'UNPARK_EXERCISE'; weId: string }
  | { type: 'IMPORT_STATE'; state: AppState }
  | { type: 'CLOSE_SUMMARY' }
  | { type: 'ADD_GOAL'; id: string; exerciseId: string; weight: number; reps: number; targetDate?: number; now: number }
  | { type: 'DELETE_GOAL'; goalId: string }
  | { type: 'ADD_BREAK'; id: string; from: number; to: number; kind: BreakKind }
  | { type: 'DELETE_BREAK'; breakId: string }
  /** Andre aktiviteter (#804) */
  | { type: 'ADD_ACTIVITY'; id: string; kind: ActivityKind; startedAt: number; minutes: number; note?: string }
  | { type: 'EDIT_ACTIVITY'; activityId: string; kind: ActivityKind; startedAt: number; minutes: number; note?: string }
  | { type: 'DELETE_ACTIVITY'; activityId: string }
  | { type: 'SET_ACTIVITIES_COUNT'; on: boolean }
  | { type: 'DISMISS_RECAP'; key: string }
  | { type: 'HIDE_YEAR_REVIEW'; year: number }
  /** Skjul "står stille"-påmindelsen for en øvelse (#360) */
  | { type: 'DISMISS_STALL'; exerciseId: string }
  | { type: 'MERGE_REMOTE'; remote: AppState }
  /** Fortryd den seneste sletning (#221) – oplysningerne kommer fra `lastDeletion` */
  | { type: 'UNDO_DELETE'; deletion: Deletion }
  // Papirkurv (#658)
  | { type: 'RESTORE_FROM_TRASH'; id: string }
  | { type: 'DELETE_FROM_TRASH'; id: string }
  | { type: 'EMPTY_TRASH' };

/* ---------- Rep-intervaller (#257) ---------- */

/** Et gyldigt rep-interval: hele tal, 1 ≤ min ≤ max ≤ 50 */
export function validRepRange(min: number | null | undefined, max: number | null | undefined): boolean {
  if (typeof min !== 'number' || typeof max !== 'number') return false;
  if (!Number.isInteger(min) || !Number.isInteger(max)) return false;
  return min >= 1 && max <= MAX_TEMPLATE_REPS && min <= max;
}

/** Rep-intervallet som felter til at sprede ind i en øvelse – tomt objekt, hvis der ikke er et gyldigt interval */
export function repRangeOf(e: { repMin?: number; repMax?: number }): { repMin?: number; repMax?: number } {
  return validRepRange(e.repMin, e.repMax) ? { repMin: e.repMin, repMax: e.repMax } : {};
}

/** Back-off-flaget (#467) som felt til at sprede ind i en øvelse – tomt objekt uden flag */
export function backOffFlagOf(e: { backOff?: boolean }): { backOff?: true } {
  return e.backOff === true ? { backOff: true } : {};
}

/** "8–12" (eller "10", hvis min = max). null uden interval. */
export function formatRepRange(e: { repMin?: number; repMax?: number }): string | null {
  if (!validRepRange(e.repMin, e.repMax)) return null;
  return e.repMin === e.repMax ? String(e.repMin) : `${e.repMin}–${e.repMax}`;
}

/** En øvelse i en skabelon som tekst: "Bænkpres 3 × 8–12" eller "Bænkpres 3 sæt" */
export function formatTemplateLine(exercise: Pick<Exercise, 'name'> | undefined, te: TemplateExercise): string {
  const name = exerciseLabel(exercise?.name ?? '?', te.variation);
  const range = formatRepRange(te);
  const line = range ? `${name} ${te.sets} × ${range}` : `${name} ${te.sets} sæt`;
  return te.backOff === true ? `${line} (topsæt + back-off)` : line;
}

function emptySet(): SetEntry {
  return { id: uid(), weight: '', reps: '', rpe: '', done: false };
}

function newWorkoutExercise(exerciseId: string, sets = 1): WorkoutExercise {
  return { id: uid(), exerciseId, sets: Array.from({ length: Math.max(1, sets) }, emptySet) };
}

function defaultWorkoutName(now: number): string {
  const h = new Date(now).getHours();
  if (h < 5) return 'Nattræning';
  if (h < 11) return 'Morgentræning';
  if (h < 17) return 'Eftermiddagstræning';
  return 'Aftentræning';
}

function mapActive(state: AppState, fn: (w: Workout) => Workout): AppState {
  if (!state.active) return state;
  const active = fn(state.active);
  return active === state.active ? state : { ...state, active };
}

/** Afslutter en igangværende pause og lægger den til den samlede pausetid */
function endPause(w: Workout, now: number): Workout {
  if (!w.pausedAt) return w;
  const { pausedAt, ...rest } = w;
  return { ...rest, pausedMs: (w.pausedMs ?? 0) + Math.max(0, now - pausedAt) };
}

/** Samlet pausetid (ms) indtil `now`, inkl. en igangværende pause */
function pausedMsAt(w: Workout, now: number): number {
  return (w.pausedMs ?? 0) + (w.pausedAt ? Math.max(0, now - w.pausedAt) : 0);
}

/** Træningens varighed i ms – tid sat på pause tæller ikke med */
export function workoutDuration(w: Workout, now: number): number {
  const end = w.finishedAt ?? w.pausedAt ?? now;
  return Math.max(0, end - w.startedAt - (w.pausedMs ?? 0));
}

/** Længste tilladte varighed for en træning, når den rettes bagefter (#93) */
export const MAX_DURATION_MIN = 24 * 60;

/**
 * Tjekker navn, starttid og varighed for en rettet træning (#93).
 * Returnerer en dansk fejlbesked, eller null hvis alt er i orden.
 */
export function workoutTimingError(name: string, startedAt: number, durationMin: number, now: number): string | null {
  if (!name.trim()) return 'Træningen skal have et navn.';
  if (!Number.isFinite(startedAt)) return 'Vælg en gyldig dato og starttid.';
  if (startedAt > now) return 'Datoen kan ikke ligge i fremtiden.';
  if (!Number.isFinite(durationMin) || durationMin <= 0) return 'Varigheden skal være mindst 1 minut.';
  if (durationMin > MAX_DURATION_MIN) return 'Varigheden kan højst være 24 timer.';
  return null;
}

/** Dyb kopi af en træning, så kladden aldrig deler objekter med historikken */
function structuredCloneWorkout(w: Workout): Workout {
  return { ...w, exercises: w.exercises.map((e) => ({ ...e, sets: e.sets.map((x) => ({ ...x })) })) };
}

/** Et bekræftet sæt (#443) skal bekræftes igen, hvis vægt eller reps ændres */
function unconfirmIfChanged(before: SetEntry, after: SetEntry): SetEntry {
  if (!after.confirmed || (after.weight === before.weight && after.reps === before.reps)) return after;
  const { confirmed: _c, ...rest } = after;
  return rest;
}

function mapExercise(w: Workout, weId: string, fn: (e: WorkoutExercise) => WorkoutExercise): Workout {
  return { ...w, exercises: w.exercises.map((e) => (e.id === weId ? fn(e) : e)) };
}

/**
 * Udfører en træningshandling på kladden (#90): kladden lægges midlertidigt ind som "aktiv" træning,
 * så alle sæt-/øvelseshandlinger kan genbruges. Kun kladden tages med tilbage – den aktive træning,
 * pausetimeren og resten af tilstanden røres aldrig. Historikken før kladden bruges til "forrige".
 */
function reduceDraft(state: AppState, action: WorkoutChange): AppState {
  const draft = state.editing;
  if (!draft) return state;
  const scratch: AppState = {
    ...state,
    history: state.history.filter((w) => w.id !== draft.id && w.startedAt < draft.startedAt),
    active: draft,
    rest: null,
  };
  const editing = reducer(scratch, action).active;
  return !editing || editing === draft ? state : { ...state, editing };
}

export function reducer(state: AppState, action: Action): AppState {
  const next = GYM_ACTIONS.has(action.type) ? reduceGym(state, action as GymAction) : reduceApp(state, action as Exclude<Action, GymAction>);
  return withGymSync(state, next, action.type);
}

function reduceApp(state: AppState, action: Exclude<Action, GymAction>): AppState {
  if ('edit' in action && action.edit && WORKOUT_CHANGES.has(action.type)) {
    const { edit: _edit, ...change } = action;
    return reduceDraft(state, change as WorkoutChange);
  }
  switch (action.type) {
    case 'EDIT_WORKOUT': {
      const w = state.history.find((x) => x.id === action.workoutId);
      return w ? { ...state, editing: structuredCloneWorkout(w) } : state;
    }
    case 'NEW_PAST_WORKOUT': {
      const startedAt = action.startedAt ?? defaultPastStart(action.now);
      const durationMin = action.durationMin ?? PAST_DEFAULT_MINUTES;
      if (workoutTimingError('-', startedAt, durationMin, action.now)) return state;
      // Build the exercises exactly like starting a workout, but at the past start time
      const started = reducer({ ...state, active: null }, { type: 'START_WORKOUT', templateId: action.templateId, now: startedAt }).active;
      if (!started) return state;
      const { gymId: _g, ...base } = started;
      const draft: Workout = { ...base, finishedAt: startedAt + Math.round(durationMin * 60_000), pastDraft: true };
      return { ...state, editing: draft };
    }
    case 'CANCEL_EDIT':
      return state.editing ? { ...state, editing: null } : state;
    case 'SET_EDIT_TIMING': {
      // Ny dato/starttid og varighed for kladden (#93). Pausetid nulstilles, så varigheden er præcis den indtastede.
      const draft = state.editing;
      if (!draft) return state;
      const { startedAt, durationMin, now } = action;
      if (workoutTimingError(draft.name || '-', startedAt, durationMin, now)) return state;
      const { pausedAt: _p, pausedMs: _m, ...rest } = draft;
      const finishedAt = startedAt + Math.round(durationMin * 60_000);
      return { ...state, editing: { ...rest, startedAt, finishedAt } };
    }
    case 'SAVE_EDIT': {
      const draft = state.editing;
      if (!draft) return state;
      const isNew = draft.pastDraft === true; // a past workout added afterwards (#637)
      if (!isNew && !state.history.some((w) => w.id === draft.id)) return { ...state, editing: null }; // slettet imens
      if (!draft.name.trim()) return state; // en træning skal have et navn (#93)
      const exercises = draft.exercises
        .map((e) => {
          const kind = exerciseKind(state, e.exerciseId);
          return { ...e, sets: e.sets.filter((s) => s.done || isSetFilled(s, kind)).map((s) => ({ ...s, done: true })) };
        })
        .filter((e) => e.sets.length > 0);
      if (!exercises.length && !draft.finishers?.length) return state; // en tom træning gemmes ikke – brug "Slet" i stedet
      const { pastDraft: _p, ...rest } = draft;
      const saved: Workout = { ...rest, name: draft.name.trim(), exercises: normalizeSupersets(exercises) };
      const history = (isNew ? [...state.history.filter((w) => w.id !== saved.id), saved] : state.history.map((w) => (w.id === saved.id ? saved : w))).sort(
        (a, b) => b.startedAt - a.startedAt,
      );
      return { ...state, history, editing: null };
    }
    case 'START_WORKOUT': {
      if (state.active) return state;
      const tpl = state.templates.find((t) => t.id === action.templateId);
      const active: Workout = {
        id: uid(),
        name: tpl?.name ?? defaultWorkoutName(action.now),
        startedAt: action.now,
        ...(tpl ? { templateId: tpl.id } : {}),
        exercises: tpl
          ? withFreshSupersetIds(tpl.exercises, (e) => ({ ...newWorkoutExercise(e.exerciseId, e.sets), ...repRangeOf(e), ...backOffFlagOf(e), ...variationOf(e), ...tempoOf(e), ...targetSecondsOf(e) }))
          : (action.exerciseIds ?? []).filter((id) => state.exercises.some((e) => e.id === id)).map((id) => newWorkoutExercise(id)),
      };
      return { ...state, active, rest: null, lastFinishedId: null };
    }
    case 'START_QUICK_WORKOUT': {
      if (state.active) return state;
      const plan = action.plan.filter((e) => state.exercises.some((x) => x.id === e.exerciseId));
      if (!plan.length) return state;
      const active: Workout = {
        id: uid(),
        name: action.name.trim() || defaultWorkoutName(action.now),
        startedAt: action.now,
        exercises: plan.map((e) => ({ ...newWorkoutExercise(e.exerciseId, e.sets), ...repRangeOf(e) })),
      };
      return { ...state, active, rest: null, lastFinishedId: null };
    }
    case 'SAVE_QUICK_TEMPLATE': {
      const plan = action.plan.filter((e) => state.exercises.some((x) => x.id === e.exerciseId));
      const name = action.name.trim();
      if (!plan.length || !name) return state;
      const tpl: Template = {
        id: uid(),
        name,
        exercises: plan.map((e) => ({ exerciseId: e.exerciseId, sets: Math.max(1, Math.round(e.sets)), ...repRangeOf(e) })),
      };
      return { ...state, templates: [...state.templates, tpl] };
    }
    case 'SET_STRENGTH_FORMULA': {
      const formula = isStrengthFormula(action.formula) ? action.formula : null;
      return formula === (state.strengthFormula ?? null) ? state : { ...state, strengthFormula: formula };
    }
    case 'SET_QUICK_PREFS': {
      const prefs = cleanQuickPrefs(action.prefs);
      const old = state.quickPrefs ?? null;
      if (prefs?.minutes === old?.minutes && prefs?.muscles.join() === old?.muscles.join()) return state;
      return { ...state, quickPrefs: prefs };
    }
    case 'RUN_START_ACTION': {
      const result = resolveStartAction(state, action.action);
      if (result?.kind !== 'start') return state; // intet, en kørende træning eller kropsvægt (åbnes i UI'et)
      return reducer(state, { type: 'START_WORKOUT', templateId: result.templateId, now: action.now });
    }
    case 'REPEAT_WORKOUT': {
      // Start en ny træning med samme øvelser, antal arbejdssæt og supersæt som en afsluttet træning (#149)
      if (state.active && !action.replace) return state;
      const src = state.history.find((h) => h.id === action.workoutId);
      if (!src) return state;
      const active: Workout = {
        id: uid(),
        name: src.name,
        startedAt: action.now,
        repeatOf: src.id,
        exercises: withFreshSupersetIds(src.exercises, (e) => ({
          ...newWorkoutExercise(e.exerciseId, e.sets.filter((x) => !x.warmup).length),
          ...repRangeOf(e),
          ...backOffFlagOf(e),
          ...variationOf(e),
          ...tempoOf(e), ...targetSecondsOf(e),
        })),
      };
      return { ...state, active, rest: null, lastFinishedId: null };
    }
    case 'CANCEL_WORKOUT':
      return { ...state, active: null, rest: null, interval: null };
    case 'CLOSE_SUMMARY':
      return state.lastFinishedId ? { ...state, lastFinishedId: null } : state;
    case 'FINISH_WORKOUT': {
      if (!state.active) return state;
      // "Afslut kl. 18:42" (#526): gem med en tidligere sluttid – aldrig før start eller efter nu
      const end =
        typeof action.endAt === 'number' && Number.isFinite(action.endAt)
          ? Math.min(action.now, Math.max(state.active.startedAt, action.endAt))
          : action.now;
      // En kørende finisher gemmes med (#331), hvis mindst én runde er lavet
      const running = state.interval ? finisherFromRun(state.interval, end) : null;
      const { keptGoingAt: _k, ...activeRest } = state.active;
      const active = running ? withFinisher(activeRest, running) : activeRest;
      const finishers = active.finishers ?? [];
      // Kørende stopure stoppes, så tiden kommer med
      // "Venter"-mærket (#629) hører kun til den aktive træning og gemmes ikke i Historik
      const exercises = active.exercises
        .map(({ parked: _p, ...e }) => ({ ...e, sets: e.sets.map((s) => stopTimer(s, end)) }))
        .map((e) => {
          const kind = exerciseKind(state, e.exerciseId);
          return {
            ...e,
            sets: e.sets
              .filter((s) => s.done || (action.includeUnchecked && isSetFilled(s, kind)))
              .map((s) => ({ ...s, done: true })),
          };
        })
        .filter((e) => e.sets.length > 0);
      if (!exercises.length && !finishers.length) return { ...state, active: null, rest: null, interval: null, lastFinishedId: null };
      // Hvis en øvelse i et supersæt ikke blev lavet, kan supersættet være opløst
      const paused = endPause(active, Math.max(end, active.pausedAt ?? 0));
      const done: Workout = {
        ...paused,
        // Pausetid efter sluttiden tæller ikke med
        ...(paused.pausedMs !== undefined ? { pausedMs: Math.min(paused.pausedMs, end - active.startedAt) } : {}),
        exercises: normalizeSupersets(exercises),
        finishedAt: end,
        // Planlagte sæt (#575) tælles, før uafkrydsede sæt droppes
        plannedSets: workoutProgress(active).total,
      };
      // Udfordringer, som træningen bragte i mål (#540)
      return markChallengesCompleted(
        {
          ...state,
          active: null,
          rest: null,
          interval: null,
          history: [done, ...state.history],
          lastFinishedId: done.id,
          goals: markGoalsReached(state.goals ?? [], done),
        },
        end,
      );
    }
    case 'START_CHALLENGE': {
      const preset = action.presetId ? CHALLENGE_PRESETS.find((p) => p.id === action.presetId) : undefined;
      const input = preset ?? action.challenge;
      const c = input ? newChallenge(input, action.now) : null;
      if (!c) return state;
      return { ...state, challenges: [...(state.challenges ?? []), c] };
    }
    case 'ADD_INJURY':
      // Skånetilstand (#812)
      return addInjury(state, action.injury, action.now, action.id);
    case 'END_INJURY':
      return endInjury(state, action.id, action.now);
    case 'DELETE_INJURY':
      return deleteInjury(state, action.id);
    case 'SKIP_INJURED_EXERCISE':
      // "Spring over" på en skånet øvelse (#814): kun i denne træning, skabelonen røres ikke
      return mapActive(state, (w) => skipInjuredExercise(w, action.weId));
    case 'CANCEL_CHALLENGE': {
      const list = state.challenges ?? [];
      const c = list.find((x) => x.id === action.id);
      if (!c || c.cancelledAt || c.completedAt) return state;
      return { ...state, challenges: list.map((x) => (x === c ? { ...x, cancelledAt: action.now } : x)) };
    }
    case 'KEEP_WORKOUT_GOING':
      return mapActive(state, (w) => keepWorkoutGoing(w, action.now));
    case 'FIX_WORKOUT_END': {
      const w = state.history.find((x) => x.id === action.workoutId);
      const fixed = w ? fixWorkoutEnd(w, action.now) : w;
      if (!w || fixed === w) return state;
      return { ...state, history: state.history.map((x) => (x === w ? fixed! : x)) };
    }
    case 'PAUSE_WORKOUT':
      return mapActive(state, (w) => (w.pausedAt ? w : { ...w, pausedAt: action.now }));
    case 'RESUME_WORKOUT':
      return mapActive(state, (w) => endPause(w, action.now));
    case 'RENAME_WORKOUT':
      return mapActive(state, (w) => ({ ...w, name: action.name }));
    case 'SET_EXERCISE_NOTE':
      return mapActive(state, (w) => mapExercise(w, action.weId, (e) => withNote(e, action.note)));
    case 'SET_EXERCISE_VARIATION':
      return mapActive(state, (w) => mapExercise(w, action.weId, (e) => withVariation(e, action.variation)));
    case 'SET_EXERCISE_TEMPO':
      return mapActive(state, (w) => mapExercise(w, action.weId, (e) => withTempo(e, action.tempo)));
    case 'FILL_TEMPO_REPS': {
      if (!(action.reps > 0)) return state;
      const we = state.active?.exercises.find((e) => e.id === action.weId);
      const setId = we && tempoFillSetId(we.sets);
      if (!setId) return state;
      return reducer(state, { type: 'UPDATE_SET', weId: action.weId, setId, patch: { reps: String(Math.floor(action.reps)) } });
    }
    case 'SET_WORKOUT_NOTE':
      return mapActive(state, (w) => withNote(w, action.note));
    case 'SET_WORKOUT_FEELING': {
      const fn = (w: Workout) => withFeeling(w, action.feeling, action.energy);
      if (!action.workoutId || action.workoutId === state.active?.id) return mapActive(state, fn);
      const target = state.history.find((w) => w.id === action.workoutId);
      if (!target) return state;
      const next = fn(target);
      return next === target ? state : { ...state, history: state.history.map((w) => (w === target ? next : w)) };
    }
    case 'SET_DELOAD':
      return mapActive(state, (w) => {
        if (!!w.deload === action.on) return w;
        if (action.on) return { ...w, deload: true };
        const { deload: _d, ...rest } = w;
        return rest;
      });
    case 'ADD_EXERCISES':
      return mapActive(state, (w) => ({
        ...w,
        exercises: [...w.exercises, ...action.exerciseIds.map((id) => newWorkoutExercise(id))],
      }));
    case 'REMOVE_EXERCISE':
      return mapActive(state, (w) => ({
        ...w,
        exercises: normalizeSupersets(w.exercises.filter((e) => e.id !== action.weId)),
      }));
    case 'SWAP_EXERCISE': {
      // Sæt, supersæt og note bliver; "forrige", forslag og rekorder følger den nye øvelse via exerciseId
      if (!state.exercises.some((e) => e.id === action.exerciseId)) return state;
      return mapActive(state, (w) => {
        const cur = w.exercises.find((e) => e.id === action.weId);
        if (!cur || cur.exerciseId === action.exerciseId) return w;
        return mapExercise(w, action.weId, (e) => ({ ...e, exerciseId: action.exerciseId }));
      });
    }
    case 'LINK_SUPERSET':
      return mapActive(state, (w) => {
        const i = w.exercises.findIndex((e) => e.id === action.weId);
        const cur = w.exercises[i];
        const next = w.exercises[i + 1];
        if (!cur || !next) return w;
        if (cur.supersetId && cur.supersetId === next.supersetId) return w;
        const id = cur.supersetId ?? next.supersetId ?? uid();
        const oldNext = next.supersetId;
        const exercises = w.exercises.map((e, k) =>
          k === i || k === i + 1 || (oldNext && e.supersetId === oldNext) ? { ...e, supersetId: id } : e,
        );
        return { ...w, exercises: normalizeSupersets(exercises) };
      });
    case 'UNLINK_SUPERSET':
      return mapActive(state, (w) => ({
        ...w,
        exercises: normalizeSupersets(
          w.exercises.map((e) => (e.id === action.weId ? { ...e, supersetId: undefined } : e)),
        ),
      }));
    case 'PARK_EXERCISE':
      return mapActive(state, (w) => {
        const exercises = parkExercise(w.exercises, action.weId);
        return exercises === w.exercises ? w : { ...w, exercises };
      });
    case 'UNPARK_EXERCISE':
      return mapActive(state, (w) => {
        const exercises = unparkExercise(w.exercises, action.weId);
        return exercises === w.exercises ? w : { ...w, exercises };
      });
    case 'MOVE_EXERCISE':
      return mapActive(state, (w) => {
        const exercises = moveExerciseBlock(w.exercises, action.weId, action.direction);
        return exercises === w.exercises ? w : { ...w, exercises };
      });
    case 'ADD_SET':
      return mapActive(state, (w) =>
        mapExercise(w, action.weId, (e) => {
          const last = e.sets[e.sets.length - 1];
          const next = emptySet();
          if (last) {
            next.weight = last.weight;
            next.reps = last.reps;
            if (last.seconds !== undefined) next.seconds = last.seconds;
            if (last.meters !== undefined) next.meters = last.meters;
            // V/H-reps (#396) følger med til det nye sæt
            if (last.repsLeft !== undefined) next.repsLeft = last.repsLeft;
            if (last.repsRight !== undefined) next.repsRight = last.repsRight;
          }
          return { ...e, sets: [...e.sets, next] };
        }),
      );
    case 'APPLY_HINT':
      // Fyld forslaget i de tomme felter på arbejdssæt, der ikke er udført endnu
      return mapActive(state, (w) =>
        mapExercise(w, action.weId, (e) => ({
          ...e,
          sets: e.sets.map((s) =>
            s.warmup || s.done
              ? s
              : {
                  ...s,
                  weight: s.weight || (action.weight !== 0 ? String(action.weight).replace('.', ',') : ''),
                  reps: s.reps || (action.reps > 0 ? String(action.reps) : ''),
                  ...(action.seconds ? { seconds: s.seconds || String(action.seconds) } : {}),
                  ...(action.meters ? { meters: s.meters || String(action.meters).replace('.', ',') } : {}),
                },
          ),
        })),
      );
    case 'APPLY_DELOAD':
      return mapActive(state, (w) => ({
        ...mapExercise(w, action.weId, (e) => ({
          ...e,
          sets: e.sets.map((s) =>
            s.warmup || s.done || isDropSet(s) || s.weight.trim()
              ? s
              : { ...s, weight: action.weight, reps: s.reps || (action.reps > 0 ? String(action.reps) : '') },
          ),
        })),
        deload: true,
      }));
    case 'ADD_WARMUP_SETS':
      return mapActive(state, (w) =>
        mapExercise(w, action.weId, (e) => {
          const work = e.sets.filter((x) => !x.warmup);
          const base = warmupBaseWeight(state.history, e);
          if (!base) return e;
          const sets =
            action.barWeight !== undefined ? warmupSets(base, action.barWeight) : warmupSetsFor(base, state, state.unit ?? 'kg', e.exerciseId);
          const warm = sets.map(
            (ws): SetEntry => ({ ...emptySet(), weight: String(ws.weight).replace('.', ','), reps: String(ws.reps), warmup: true }),
          );
          return { ...e, sets: [...warm, ...work] };
        }),
      );
    case 'REMOVE_SET':
      return mapActive(state, (w) =>
        mapExercise(w, action.weId, (e) => ({ ...e, sets: e.sets.filter((s) => s.id !== action.setId) })),
      );
    case 'START_SET_TIMER':
      // Kun ét stopur ad gangen: et andet kørende stopur i træningen stoppes først
      return mapActive(state, (w) => ({
        ...w,
        exercises: w.exercises.map((e) => ({
          ...e,
          sets: e.sets.map((s) =>
            e.id === action.weId && s.id === action.setId
              ? { ...s, timerStartedAt: action.now }
              : stopTimer(s, action.now),
          ),
        })),
      }));
    case 'STOP_SET_TIMER': {
      // Nedtælling (#553): stop gemmer hele den holdte tid (også ud over målet), krydser sættet af og starter pausen
      const running = state.active?.exercises.find((e) => e.id === action.weId)?.sets.find((s) => s.id === action.setId);
      const stopped = mapActive(state, (w) =>
        mapExercise(w, action.weId, (e) => ({
          ...e,
          sets: e.sets.map((s) => (s.id === action.setId ? stopTimer(s, action.now) : s)),
        })),
      );
      if (!running?.timerStartedAt || running.done) return stopped;
      return reducer(stopped, { type: 'TOGGLE_SET', weId: action.weId, setId: action.setId, now: action.now });
    }
    case 'SET_SET_NOTE':
      // Set note (#644): only the one set changes; the same reducer handles the editor draft via `edit`
      return mapActive(state, (w) => {
        let changed = false;
        const next = mapExercise(w, action.weId, (e) => {
          const sets = e.sets.map((s) => {
            if (s.id !== action.setId) return s;
            const n = withSetNote(s, action.note);
            if (n !== s) changed = true;
            return n;
          });
          return { ...e, sets };
        });
        return changed ? next : w;
      });
    case 'SET_SET_TAG':
      return mapActive(state, (w) =>
        mapExercise(w, action.weId, (e) => ({
          ...e,
          sets: e.sets.map((s) => {
            if (s.id !== action.setId || (s.tag ?? null) === action.tag) return s;
            const { tag: _old, ...rest } = s;
            // Et mærket sæt er et arbejdssæt – opvarmning og mærke udelukker hinanden
            if (!action.tag) return rest;
            const { warmup: _w, ...work } = rest;
            return { ...work, tag: action.tag };
          }),
        })),
      );
    case 'SET_SET_WARMUP':
      return mapActive(state, (w) =>
        mapExercise(w, action.weId, (e) => ({
          ...e,
          sets: e.sets.map((s) => {
            if (s.id !== action.setId || !!s.warmup === action.warmup) return s;
            const { warmup: _w, tag: _t, ...rest } = s;
            return action.warmup ? { ...rest, warmup: true } : s.tag ? { ...rest, tag: s.tag } : rest;
          }),
        })),
      );
    case 'ADD_DROP_SET':
      return mapActive(state, (w) =>
        mapExercise(w, action.weId, (e) => {
          const idx = e.sets.findIndex((s) => s.id === action.setId);
          if (idx < 0) return e;
          const from = e.sets[idx];
          const drop: SetEntry = { ...emptySet(), weight: dropSetWeight(from.weight), reps: '', tag: 'drop' };
          return { ...e, sets: [...e.sets.slice(0, idx + 1), drop, ...e.sets.slice(idx + 1)] };
        }),
      );
    case 'UPDATE_SET':
      return mapActive(state, (w) =>
        mapExercise(w, action.weId, (e) => ({
          ...e,
          // V/H-reps (#395) holder `reps` i takt med den svageste side
          sets: e.sets.map((s) => (s.id === action.setId ? withSideReps(unconfirmIfChanged(s, { ...s, ...action.patch })) : s)),
        })),
      );
    case 'CONFIRM_SET': {
      // "Det er rigtigt" (#443): på den aktive træning (eller kladden) eller på en færdig træning i Historik
      const confirm = (w: Workout) =>
        mapExercise(w, action.weId, (e) => ({
          ...e,
          sets: e.sets.map((s) => (s.id === action.setId && !s.confirmed ? { ...s, confirmed: true as const } : s)),
        }));
      if (action.workoutId && state.history.some((w) => w.id === action.workoutId)) {
        let changed = false;
        const history = state.history.map((w) => {
          if (w.id !== action.workoutId) return w;
          const next = confirm(w);
          changed = next.exercises.some((e, i) => e.sets.some((s, j) => s !== w.exercises[i].sets[j]));
          return changed ? next : w;
        });
        return changed ? { ...state, history } : state;
      }
      if (!state.active?.exercises.some((e) => e.id === action.weId && e.sets.some((s) => s.id === action.setId && !s.confirmed))) return state;
      return mapActive(state, confirm);
    }
    case 'FIX_SUSPECT_SET': {
      const w = state.history.find((x) => x.id === action.workoutId);
      const we = w?.exercises.find((e) => e.id === action.weId);
      const set = we?.sets.find((s) => s.id === action.setId);
      if (!w || !we || !set) return state;
      const flag = suspectSet(state, we.exerciseId, set, w.startedAt);
      if (!flag) return state;
      const fixed = mapExercise(w, we.id, (e) => ({
        ...e,
        sets: e.sets.map((s) => (s.id === set.id ? { ...s, ...suspectFixPatch(flag) } : s)),
      }));
      return { ...state, history: state.history.map((x) => (x.id === w.id ? fixed : x)) };
    }
    case 'TOGGLE_SET': {
      if (!state.active) return state;
      const we = state.active.exercises.find((e) => e.id === action.weId);
      const idx = we?.sets.findIndex((s) => s.id === action.setId) ?? -1;
      if (!we || idx < 0) return state;
      const set = we.sets[idx];
      const nowDone = !set.done;
      let patch: Partial<SetEntry> = { done: nowDone };
      if (nowDone) {
        // Udfyld tomme felter med sidste gangs tal, ligesom placeholderen viser
        const workIdx = workIdxOf(we, idx);
        const prev = set.warmup || isDropSet(set) ? undefined : previousSetsFor(state.history, state.active, we.exerciseId, we.variation)[workIdx];
        const kind = exerciseKind(state, we.exerciseId);
        if (kind === 'reps') {
          const weight = set.weight || prev?.weight || '';
          const reps = set.reps || prev?.reps || '';
          if (!reps) return state; // kan ikke markere et sæt uden reps
          patch = { ...patch, weight, reps };
        } else {
          // Tid/distance (#133): brug sidste gangs sekunder/meter, hvis feltet er tomt
          const seconds = set.seconds || prev?.seconds || '';
          const meters = set.meters || prev?.meters || '';
          if (kind === 'time' ? !seconds : !meters) return state;
          patch = { ...patch, seconds, ...(kind === 'distance' ? { meters } : {}) };
        }
      }
      let next = reducer(state, { type: 'UPDATE_SET', weId: action.weId, setId: action.setId, patch });
      // Reelle pauser (#315): husk hvornår sættet blev krydset af, og hvor meget træningen da havde været sat på pause
      next = mapActive(next, (w) =>
        mapExercise(w, action.weId, (e) => ({
          ...e,
          sets: e.sets.map((s) => {
            if (s.id !== action.setId) return s;
            const { doneAt: _d, donePausedMs: _p, ...rest } = s;
            return nowDone ? { ...rest, doneAt: action.now, donePausedMs: pausedMsAt(w, action.now) } : rest;
          }),
        })),
      );
      // "1 topsæt + back-off" fra skabelonen (#467): når topsættet krydses af, udfyldes resten automatisk
      if (nowDone && we.backOff && !set.warmup && backOffFill(next, we.id)?.topIdx === idx) {
        next = reducer(next, { type: 'FILL_BACK_OFF', weId: we.id });
      }
      const seconds = nowDone ? restAfterSet(state, next.active!, we, !!set.warmup) : 0;
      const startRest = seconds > 0 && (set.warmup || roundComplete(next.active!, we, workIdxOf(we, idx)));
      return {
        ...next,
        rest: startRest ? { endsAt: action.now + seconds * 1000, total: seconds } : next.rest,
      };
    }
    case 'ADJUST_REST': {
      if (!state.rest) return state;
      const endsAt = state.rest.endsAt + action.delta * 1000;
      return { ...state, rest: { endsAt, total: Math.max(1, state.rest.total + action.delta) } };
    }
    case 'SET_INTERVAL_CONFIG':
      return { ...state, intervalConfig: cleanIntervalConfig(action.config) };
    case 'START_INTERVAL': {
      // I træningen eller fra startskærmen (#332); indstillingerne huskes til næste gang (#330)
      const config = cleanIntervalConfig(action.config);
      return { ...state, intervalConfig: config, interval: { config, startedAt: action.now } };
    }
    case 'STOP_INTERVAL':
      return state.interval ? { ...state, interval: null } : state;
    case 'SAVE_FINISHER': {
      // Gem den kørende finisher på træningen (#331). For kort (ingen hel runde) → intet gemmes.
      if (!state.interval) return state;
      const f = finisherFromRun(state.interval, action.now, action.rounds);
      const cleared = { ...state, interval: null };
      return f && state.active ? mapActive(cleared, (w) => withFinisher(w, f)) : cleared;
    }
    case 'SAVE_FINISHER_AS_WORKOUT': {
      // En finisher uden træning (#332) gemmes som en kort træning med navnet på typen
      if (!state.interval) return state;
      const workout = finisherWorkout(state.interval, action.now, action.rounds);
      const cleared = { ...state, interval: null };
      if (!workout) return cleared;
      return { ...cleared, history: [workout, ...state.history].sort((a, b) => b.startedAt - a.startedAt) };
    }
    case 'REMOVE_FINISHER': {
      const drop = (w: Workout): Workout =>
        w.finishers?.some((f) => f.id === action.finisherId) ? { ...w, finishers: w.finishers.filter((f) => f.id !== action.finisherId) } : w;
      if (!action.workoutId) return mapActive(state, drop);
      const target = state.history.find((w) => w.id === action.workoutId);
      if (!target) return state;
      const next = drop(target);
      return next === target ? state : { ...state, history: state.history.map((w) => (w === target ? next : w)) };
    }
    case 'SKIP_REST':
      return { ...state, rest: null };
    case 'SET_REST_SECONDS':
      return { ...state, restSeconds: Math.max(0, Math.min(MAX_REST, Math.round(action.seconds))) };
    case 'SET_EXERCISE_REST': {
      const ex = state.exercises.find((e) => e.id === action.exerciseId);
      if (!ex) return state;
      const seconds =
        action.seconds === undefined || !Number.isFinite(action.seconds)
          ? undefined
          : Math.max(0, Math.min(MAX_REST, Math.round(action.seconds)));
      if (seconds === ex.restSeconds) return state;
      const { restSeconds: _old, ...base } = ex;
      const updated: Exercise = seconds === undefined ? base : { ...base, restSeconds: seconds };
      return { ...state, exercises: state.exercises.map((e) => (e.id === ex.id ? updated : e)) };
    }
    case 'SET_WEIGHT_STEP': {
      const ex = state.exercises.find((e) => e.id === action.exerciseId);
      if (!ex) return state;
      let step: number | undefined;
      if (action.step !== undefined) {
        const valid = validWeightStep(action.step);
        if (valid === null) return state;
        step = valid;
      }
      if (step === ex.weightStep) return state;
      const { weightStep: _old, ...base } = ex;
      const updated: Exercise = step === undefined ? base : { ...base, weightStep: step };
      return { ...state, exercises: state.exercises.map((e) => (e.id === ex.id ? updated : e)) };
    }
    case 'SET_EXERCISE_HIDDEN': {
      const ex = state.exercises.find((e) => e.id === action.exerciseId);
      if (!ex) return state;
      const updated = withHidden(ex, action.hidden);
      if (updated === ex) return state;
      return { ...state, exercises: state.exercises.map((e) => (e.id === ex.id ? updated : e)) };
    }
    case 'SET_BACK_OFF_PCT': {
      const ex = state.exercises.find((e) => e.id === action.exerciseId);
      if (!ex) return state;
      let pct: number | undefined;
      if (action.pct !== undefined) {
        const valid = validBackOffPct(action.pct);
        if (valid === null) return state;
        pct = valid;
      }
      if (pct === ex.backOffPct) return state;
      const { backOffPct: _old, ...base } = ex;
      const updated: Exercise = pct === undefined ? base : { ...base, backOffPct: pct };
      return { ...state, exercises: state.exercises.map((e) => (e.id === ex.id ? updated : e)) };
    }
    case 'FILL_BACK_OFF': {
      const fill = backOffFill(state, action.weId);
      if (!fill) return state;
      const weight = backOffWeightText(fill.weight, state.unit);
      const ids = new Set(fill.setIds);
      return mapActive(state, (w) =>
        mapExercise(w, action.weId, (e) => ({
          ...e,
          sets: e.sets.map((s) => (ids.has(s.id) ? { ...s, weight, reps: fill.reps } : s)),
        })),
      );
    }
    case 'SET_TESTED_1RM': {
      const ex = state.exercises.find((e) => e.id === action.exerciseId);
      if (!ex) return state;
      const w = action.weight;
      const weight = w !== undefined && Number.isFinite(w) && w > 0 ? Math.min(1000, Math.round(w * 100) / 100) : undefined;
      if (weight === ex.testedOneRM) return state;
      const { testedOneRM: _old, ...base } = ex;
      const updated: Exercise = weight === undefined ? base : { ...base, testedOneRM: weight };
      return { ...state, exercises: state.exercises.map((e) => (e.id === ex.id ? updated : e)) };
    }
    case 'SET_EXERCISE_PATTERN': {
      const ex = state.exercises.find((e) => e.id === action.exerciseId);
      if (!ex || !ex.custom || !isPattern(action.pattern) || ex.pattern === action.pattern) return state;
      return { ...state, exercises: state.exercises.map((e) => (e.id === ex.id ? { ...e, pattern: action.pattern } : e)) };
    }
    case 'SET_SECONDARY_MUSCLES': {
      const ex = state.exercises.find((e) => e.id === action.exerciseId);
      if (!ex || !ex.custom) return state;
      const muscles = cleanSecondaryMuscles(action.muscles, ex.muscle);
      if (muscles.join() === (ex.secondaryMuscles ?? []).join()) return state;
      const { secondaryMuscles: _old, ...base } = ex;
      const updated: Exercise = { ...base, ...(muscles.length ? { secondaryMuscles: muscles } : {}), updatedAt: action.now };
      return { ...state, exercises: state.exercises.map((e) => (e.id === ex.id ? updated : e)) };
    }
    case 'SET_EXERCISE_UNILATERAL': {
      const ex = state.exercises.find((e) => e.id === action.exerciseId);
      if (!ex || (ex.unilateral === true) === !!action.on) return state;
      // Gemmes altid som true/false, så et fravalg af en indbygget ensidet øvelse huskes
      return { ...state, exercises: state.exercises.map((e) => (e.id === ex.id ? { ...e, unilateral: !!action.on } : e)) };
    }
    case 'SET_EXERCISE_CUES': {
      const ex = state.exercises.find((e) => e.id === action.exerciseId);
      if (!ex || !ex.custom) return state;
      const text = cleanCues(action.cues);
      const cues = text || undefined;
      if (cues === ex.cues) return state;
      const { cues: _old, ...base } = ex;
      const updated: Exercise = cues === undefined ? base : { ...base, cues };
      return { ...state, exercises: state.exercises.map((e) => (e.id === ex.id ? updated : e)) };
    }
    case 'ADD_MEASUREMENT': {
      const pos = (n?: number) => (n !== undefined && Number.isFinite(n) && n > 0 ? n : undefined);
      const m = { id: action.id, date: action.date, weight: pos(action.weight), bodyFat: pos(action.bodyFat), waist: pos(action.waist) };
      if (m.weight === undefined && m.bodyFat === undefined && m.waist === undefined) return state;
      if (m.bodyFat !== undefined && m.bodyFat >= 100) return state;
      const clean = Object.fromEntries(Object.entries(m).filter(([, v]) => v !== undefined)) as typeof m;
      return { ...state, bodyLog: [clean, ...state.bodyLog].sort((a, b) => b.date - a.date) };
    }
    case 'DELETE_MEASUREMENT':
      return { ...state, bodyLog: state.bodyLog.filter((m) => m.id !== action.id) };
    case 'SET_SHOW_HINTS':
      return { ...state, showHints: action.on };
    case 'SET_REST_SOUND':
      return { ...state, restSound: action.on };
    case 'SET_REST_VIBRATE':
      return { ...state, restVibrate: action.on };
    case 'SET_REST_NOTIFY':
      return { ...state, restNotify: action.on };
    case 'SET_KEEP_AWAKE':
      return { ...state, keepAwake: action.on };
    case 'SET_SHOW_RPE':
      return { ...state, showRpe: action.on };
    case 'PIN_KEY_LIFT':
      return pinKeyLift(state, action.exerciseId);
    case 'UNPIN_KEY_LIFT':
      return unpinKeyLift(state, action.exerciseId);
    case 'SET_EFFORT_SCALE':
      return isEffortScale(action.scale) ? { ...state, effortScale: action.scale } : state;
    case 'SET_UNIT':
      return isWeightUnit(action.unit) && action.unit !== state.unit ? { ...state, unit: action.unit } : state;
    case 'SET_SHOW_TIME_LEFT':
      return { ...state, showTimeLeft: action.on };
    case 'SET_THEME':
      return isTheme(action.theme) && action.theme !== state.theme ? { ...state, theme: action.theme } : state;
    case 'SET_LARGE_TEXT':
      return !!action.on === state.largeText ? state : { ...state, largeText: !!action.on };
    case 'BACKUP_TAKEN':
      return { ...state, lastBackupAt: action.now, backupSnoozeUntil: null };
    case 'DISMISS_STARTER_CARD':
      return state.starterCardDismissed ? state : { ...state, starterCardDismissed: true };
    case 'SNOOZE_BACKUP':
      return { ...state, backupSnoozeUntil: action.now + BACKUP_SNOOZE_DAYS * DAY_MS };
    case 'DISMISS_INSTALL':
      return { ...state, installPrompt: dismissInstall(state.installPrompt, action.now) };
    case 'APP_OPENED': {
      const installPrompt = noteAppOpened(state.installPrompt, action.now);
      return installPrompt === state.installPrompt ? state : { ...state, installPrompt };
    }
    case 'SET_WEIGHT_BUTTONS':
      return !!action.on === (state.weightButtons !== false) ? state : { ...state, weightButtons: !!action.on };
    case 'BUMP_WEIGHT': {
      // "−"/"+" ved vægtfeltet (#439): ét vægtspring op/ned, afrundet til springet
      const we = state.active?.exercises.find((e) => e.id === action.weId);
      const idx = we?.sets.findIndex((s) => s.id === action.setId) ?? -1;
      if (!state.active || !we || idx < 0) return state;
      const set = we.sets[idx];
      const lb = state.unit === 'lb';
      const stepKg = weightStep(state, we.exerciseId);
      const step = lb ? weightStepLb(stepKg) : stepKg;
      const bw = isBodyweight(state, we.exerciseId);
      const shown = (kg: string) => (kg.trim() ? (lb ? toDisplay(num(kg), 'lb') : num(kg)) : null);
      let value: number;
      const own = shown(set.weight);
      if (own !== null) value = bumpWeightValue(own, action.dir, step, bw);
      else {
        // Tomt felt: start fra forrige sæt i øvelsen (eller sidste gangs sæt), ellers fra ét spring
        const earlier = [...we.sets.slice(0, idx)].reverse().find((s) => s.weight.trim());
        const prev = set.warmup || isDropSet(set) ? undefined : previousSetsFor(state.history, state.active, we.exerciseId, we.variation)[workIdxOf(we, idx)];
        const base = shown(earlier?.weight ?? prev?.weight ?? '');
        if (base === null) {
          if (action.dir < 0 && !bw) return state;
          value = bumpWeightValue(null, action.dir, step, bw);
        } else value = action.dir > 0 ? base : bumpWeightValue(base, -1, step, bw);
      }
      const weight = lb ? String(fromDisplay(value, 'lb')) : String(value).replace('.', ',');
      return weight === set.weight ? state : reducer(state, { type: 'UPDATE_SET', weId: we.id, setId: set.id, patch: { weight } });
    }
    case 'SET_AUTO_JUMP':
      return !!action.on === state.autoJump ? state : { ...state, autoJump: !!action.on };
    case 'SET_SET_TARGET': {
      if (!MUSCLES.includes(action.muscle)) return state;
      const value = clampSetTarget(action.value);
      const cur = setTargetsOf(state);
      return cur[action.muscle] === value ? state : { ...state, setTargets: { ...cur, [action.muscle]: value } };
    }
    case 'SET_TRAINING_DAYS': {
      const days = cleanTrainingDays(action.days);
      const cur = state.trainingDays ?? [];
      return days.length === cur.length && days.every((d, i) => d === cur[i]) ? state : { ...state, trainingDays: days };
    }
    case 'SET_BODY_WEIGHT': {
      const kg = Number.isFinite(action.kg) && action.kg > 0 && action.kg <= 400 ? Math.round(action.kg * 10000) / 10000 : null;
      return kg === (state.bodyWeight ?? null) ? state : { ...state, bodyWeight: kg };
    }
    case 'SET_CALC_INPUT': {
      const input = cleanCalcInput(action.input);
      const old = state.calcInput ?? null;
      if (input?.weight === old?.weight && input?.reps === old?.reps) return state;
      return { ...state, calcInput: input };
    }
    case 'SET_TARGET_WEIGHT': {
      const kg = cleanTargetWeight(action.kg);
      return kg === (state.targetWeight ?? null) ? state : { ...state, targetWeight: kg };
    }
    case 'TOGGLE_FAVORITE': {
      const favs = state.favorites ?? [];
      if (favs.includes(action.exerciseId)) return { ...state, favorites: favs.filter((id) => id !== action.exerciseId) };
      if (!state.exercises.some((e) => e.id === action.exerciseId)) return state;
      return { ...state, favorites: [...favs, action.exerciseId] };
    }
    case 'IMPORT_WORKOUTS':
      return importWorkouts(state, action.workouts, action.choices);
    case 'DROP_EXERCISE': {
      const dropped = state.droppedExercises ?? [];
      if (dropped.includes(action.exerciseId) || !state.exercises.some((e) => e.id === action.exerciseId)) return state;
      return { ...state, droppedExercises: [...dropped, action.exerciseId] };
    }
    case 'UNDROP_EXERCISE': {
      const dropped = state.droppedExercises ?? [];
      return dropped.includes(action.exerciseId)
        ? { ...state, droppedExercises: dropped.filter((id) => id !== action.exerciseId) }
        : state;
    }
    case 'HIDE_ON_THIS_DAY':
      return state.onThisDayHidden === action.workoutId ? state : { ...state, onThisDayHidden: action.workoutId };
    case 'SNOOZE_FORGOTTEN':
      return { ...state, forgottenSnoozed: { ...(state.forgottenSnoozed ?? {}), [action.exerciseId]: action.now + FORGOTTEN_SNOOZE_DAYS * DAY_MS } };
    case 'DISMISS_RECAP':
      return { ...state, recapDismissed: action.key };
    case 'HIDE_YEAR_REVIEW': {
      const hidden = state.yearReviewHidden ?? [];
      return hidden.includes(action.year) ? state : { ...state, yearReviewHidden: [...hidden, action.year] };
    }
    case 'DISMISS_STALL': {
      const sessions = stallSessions(state, action.exerciseId);
      if (!sessions.length) return state;
      const best = Math.max(...sessions.map((x) => x.e1rm));
      return { ...state, stallDismissed: { ...(state.stallDismissed ?? {}), [action.exerciseId]: { best, sessions: sessions.length } } };
    }
    case 'ADD_GOAL': {
      const weight = Math.round(action.weight * 100) / 100;
      const reps = Math.round(action.reps);
      if (!(weight > 0) || !(reps >= 1) || !state.exercises.some((e) => e.id === action.exerciseId)) return state;
      const goal: LiftGoal = { id: action.id, exerciseId: action.exerciseId, weight, reps, createdAt: action.now };
      if (action.targetDate && action.targetDate > 0) goal.targetDate = action.targetDate;
      return { ...state, goals: [...(state.goals ?? []), goal] };
    }
    case 'ADD_BREAK': {
      const b = cleanBreak({ id: action.id, from: action.from, to: action.to, kind: action.kind });
      if (!b || (state.breaks ?? []).some((x) => x.id === b.id)) return state;
      return { ...state, breaks: [...(state.breaks ?? []), b].sort((x, y) => x.from - y.from) };
    }
    case 'DELETE_BREAK': {
      const breaks = state.breaks ?? [];
      return breaks.some((b) => b.id === action.breakId) ? { ...state, breaks: breaks.filter((b) => b.id !== action.breakId) } : state;
    }
    case 'ADD_ACTIVITY': {
      const list = state.activities ?? [];
      const a = cleanActivity({ id: action.id, kind: action.kind, startedAt: action.startedAt, minutes: action.minutes, note: action.note });
      if (!a || list.some((x) => x.id === a.id)) return state;
      return { ...state, activities: sortActivities([...list, a]) };
    }
    case 'EDIT_ACTIVITY': {
      const list = state.activities ?? [];
      const old = list.find((x) => x.id === action.activityId);
      if (!old) return state;
      const a = cleanActivity({ ...old, kind: action.kind, startedAt: action.startedAt, minutes: action.minutes, note: action.note });
      if (!a) return state;
      return { ...state, activities: sortActivities(list.map((x) => (x.id === a.id ? a : x))) };
    }
    case 'DELETE_ACTIVITY': {
      const list = state.activities ?? [];
      return list.some((a) => a.id === action.activityId) ? { ...state, activities: list.filter((a) => a.id !== action.activityId) } : state;
    }
    case 'SET_ACTIVITIES_COUNT':
      return (state.activitiesCount ?? false) === action.on ? state : { ...state, activitiesCount: action.on };
    case 'DELETE_GOAL':
      return { ...state, goals: (state.goals ?? []).filter((g) => g.id !== action.goalId) };
    case 'SET_PROGRAM': {
      const known = new Set(state.templates.map((t) => t.id));
      const program = [...new Set(action.templateIds)].filter((id) => known.has(id));
      if (program.length === state.program.length && program.every((id, i) => id === state.program[i])) return state;
      return { ...state, program, programSkip: { after: null, n: 0 } };
    }
    case 'USE_STARTER_PROGRAM': {
      // Færdigt program (#423): nye skabeloner med programmets navn foran – eksisterende skabeloner røres ikke
      const p = STARTER_PROGRAMS.find((x) => x.id === action.programId);
      if (!p) return state;
      const prefix = starterPrefix(state, p);
      const templates: Template[] = p.workouts.map((w) => ({
        id: uid(),
        name: `${prefix} · ${w.name}`,
        exercises: w.exercises.map((e) => ({ ...e })),
        updatedAt: action.now,
      }));
      return {
        ...state,
        templates: [...state.templates, ...templates],
        program: templates.map((t) => t.id),
        programSkip: { after: null, n: 0 },
      };
    }
    case 'SKIP_PROGRAM': {
      const { lastWorkoutId, skips } = programPosition(state);
      if (!programTemplates(state).length) return state;
      return { ...state, programSkip: { after: lastWorkoutId, n: skips + 1 } };
    }
    case 'SET_WEEKLY_GOAL':
      return { ...state, weeklyGoal: Math.max(1, Math.min(7, Math.round(action.goal) || 1)) };
    case 'SET_BAR_WEIGHT':
      // Med lb ændres lb-stangen, så kg-indstillingen bevares (#347)
      if (state.unit === 'lb') {
        return action.weight > 0 && action.weight <= 110 ? { ...state, barWeightLb: action.weight } : state;
      }
      return action.weight > 0 && action.weight <= 50 ? { ...state, barWeight: action.weight } : state;
    case 'TOGGLE_PLATE': {
      if (state.unit === 'lb') {
        if (!DEFAULT_PLATES_LB.includes(action.plate)) return state;
        const cur = state.platesLb?.length ? state.platesLb : DEFAULT_PLATES_LB;
        const onLb = cur.includes(action.plate);
        if (onLb && cur.length === 1) return state;
        const platesLb = onLb ? cur.filter((p) => p !== action.plate) : [...cur, action.plate];
        return { ...state, platesLb: platesLb.sort((a, b) => b - a) };
      }
      if (!DEFAULT_PLATES.includes(action.plate)) return state;
      const on = state.plates.includes(action.plate);
      if (on && state.plates.length === 1) return state; // mindst én skive
      const plates = on ? state.plates.filter((p) => p !== action.plate) : [...state.plates, action.plate];
      return { ...state, plates: plates.sort((a, b) => b - a) };
    }
    case 'MERGE_EXERCISES':
      return mergeExercises(state, action.fromId, action.intoId, action.now);
    case 'NOT_DUPLICATES': {
      const key = duplicatePairKey(action.aId, action.bId);
      const hidden = state.notDuplicates ?? [];
      return hidden.includes(key) ? state : { ...state, notDuplicates: [...hidden, key] };
    }
    case 'ADD_CUSTOM_EXERCISE': {
      const name = action.name.trim();
      if (!name) return state;
      const secondary = cleanSecondaryMuscles(action.secondaryMuscles, action.muscle);
      return {
        ...state,
        exercises: [
          ...state.exercises,
          {
            id: action.id,
            name,
            muscle: action.muscle,
            equipment: action.equipment,
            custom: true,
            // Kun tid og distance gemmes; alt andet er vægt × reps (#135)
            ...(action.kind === 'time' || action.kind === 'distance' ? { kind: action.kind } : {}),
            ...(isPattern(action.pattern) ? { pattern: action.pattern } : {}),
            ...(secondary.length ? { secondaryMuscles: secondary } : {}),
          },
        ],
      };
    }
    case 'SAVE_TEMPLATE_FROM_WORKOUT': {
      const w = state.history.find((h) => h.id === action.workoutId);
      if (!w) return state;
      const tpl: Template = {
        id: uid(),
        name: action.name.trim() || w.name,
        exercises: normalizeSupersets(
          w.exercises.map((e) => ({
            exerciseId: e.exerciseId,
            sets: e.sets.filter((x) => !x.warmup).length,
            ...(e.supersetId ? { supersetId: e.supersetId } : {}),
            ...repRangeOf(e),
            ...backOffFlagOf(e),
            ...variationOf(e),
            ...tempoOf(e), ...targetSecondsOf(e),
          })),
        ),
      };
      return { ...state, templates: [...state.templates, tpl] };
    }
    case 'CREATE_TEMPLATE':
      // Indsat program (#691): almindelig skabelon fra læste linjer
      return createTemplate(state, action.name, action.exercises, action.now, action.id);
    case 'CREATE_TEMPLATES':
      // Indsat program med flere dage (#693): én skabelon pr. dag
      return createTemplates(state, action.templates, action.now);
    case 'ADD_SHARED_TEMPLATE':
      // Delt skabelon (#798): ny skabelon med nye id'er, egne øvelser genbruges eller oprettes
      return addSharedTemplate(state, action.shared, action.now, action.id);
    case 'SWAP_IN_TEMPLATE': {
      // Byt øvelsen i skabelonen (#128): samme antal sæt og supersæt – den første forekomst af den gamle øvelse
      if (action.fromExerciseId === action.toExerciseId) return state;
      if (!state.exercises.some((e) => e.id === action.toExerciseId)) return state;
      const tpl = state.templates.find((t) => t.id === action.templateId);
      const i = tpl?.exercises.findIndex((e) => e.exerciseId === action.fromExerciseId) ?? -1;
      if (!tpl || i < 0) return state;
      const exercises = tpl.exercises.map((e, k) => (k === i ? { ...e, exerciseId: action.toExerciseId } : e));
      return { ...state, templates: state.templates.map((t) => (t === tpl ? { ...t, exercises } : t)) };
    }
    case 'APPLY_TEMPLATE_CHANGES': {
      // Gem de valgte ændringer fra en træning i dens skabelon (#488)
      const tpl = applyTemplateChanges(state, action.workoutId, action.changeIds);
      if (!tpl) return state;
      const next = { ...tpl, exercises: normalizeSupersets(tpl.exercises) };
      return { ...state, templates: state.templates.map((t) => (t.id === tpl.id ? next : t)) };
    }
    case 'REORDER_TEMPLATE': {
      // Samme øvelser (samme antal af hver), ny rækkefølge – sæt, supersæt og rep-interval følger med (#375)
      const tpl = state.templates.find((t) => t.id === action.templateId);
      if (!tpl || action.exerciseIds.length !== tpl.exercises.length) return state;
      const left = [...tpl.exercises];
      const exercises: TemplateExercise[] = [];
      for (const id of action.exerciseIds) {
        const k = left.findIndex((e) => e.exerciseId === id);
        if (k < 0) return state;
        exercises.push(left.splice(k, 1)[0]);
      }
      if (exercises.every((e, k) => e === tpl.exercises[k])) return state;
      return {
        ...state,
        templates: state.templates.map((t) => (t === tpl ? { ...t, exercises: normalizeSupersets(exercises) } : t)),
      };
    }
    case 'SET_TEMPLATE_REPS': {
      // Rep-interval på en øvelse i en skabelon (#257). null/null fjerner intervallet.
      const tpl = state.templates.find((t) => t.id === action.templateId);
      const cur = tpl?.exercises[action.index];
      if (!tpl || !cur) return state;
      let next: TemplateExercise;
      if (action.min === null && action.max === null) {
        if (cur.repMin === undefined && cur.repMax === undefined) return state;
        const { repMin: _a, repMax: _b, ...rest } = cur;
        next = rest;
      } else {
        if (!validRepRange(action.min, action.max)) return state;
        if (cur.repMin === action.min && cur.repMax === action.max) return state;
        next = { ...cur, repMin: action.min!, repMax: action.max! };
      }
      const exercises = tpl.exercises.map((e, k) => (k === action.index ? next : e));
      return { ...state, templates: state.templates.map((t) => (t === tpl ? { ...t, exercises } : t)) };
    }
    case 'SET_TEMPLATE_BACK_OFF': {
      const tpl = state.templates.find((t) => t.id === action.templateId);
      const cur = tpl?.exercises[action.index];
      if (!tpl || !cur || (cur.backOff === true) === action.on) return state;
      const { backOff: _old, ...rest } = cur;
      const next: TemplateExercise = action.on ? { ...rest, backOff: true } : rest;
      const exercises = tpl.exercises.map((e, k) => (k === action.index ? next : e));
      return { ...state, templates: state.templates.map((t) => (t === tpl ? { ...t, exercises } : t)) };
    }
    case 'SET_TEMPLATE_TEMPO': {
      const tpl = state.templates.find((t) => t.id === action.templateId);
      const cur = tpl?.exercises[action.index];
      if (!tpl || !cur) return state;
      const next = withTempo(cur, action.tempo);
      if (next === cur) return state;
      const exercises = tpl.exercises.map((e, k) => (k === action.index ? next : e));
      return { ...state, templates: state.templates.map((t) => (t === tpl ? { ...t, exercises } : t)) };
    }
    case 'SET_TEMPLATE_TARGET_SECONDS': {
      // Måltid for tidssæt i en skabelon (#555): ugyldigt eller tomt = intet mål
      const tpl = state.templates.find((t) => t.id === action.templateId);
      const cur = tpl?.exercises[action.index];
      if (!tpl || !cur) return state;
      const next = withTargetSeconds(cur, action.seconds);
      if (next === cur) return state;
      const exercises = tpl.exercises.map((e, k) => (k === action.index ? next : e));
      return { ...state, templates: state.templates.map((t) => (t === tpl ? { ...t, exercises } : t)) };
    }
    case 'DELETE_TEMPLATE':
      return { ...state, templates: state.templates.filter((t) => t.id !== action.templateId) };
    // Skabelonmapper og arkiv (#517)
    case 'ADD_TEMPLATE_FOLDER':
      return addTemplateFolder(state, action.name);
    case 'MOVE_TEMPLATE_TO_FOLDER':
      return moveTemplateToFolder(state, action.templateId, action.folder);
    case 'RENAME_TEMPLATE_FOLDER':
      return renameTemplateFolder(state, action.from, action.to);
    case 'DELETE_TEMPLATE_FOLDER':
      return deleteTemplateFolder(state, action.name);
    case 'ARCHIVE_TEMPLATE':
      return archiveTemplate(state, action.templateId, action.archived);
    case 'MOVE_TEMPLATE':
      return moveTemplate(state, action.templateId, action.dir);
    case 'MOVE_TEMPLATE_FOLDER':
      return moveTemplateFolder(state, action.name, action.dir);
    case 'TOGGLE_TEMPLATE_FOLDER':
      return toggleTemplateFolder(state, action.name);
    case 'DELETE_WORKOUT':
      return { ...state, history: state.history.filter((w) => w.id !== action.workoutId) };
    case 'IMPORT_STATE':
      return action.state;
    case 'MERGE_REMOTE':
      return mergeStates(state, action.remote);
    case 'UNDO_DELETE':
      return undoDelete(state, action.deletion);
    case 'RESTORE_FROM_TRASH':
      return restoreFromTrash(state, action.id);
    case 'DELETE_FROM_TRASH':
      return dropFromTrash(state, action.id);
    case 'EMPTY_TRASH':
      return emptyTrash(state);
  }
}

/* ---------- Fortryd sletning (#221) ---------- */

/** Hvor et slettet sæt/en fjernet øvelse sad: den igangværende træning eller kladden af en rettet træning */
type DraftTarget = 'active' | 'editing';

/** Det, der skal til for at lægge den seneste sletning tilbage. Huskes kun i hukommelsen, aldrig i localStorage. */
export type Deletion = { label: string } & (
  | { kind: 'set'; target: DraftTarget; workoutId: string; weId: string; index: number; set: SetEntry }
  | {
      kind: 'exercise';
      target: DraftTarget;
      workoutId: string;
      index: number;
      exercise: WorkoutExercise;
      /** Supersæt-id'er før fjernelsen, så et opløst supersæt samles igen */
      supersets: Record<string, string | undefined>;
    }
  | { kind: 'cancelled'; workout: Workout }
  | { kind: 'workout'; workout: Workout }
  | { kind: 'template'; index: number; template: Template }
  | { kind: 'measurement'; measurement: BodyMeasurement }
);

/**
 * Genkender en sletning lavet af `action` (prev → next) og returnerer, hvad der skal til for at fortryde den.
 * null = handlingen slettede ikke noget.
 */
export function lastDeletion(prev: AppState, action: Action, next: AppState): Deletion | null {
  if (prev === next) return null;
  const target: DraftTarget = 'edit' in action && action.edit ? 'editing' : 'active';
  const draft = prev[target];
  switch (action.type) {
    case 'REMOVE_SET': {
      const we = draft?.exercises.find((e) => e.id === action.weId);
      const index = we?.sets.findIndex((x) => x.id === action.setId) ?? -1;
      if (!draft || !we || index < 0) return null;
      return { kind: 'set', label: 'Sæt slettet', target, workoutId: draft.id, weId: we.id, index, set: we.sets[index] };
    }
    case 'REMOVE_EXERCISE': {
      const index = draft?.exercises.findIndex((e) => e.id === action.weId) ?? -1;
      if (!draft || index < 0) return null;
      const supersets = Object.fromEntries(draft.exercises.map((e) => [e.id, e.supersetId]));
      return { kind: 'exercise', label: 'Øvelse fjernet', target, workoutId: draft.id, index, exercise: draft.exercises[index], supersets };
    }
    case 'CANCEL_WORKOUT':
      return prev.active ? { kind: 'cancelled', label: 'Træning annulleret', workout: prev.active } : null;
    case 'DELETE_WORKOUT': {
      const workout = prev.history.find((w) => w.id === action.workoutId);
      return workout ? { kind: 'workout', label: 'Træning slettet', workout } : null;
    }
    case 'DELETE_TEMPLATE': {
      const index = prev.templates.findIndex((t) => t.id === action.templateId);
      return index < 0 ? null : { kind: 'template', label: 'Skabelon slettet', index, template: prev.templates[index] };
    }
    case 'DELETE_MEASUREMENT': {
      const measurement = prev.bodyLog.find((m) => m.id === action.id);
      return measurement ? { kind: 'measurement', label: 'Måling slettet', measurement } : null;
    }
    default:
      return null;
  }
}

function insertAt<T>(list: T[], index: number, item: T): T[] {
  const i = Math.max(0, Math.min(index, list.length));
  return [...list.slice(0, i), item, ...list.slice(i)];
}

/** Lægger en sletning tilbage, hvor den var, og fjerner dens "gravsten", så den ikke slettes igen ved synk */
function undoDelete(state: AppState, d: Deletion): AppState {
  const unbury = (s: AppState, id: string): AppState => {
    if (!(id in (s.deleted ?? {}))) return s;
    const { [id]: _gone, ...deleted } = s.deleted;
    return { ...s, deleted };
  };
  switch (d.kind) {
    case 'set':
    case 'exercise': {
      const w = state[d.target];
      if (!w || w.id !== d.workoutId) return state;
      let changed: Workout;
      if (d.kind === 'set') {
        const we = w.exercises.find((e) => e.id === d.weId);
        if (!we || we.sets.some((x) => x.id === d.set.id)) return state;
        changed = mapExercise(w, d.weId, (e) => ({ ...e, sets: insertAt(e.sets, d.index, d.set) }));
      } else {
        if (w.exercises.some((e) => e.id === d.exercise.id)) return state;
        const back = insertAt(w.exercises, d.index, d.exercise).map((e): WorkoutExercise => {
          if (!(e.id in d.supersets)) return e;
          const { supersetId: _old, ...rest } = e;
          const id = d.supersets[e.id];
          return id ? { ...rest, supersetId: id } : rest;
        });
        changed = { ...w, exercises: normalizeSupersets(back) };
      }
      return { ...state, [d.target]: changed };
    }
    case 'cancelled':
      return state.active ? state : { ...state, active: d.workout };
    case 'workout':
      if (state.history.some((w) => w.id === d.workout.id)) return state;
      return dropFromTrash(unbury({ ...state, history: [...state.history, d.workout].sort((a, b) => b.startedAt - a.startedAt) }, d.workout.id), d.workout.id);
    case 'template':
      if (state.templates.some((t) => t.id === d.template.id)) return state;
      return dropFromTrash(unbury({ ...state, templates: insertAt(state.templates, d.index, d.template) }, d.template.id), d.template.id);
    case 'measurement':
      if (state.bodyLog.some((m) => m.id === d.measurement.id)) return state;
      return dropFromTrash(unbury({ ...state, bodyLog: [...state.bodyLog, d.measurement].sort((a, b) => b.date - a.date) }, d.measurement.id), d.measurement.id);
  }
}
