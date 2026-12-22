// Rest alerts, settings, change stamps, merging and cues.

import { BUILT_IN_CUES } from '../cues';
import { LIBRARY_INFO } from '../exerciseLibrary';
import type { AppState, Workout } from '../types';
import { reducer } from './reducer';
import { trashDeleted } from './trash';
import type { Action } from './reducer';

/* ---------- Pausealarm (#80) ---------- */

/** Sekunder før pausen slutter, hvor der kommer en kort advarsel */
export const REST_WARNING_S = 10;
/** Kortere pauser end dette får ingen advarsel (den ville komme næsten med det samme) */
export const REST_WARNING_MIN_TOTAL_S = 12;

export type RestAlert = 'warning' | 'done';

/** Hvilke alarmer der allerede er givet for den aktuelle pause. `start` identificerer pausen. */
export interface RestAlertsFired {
  start: number;
  warning: boolean;
  done: boolean;
}

/**
 * Hvilken alarm skal gives nu? Hver alarm gives højst én gang pr. pause.
 * Pausen kendes på sit starttidspunkt (endsAt − total), som ikke ændres, når man lægger tid til/trækker fra.
 * Ingen pause (sprunget over / slut) → ingen alarm.
 */
export function restAlertDue(
  rest: AppState['rest'],
  now: number,
  fired: RestAlertsFired | null,
): { alert: RestAlert | null; fired: RestAlertsFired | null } {
  if (!rest) return { alert: null, fired: null };
  const start = rest.endsAt - rest.total * 1000;
  const f = fired && fired.start === start ? fired : { start, warning: false, done: false };
  const left = rest.endsAt - now;
  if (left <= 0) {
    if (f.done) return { alert: null, fired: f };
    return { alert: 'done', fired: { ...f, warning: true, done: true } };
  }
  if (!f.warning && left <= REST_WARNING_S * 1000 && rest.total >= REST_WARNING_MIN_TOTAL_S) {
    return { alert: 'warning', fired: { ...f, warning: true } };
  }
  return { alert: null, fired: f };
}

/**
 * Skal skærmen holdes tændt (#154)? Kun når indstillingen er slået til, en træning er i gang
 * (ikke når en afsluttet træning rettes), den ikke er sat på pause, og appen er synlig.
 */
export function wantsWakeLock(state: Pick<AppState, 'keepAwake' | 'active'>, visible: boolean): boolean {
  return state.keepAwake !== false && !!state.active && !state.active.pausedAt && visible;
}

/* ---------- Online-gemning: flet to versioner ---------- */

const SETTINGS = [
  'restSeconds',
  'barWeight',
  'plates',
  'gyms',
  'activeGymId',
  'barWeightLb',
  'platesLb',
  'weeklyGoal',
  'showHints',
  'restSound',
  'restVibrate',
  'keepAwake',
  'showRpe',
  'effortScale',
  'unit',
  'showTimeLeft',
  'recapDismissed',
  'yearReviewHidden',
  'stallDismissed',
  'favorites',
  'keyLifts',
  'droppedExercises',
  'notDuplicates',
  'program',
  'templateFolders',
  'programSkip',
  'bodyWeight',
  'targetWeight',
  'setTargets',
  'trainingDays',
  'activitiesCount',
] as const;

type Stamped = { id: string; updatedAt?: number };

/**
 * Noterer, hvad en lokal handling ændrede, så to enheder kan flettes korrekt:
 * slettede ting får en "gravsten", ændrede skabeloner/øvelser og indstillinger får et tidsstempel.
 */
export function stampChanges(prev: AppState, next: AppState, now: number): AppState {
  if (prev === next) return next;
  let out = next;
  const deleted: Record<string, number> = {};
  const gone = <T extends { id: string }>(before: T[], after: T[]) => {
    const ids = new Set(after.map((x) => x.id));
    for (const x of before) if (!ids.has(x.id)) deleted[x.id] = now;
  };
  if (prev.history !== next.history) gone(prev.history, next.history);
  if (prev.templates !== next.templates) gone(prev.templates, next.templates);
  if (prev.exercises !== next.exercises) gone(prev.exercises, next.exercises);
  if (prev.bodyLog !== next.bodyLog) gone(prev.bodyLog, next.bodyLog);
  if (prev.goals !== next.goals) gone(prev.goals ?? [], next.goals ?? []);
  if (prev.breaks !== next.breaks) gone(prev.breaks ?? [], next.breaks ?? []);
  if (prev.challenges !== next.challenges) gone(prev.challenges ?? [], next.challenges ?? []);
  if (prev.injuries !== next.injuries) gone(prev.injuries ?? [], next.injuries ?? []);
  if (prev.activities !== next.activities) gone(prev.activities ?? [], next.activities ?? []);
  if (Object.keys(deleted).length) out = { ...out, deleted: { ...out.deleted, ...deleted } };

  const touch = <T extends Stamped>(before: T[], after: T[]): T[] => {
    const old = new Map(before.map((x) => [x.id, x]));
    let changed = false;
    const res = after.map((x) => {
      if (old.get(x.id) === x) return x;
      changed = true;
      return { ...x, updatedAt: now };
    });
    return changed ? res : after;
  };
  if (prev.templates !== next.templates) out = { ...out, templates: touch(prev.templates, out.templates) };
  // En rettet træning (#91) får et tidsstempel, så rettelsen vinder på de andre enheder. Nye træninger stemples ikke.
  if (prev.history !== next.history) {
    const old = new Map(prev.history.map((w) => [w.id, w]));
    const edited = (w: Workout) => old.has(w.id) && old.get(w.id) !== w;
    if (out.history.some(edited)) out = { ...out, history: out.history.map((w) => (edited(w) ? { ...w, updatedAt: now } : w)) };
  }
  if (prev.exercises !== next.exercises) out = { ...out, exercises: touch(prev.exercises, out.exercises) };
  if (prev.goals !== next.goals) out = { ...out, goals: touch(prev.goals ?? [], out.goals ?? []) };
  if (prev.breaks !== next.breaks) out = { ...out, breaks: touch(prev.breaks ?? [], out.breaks ?? []) };
  if (prev.challenges !== next.challenges) out = { ...out, challenges: touch(prev.challenges ?? [], out.challenges ?? []) };
  if (prev.injuries !== next.injuries) out = { ...out, injuries: touch(prev.injuries ?? [], out.injuries ?? []) };
  if (prev.activities !== next.activities) out = { ...out, activities: touch(prev.activities ?? [], out.activities ?? []) };
  if (SETTINGS.some((k) => prev[k] !== next[k])) out = { ...out, settingsAt: now };
  return out;
}

/** Union efter id uden slettede. Ved samme id vinder den nyeste ændring (lige = den lokale). */
function mergeById<T extends Stamped>(mine: T[], theirs: T[], deleted: Record<string, number>): T[] {
  const byId = new Map(mine.map((x) => [x.id, x]));
  for (const t of theirs) {
    const m = byId.get(t.id);
    if (!m || (t.updatedAt ?? 0) > (m.updatedAt ?? 0)) byId.set(t.id, t);
  }
  const order = [...new Set([...mine.map((x) => x.id), ...theirs.map((x) => x.id)])];
  return order.filter((id) => !(id in deleted)).map((id) => byId.get(id)!);
}

/**
 * Fletter data fra serveren ind i de lokale data (#38):
 * - træninger og kropsmål samles efter id – intet tabes eller dubleres. En rettet træning (med `updatedAt`)
 *   vinder over en ældre udgave; ellers vinder den lokale udgave (#91)
 * - skabeloner og egne øvelser: den nyeste ændring vinder
 * - indstillinger: den enhed, der ændrede dem senest, vinder
 * - slettede ting forbliver slettede på begge enheder
 */
export function mergeStates(local: AppState, remote: AppState): AppState {
  const deleted: Record<string, number> = { ...(remote.deleted ?? {}) };
  for (const [id, at] of Object.entries(local.deleted ?? {})) deleted[id] = Math.max(at, deleted[id] ?? 0);
  const remoteSettingsNewer = (remote.settingsAt ?? 0) > (local.settingsAt ?? 0);
  const settings = remoteSettingsNewer
    ? Object.fromEntries([...SETTINGS.map((k) => [k, remote[k] === undefined ? local[k] : remote[k]]), ['settingsAt', remote.settingsAt]])
    : {};
  const active = local.active ?? remote.active ?? null;
  const favorites = ((settings as Partial<AppState>).favorites ?? local.favorites ?? []).filter((id) => !(id in deleted));
  return {
    ...local,
    ...settings,
    favorites,
    keyLifts: ((settings as Partial<AppState>).keyLifts ?? local.keyLifts ?? []).filter((id) => !(id in deleted)),
    droppedExercises: ((settings as Partial<AppState>).droppedExercises ?? local.droppedExercises ?? []).filter((id) => !(id in deleted)),
    // Huskede importnavne (#473) samles fra begge enheder; den lokale vinder ved samme navn
    importMatches: Object.fromEntries(
      Object.entries({ ...(remote.importMatches ?? {}), ...(local.importMatches ?? {}) }).filter(([, id]) => !(id in deleted)),
    ),
    deleted,
    exercises: mergeById(local.exercises, remote.exercises ?? [], deleted),
    templates: mergeById(local.templates, remote.templates ?? [], deleted),
    goals: mergeById(local.goals ?? [], remote.goals ?? [], deleted),
    breaks: mergeById(local.breaks ?? [], remote.breaks ?? [], deleted).sort((a, b) => a.from - b.from),
    ...(local.challenges || remote.challenges
      ? { challenges: mergeById(local.challenges ?? [], remote.challenges ?? [], deleted) }
      : {}),
    ...(local.injuries || remote.injuries ? { injuries: mergeById(local.injuries ?? [], remote.injuries ?? [], deleted) } : {}),
    ...(local.activities || remote.activities
      ? { activities: mergeById(local.activities ?? [], remote.activities ?? [], deleted).sort((a, b) => b.startedAt - a.startedAt) }
      : {}),
    history: mergeById(local.history, remote.history ?? [], deleted).sort((a, b) => b.startedAt - a.startedAt),
    active: active && active.id in deleted ? null : active,
    editing: local.editing && local.editing.id in deleted ? null : (local.editing ?? null),
    bodyLog: mergeById(
      (local.bodyLog ?? []).map((m) => ({ ...m, updatedAt: 1 })),
      (remote.bodyLog ?? []).map((m) => ({ ...m, updatedAt: 0 })),
      deleted,
    )
      .map(({ updatedAt: _u, ...m }) => m)
      .sort((a, b) => b.date - a.date),
  };
}

/** Reducer der også noterer ændringer til fletning. `at` = tidspunkt for handlingen. */
export function trackedReducer(state: AppState, action: Action & { at?: number }): AppState {
  const next = reducer(state, action);
  if (action.type === 'MERGE_REMOTE' || action.type === 'IMPORT_STATE') return next;
  const now = action.at ?? Date.now();
  // Slettede træninger, skabeloner og kropsmål lægges i papirkurven (#658)
  return stampChanges(state, trashDeleted(state, action, next, now), now);
}

/** Det, der sendes til serveren (pausetimeren og en kladde under redigering hører kun til denne enhed). */
export function syncPayload(state: AppState): Omit<AppState, 'rest' | 'editing' | 'lastFinishedId' | 'interval' | 'installPrompt' | 'collapsedFolders'> {
  const { rest: _rest, editing: _editing, lastFinishedId: _last, interval: _interval, installPrompt: _install, collapsedFolders: _collapsed, ...rest } =
    state;
  return rest;
}

/** Felter, der kun hører til denne enhed og aldrig sendes online (#511) */
const DEVICE_ONLY: (keyof AppState)[] = ['installPrompt', 'collapsedFolders'];

/** Er kun enhedsfelter (fx "Installér Løft"-kortet) ændret? Så skal intet sendes online (#511). */
export function onlyDeviceChange(prev: AppState, next: AppState): boolean {
  if (prev === next) return true;
  const keys = new Set([...Object.keys(prev), ...Object.keys(next)] as (keyof AppState)[]);
  for (const k of keys) {
    if (DEVICE_ONLY.includes(k)) continue;
    if (prev[k] !== next[k]) return false;
  }
  return true;
}

/** Har enheden data, der er værd at beholde? (træninger, egne øvelser eller en igangværende træning) */
export function hasOwnData(state: AppState): boolean {
  return (
    state.history.length > 0 || !!state.active || state.exercises.some((e) => e.custom) || state.bodyLog.length > 0
  );
}

/* ---------- Teknik-tips (#337) ---------- */

export const MAX_CUES_LENGTH = 600;

/** Rydder en tekst med egne tips: trimmer hver linje, fjerner tomme linjer og begrænser længden. */
export function cleanCues(text: string): string {
  return String(text ?? '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n')
    .slice(0, MAX_CUES_LENGTH)
    .trim();
}

/** Tips der skal vises for en øvelse: de indbyggede, eller en egen øvelses tekst delt i linjer. Tom liste = intet. */
export function exerciseCues(state: AppState, exerciseId: string): string[] {
  const ex = state.exercises.find((e) => e.id === exerciseId);
  if (!ex) return [];
  if (ex.custom) return typeof ex.cues === 'string' ? cleanCues(ex.cues).split('\n').filter(Boolean) : [];
  return BUILT_IN_CUES[ex.id] ?? LIBRARY_INFO[ex.id]?.cues ?? [];
}

/** Har øvelsen egne tips, der kan redigeres? (kun egne øvelser) */
export function canEditCues(state: AppState, exerciseId: string): boolean {
  return !!state.exercises.find((e) => e.id === exerciseId)?.custom;
}
