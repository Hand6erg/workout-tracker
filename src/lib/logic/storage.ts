// Storage, themes, loading saved data, backups and CSV.

import type { AppState, BreakKind, Theme, TrainingBreak } from '../types';
import { DEFAULT_BAR_LB, DEFAULT_PLATES_LB, initialState, isTimedSet, setTagInfo } from './core';
import { isWeightUnit } from './format';
import { DAY_MS, cleanTrainingDays, startOfDay } from './calendar';
import { isBodyweightReps, setLoad } from './milestones';
import { setTargetsOf } from './muscles';
import { ENERGY_NAMES, isEnergy, isFeeling } from './feeling';
import { INTERVAL_DEFAULTS, cleanIntervalConfig, finisherLabel } from './interval';
import { cleanStallDismissed } from './repMax';
import { cleanTargetWeight } from './bodyTrend';
import { cleanDroppedExercises, cleanForgottenSnoozed } from './forgotten';
import { cleanOnThisDayHidden } from './onThisDay';
import { cleanImportMatches } from './importMatch';
import { cleanVariation, cleanWorkoutVariations } from './variations';
import { formatTempo } from './tempo';
import { cleanGyms } from './gyms';
import { cleanCollapsedFolders, cleanTemplateFolder, cleanTemplateFolders } from './templateFolders';
import { cleanInstallPrompt } from './install';
import { cleanChallenges } from './challenges';
import { cleanInjuries } from './injuries';
import { cleanActivities } from './activities';
import { cleanCalcInput } from './oneRmCalc';
import { cleanQuickPrefs } from './quickWorkout';
import { isStrengthFormula } from './strength';
import { isEffortScale } from './effort';
import { cleanKeyLifts } from './keyLifts';
import { cleanNotDuplicates } from './mergeExercises';
import { cleanTrash, withPurgedTrash } from './trash';

/* ---------- Gem/indlæs ---------- */

// Staging-versionen (…/workout-tracker/staging/) ligger på samme domæne som den rigtige app
// og får derfor sin egen nøgle, så test aldrig kan røre brugerens rigtige data.
export const STORAGE_KEY: string = import.meta.env.VITE_STORAGE_KEY || 'loeft-state-v1';
export const IS_STAGING = import.meta.env.VITE_STAGING === '1';

/* ---------- Tema (#293) ---------- */

export const THEMES: { id: Theme; label: string }[] = [
  { id: 'dark', label: 'Mørk' },
  { id: 'light', label: 'Lys' },
  { id: 'system', label: 'Følg telefonen' },
];

export function isTheme(v: unknown): v is Theme {
  return v === 'dark' || v === 'light' || v === 'system';
}

/** Det tema, der faktisk vises: "Følg telefonen" bliver lys eller mørk efter telefonens indstilling. */
export function resolveTheme(theme: Theme | undefined, phonePrefersLight: boolean): 'dark' | 'light' {
  if (theme === 'light') return 'light';
  if (theme === 'system') return phonePrefersLight ? 'light' : 'dark';
  return 'dark';
}

export function loadState(raw: string | null, now = Date.now()): AppState {
  const s = readState(raw);
  // Papirkurven (#658) tømmes for elementer, der er over 30 dage gamle
  return s ? withPurgedTrash(s, now) : initialState();
}

/**
 * Er der gemte data, som ikke kan læses (ødelagt JSON eller data fra en nyere version)? (#616)
 * Så skal de gemmes som kopi, før appen gemmer noget nyt oven i dem.
 */
export function isUnreadableState(raw: string | null): boolean {
  return readState(raw) === null;
}

/** Nøglen, en ulæselig kopi gemmes under (#616), fx "loeft-state-v1-unreadable-1764500000000" */
export const UNREADABLE_PREFIX = `${STORAGE_KEY}-unreadable-`;

export function unreadableKey(now: number): string {
  return `${UNREADABLE_PREFIX}${now}`;
}

/** Ulæselige kopier blandt localStorage-nøglerne, ældste først */
export function unreadableKeys(keys: string[]): string[] {
  return keys
    .filter((k) => k.startsWith(UNREADABLE_PREFIX) && /^\d+$/.test(k.slice(UNREADABLE_PREFIX.length)))
    .sort((a, b) => Number(a.slice(UNREADABLE_PREFIX.length)) - Number(b.slice(UNREADABLE_PREFIX.length)));
}

/** Forklaringen på kortet om ulæselige data (#616) */
export function unreadableText(raw: string): string {
  try {
    const v = (JSON.parse(raw) as { version?: unknown } | null)?.version;
    if (typeof v === 'number' && v > 1) return 'Dine data er gemt af en nyere version af Løft og kan ikke læses af denne.';
  } catch {
    /* ødelagt JSON */
  }
  return 'Dine gemte data kunne ikke læses.';
}

/** Læser gemte data; null = der er data, men de kan ikke læses (#616). Intet gemt = ny start. */
function readState(raw: string | null): AppState | null {
  const base = initialState();
  if (!raw) return base;
  try {
    const parsed = JSON.parse(raw) as Partial<AppState>;
    if (parsed.version !== 1) return null;
    // Sørg for at nye standardøvelser kommer med, uden at overskrive brugerens egne
    const known = new Set((parsed.exercises ?? []).map((e) => e.id));
    // Indbyggede øvelser får deres type (fx bliver "Planke" en tidsøvelse, #133); egne øvelser røres ikke
    const seedKind = new Map(base.exercises.filter((e) => e.kind).map((e) => [e.id, e.kind]));
    // Indbyggede ensidede øvelser (#395) er slået til, medmindre brugeren har slået dem fra
    const seedUnilateral = new Set(base.exercises.filter((e) => e.unilateral).map((e) => e.id));
    const own = (parsed.exercises ?? [])
      .map((e) => (!e.custom && !e.kind && seedKind.has(e.id) ? { ...e, kind: seedKind.get(e.id) } : e))
      .map((e) => (!e.custom && e.unilateral === undefined && seedUnilateral.has(e.id) ? { ...e, unilateral: true } : e));
    const exercises = [...own, ...base.exercises.filter((e) => !known.has(e.id))];
    const ids = new Set(exercises.map((e) => e.id));
    const loaded = {
      ...base,
      ...parsed,
      exercises,
      // Favoritter fra før #190 findes ikke; ukendte øvelser fjernes
      favorites: Array.isArray(parsed.favorites) ? [...new Set(parsed.favorites)].filter((id) => ids.has(id)) : [],
      // Droppede øvelser fra før #450 findes ikke; ukendte øvelser fjernes
      droppedExercises: cleanDroppedExercises(parsed.droppedExercises, ids),
      // Nøgleløft fra før #683 findes ikke; ukendte øvelser fjernes
      keyLifts: cleanKeyLifts(parsed.keyLifts, ids),
      // "To forskellige"-par fra før #583 findes ikke
      notDuplicates: cleanNotDuplicates(parsed.notDuplicates),
      // Varianter fra før #479 findes ikke; ugyldige varianter fjernes
      history: Array.isArray(parsed.history) ? parsed.history.map(cleanWorkoutVariations) : base.history,
      active: parsed.active ? cleanWorkoutVariations(parsed.active) : (parsed.active ?? base.active),
      // Huskede importnavne fra før #473 findes ikke
      importMatches: cleanImportMatches(parsed.importMatches, ids),
      // Skjulte "ikke lavet længe"-påmindelser fra før #452 findes ikke
      forgottenSnoozed: cleanForgottenSnoozed(parsed.forgottenSnoozed, ids),
      // Skjult "På denne dag" fra før #672 findes ikke
      onThisDayHidden: cleanOnThisDayHidden(parsed.onThisDayHidden),
      // Kropsvægt-indstillingen fra før #206 findes ikke
      bodyWeight: typeof parsed.bodyWeight === 'number' && parsed.bodyWeight > 0 ? parsed.bodyWeight : null,
      // Målvægten fra før #458 findes ikke
      targetWeight: cleanTargetWeight(parsed.targetWeight),
      // 1RM-beregnerens indtastning fra før #547 findes ikke
      calcInput: cleanCalcInput(parsed.calcInput),
      // "Lav en træning"-valgene fra før #597 findes ikke
      quickPrefs: cleanQuickPrefs(parsed.quickPrefs),
      // Styrkescorens formel fra før #603 findes ikke
      strengthFormula: isStrengthFormula(parsed.strengthFormula) ? parsed.strengthFormula : null,
      // RPE-indstillingen fra før #237 findes ikke – feltet var altid vist
      showRpe: typeof parsed.showRpe === 'boolean' ? parsed.showRpe : true,
      // RPE/RIR-valget fra før #677 findes ikke – alt var RPE
      effortScale: isEffortScale(parsed.effortScale) ? parsed.effortScale : 'rpe',
      // Vægtenheden fra før #344 findes ikke – alt var i kg
      unit: isWeightUnit(parsed.unit) ? parsed.unit : 'kg',
      // Lb-stang og -skiver fra før #347 findes ikke; gamle barWeight/plates er kg-indstillingerne
      barWeightLb: typeof parsed.barWeightLb === 'number' && parsed.barWeightLb > 0 ? parsed.barWeightLb : DEFAULT_BAR_LB,
      platesLb:
        Array.isArray(parsed.platesLb) && parsed.platesLb.some((p) => typeof p === 'number' && p > 0)
          ? parsed.platesLb.filter((p) => typeof p === 'number' && p > 0)
          : [...DEFAULT_PLATES_LB],
      showTimeLeft: typeof parsed.showTimeLeft === 'boolean' ? parsed.showTimeLeft : true,
      // Tema fra før #293 findes ikke – appen var altid mørk
      theme: isTheme(parsed.theme) ? parsed.theme : 'dark',
      // Stor tekst fra før #295 findes ikke
      largeText: parsed.largeText === true,
      // "Hop til næste sæt" fra før #389 findes ikke – slået til som standard
      autoJump: typeof parsed.autoJump === 'boolean' ? parsed.autoJump : true,
      // Vægtknapper fra før #439 findes ikke – slået til som standard
      weightButtons: typeof parsed.weightButtons === 'boolean' ? parsed.weightButtons : true,
      // Skjulte årsoversigter fra før #309 findes ikke
      yearReviewHidden: Array.isArray(parsed.yearReviewHidden)
        ? parsed.yearReviewHidden.filter((y): y is number => Number.isInteger(y))
        : [],
      // Skjulte "står stille"-påmindelser fra før #360 findes ikke
      stallDismissed: cleanStallDismissed(parsed.stallDismissed),
      // Løftemål fra før #197 findes ikke
      goals: Array.isArray(parsed.goals) ? parsed.goals : [],
      // Udfordringer fra før #540 findes ikke
      challenges: cleanChallenges(parsed.challenges),
      // Skader fra før #812 findes ikke; ødelagte rækker springes over
      injuries: cleanInjuries(parsed.injuries),
      // Andre aktiviteter fra før #804 findes ikke – og tæller ikke med som standard
      activities: cleanActivities(parsed.activities),
      activitiesCount: parsed.activitiesCount === true,
      // Besked på låseskærmen fra før #883 findes ikke – slået fra
      restNotify: parsed.restNotify === true,
      // Papirkurven fra før #658 findes ikke; ødelagte elementer fjernes
      trash: cleanTrash(parsed.trash),
      // Pauser fra før #430 findes ikke
      breaks: Array.isArray(parsed.breaks) ? parsed.breaks.map(cleanBreak).filter((b): b is TrainingBreak => !!b) : [],
      // Ugeplanen fra før #322 findes ikke – ingen planlagte dage
      trainingDays: cleanTrainingDays(parsed.trainingDays),
      // Ugentlige sætmål fra før #300 findes ikke – standardmålene bruges
      setTargets: setTargetsOf(parsed),
      // Intervaltimeren fra før #330 findes ikke; en kørende timer kan også køre uden træning (#332)
      intervalConfig: cleanIntervalConfig(parsed.intervalConfig ?? INTERVAL_DEFAULTS.emom),
      interval:
        parsed.interval && typeof parsed.interval.startedAt === 'number'
          ? { config: cleanIntervalConfig(parsed.interval.config), startedAt: parsed.interval.startedAt }
          : null,
      // Backup-felterne fra før #403 findes ikke – ingen backup taget, ikke udsat
      lastBackupAt: validTime(parsed.lastBackupAt),
      backupSnoozeUntil: validTime(parsed.backupSnoozeUntil),
      // "Nej tak" til færdige programmer fra før #425 findes ikke – kortet er ikke lukket
      starterCardDismissed: parsed.starterCardDismissed === true,
      // Skabelonmapper fra før #517 findes ikke – alle skabeloner er uden mappe
      templates: Array.isArray(parsed.templates) ? parsed.templates.map(cleanTemplateFolder) : base.templates,
      templateFolders: cleanTemplateFolders(parsed.templateFolders, Array.isArray(parsed.templates) ? parsed.templates : []),
      // Sammenfoldede mapper fra før #518 findes ikke – kun "Arkiv" er foldet sammen
      collapsedFolders: cleanCollapsedFolders(parsed.collapsedFolders),
      // "Installér Løft" fra før #510 findes ikke – ikke afvist
      installPrompt: cleanInstallPrompt(parsed.installPrompt),
      // Opsummeringen hører kun til øjeblikket efter "Afslut" – den lukkes ved genindlæsning (#142)
      lastFinishedId: null,
    } as AppState;
    // Træningssteder fra før #502 findes ikke: ét "Mit gym" med den gamle stang og skiver
    return { ...loaded, ...cleanGyms({ ...loaded, gyms: parsed.gyms, activeGymId: parsed.activeGymId }) };
  } catch {
    return null;
  }
}

/* ---------- Backup-påmindelse (#403) ---------- */

/** Påmind, når den seneste backup er ældre end dette */
export const BACKUP_EVERY_DAYS = 30;
/** "Ikke nu" skjuler påmindelsen så længe */
export const BACKUP_SNOOZE_DAYS = 7;
/** En ny bruger får først en påmindelse, når den første træning er så gammel */
export const BACKUP_FIRST_DAYS = 7;

const BREAK_KINDS: BreakKind[] = ['ferie', 'syg', 'pause'];

/** En gyldig pause med hele dage (from ≤ to), eller null (#430) */
export function cleanBreak(v: unknown): TrainingBreak | null {
  if (!v || typeof v !== 'object') return null;
  const b = v as Partial<TrainingBreak>;
  if (typeof b.id !== 'string' || !b.id || !BREAK_KINDS.includes(b.kind as BreakKind)) return null;
  if (typeof b.from !== 'number' || typeof b.to !== 'number' || !Number.isFinite(b.from) || !Number.isFinite(b.to)) return null;
  const from = startOfDay(Math.min(b.from, b.to));
  const to = startOfDay(Math.max(b.from, b.to));
  const out: TrainingBreak = { id: b.id, from, to, kind: b.kind as BreakKind };
  if (typeof b.updatedAt === 'number') out.updatedAt = b.updatedAt;
  return out;
}

function validTime(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null;
}

/**
 * Skal start-skærmen minde om en backup? Kun når data alene ligger på denne telefon (ikke logget ind),
 * der er mindst én afsluttet træning, der ikke er taget backup i 30 dage, og påmindelsen ikke er udsat.
 * Uden nogen backup vises den først, når den første træning er mindst 7 dage gammel.
 */
export function backupReminder(state: AppState, now: number, loggedIn: boolean): { workouts: number } | null {
  if (loggedIn) return null;
  const workouts = state.history.length;
  if (!workouts) return null;
  if (state.backupSnoozeUntil && now < state.backupSnoozeUntil) return null;
  if (state.lastBackupAt) {
    if (now - state.lastBackupAt < BACKUP_EVERY_DAYS * DAY_MS) return null;
  } else {
    const first = Math.min(...state.history.map((w) => w.startedAt));
    if (now - first < BACKUP_FIRST_DAYS * DAY_MS) return null;
  }
  return { workouts };
}

/** "Sidste backup: 3. nov." (med år, hvis det ikke er i år) eller "Ingen backup endnu" (#404) */
export function lastBackupText(state: AppState, now: number): string {
  if (!state.lastBackupAt) return 'Ingen backup endnu';
  const d = new Date(state.lastBackupAt);
  const sameYear = d.getFullYear() === new Date(now).getFullYear();
  return `Sidste backup: ${d.toLocaleDateString('da-DK', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) })}`;
}

/** Overskriften på backup-kortet (#405): "Dine 42 træninger findes kun på denne telefon" */
export function backupReminderText(workouts: number): string {
  return workouts === 1
    ? 'Din 1 træning findes kun på denne telefon'
    : `Dine ${workouts} træninger findes kun på denne telefon`;
}

/** En gendannet backup tæller som en frisk backup: dataene findes jo nu i en fil (#403). */
export function restoredState(restored: AppState, now: number): AppState {
  return { ...restored, active: null, rest: null, lastBackupAt: now, backupSnoozeUntil: null };
}

/** Resultatet af at tjekke en backupfil, før den gendannes (#617) */
export type BackupCheck = { ok: true; state: AppState } | { ok: false; message: string };

/**
 * Tjekker en backupfil, før den gendannes (#617): en afkortet eller ødelagt fil, en fil fra en
 * nyere version eller en fil, der ikke er en Løft-backup, afvises – så den aldrig erstatter dine data.
 */
export function checkBackup(text: string): BackupCheck {
  const bad: BackupCheck = { ok: false, message: 'Filen kunne ikke læses. Dine data er ikke ændret.' };
  if (!text.trim()) return bad;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return bad;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return bad;
  const p = parsed as Record<string, unknown>;
  if (typeof p.version === 'number' && p.version > 1) {
    return { ok: false, message: 'Filen er lavet af en nyere version af Løft og kan ikke gendannes. Dine data er ikke ændret.' };
  }
  if (p.version !== 1) return bad;
  for (const key of ['history', 'templates', 'exercises', 'bodyLog'] as const) {
    if (p[key] !== undefined && !Array.isArray(p[key])) return bad;
  }
  const state = readState(text);
  return state ? { ok: true, state } : bad;
}

/** Skal man bekræfte, før en backup gendannes? Kun hvis der er træninger eller kropsmål, der ville blive erstattet (#617). */
export function restoreNeedsConfirm(current: AppState): boolean {
  return current.history.length > 0 || current.bodyLog.length > 0;
}

/** Fx "Filen indeholder 12 træninger og 3 kropsmål. Dine nuværende 30 træninger og 5 kropsmål bliver erstattet." (#617) */
export function restoreConfirmText(current: AppState, backup: AppState): string {
  const count = (s: AppState) =>
    `${s.history.length} ${s.history.length === 1 ? 'træning' : 'træninger'}` +
    (s.bodyLog.length ? ` og ${s.bodyLog.length} kropsmål` : '');
  return `Filen indeholder ${count(backup)}. Dine nuværende ${count(current)} bliver erstattet.`;
}

/* ---------- Eksport ---------- */

/** Kropsmål som CSV (ældste først). Tal skrives med punktum, så regneark kan læse dem. */
export function bodyToCsv(state: AppState): string {
  const day = (t: number) => {
    const d = new Date(t);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const v = (n?: number) => (n === undefined ? '' : String(n));
  const rows = [['Dato', 'Vægt (kg)', 'Fedt (%)', 'Talje (cm)']];
  for (const m of [...state.bodyLog].sort((a, b) => a.date - b.date)) rows.push([day(m.date), v(m.weight), v(m.bodyFat), v(m.waist)]);
  return rows.map((r) => r.join(',')).join('\n');
}

/** Alle træninger som CSV. "Sek." og "Meter" er kun udfyldt for tids- og distancesæt (#137). */
export function toCsv(state: AppState): string {
  const name = new Map(state.exercises.map((e) => [e.id, e.name]));
  const esc = (v: string) => (/[",;\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  // "Belastning (kg)" (#209): kropsvægt + ekstra vægt for kropsvægtsøvelser, tom for andre sæt
  // "Mærke" (#245): Opvarmning, Drop-sæt, Til failure eller AMRAP – tom for almindelige sæt
  // "Følelse" og "Energi" (#383): træningens vurdering 1–5 og energi før – gentages på hver række i træningen
  // "Reps V" og "Reps H" (#395): venstre og højre side for øvelser, der tages én side ad gangen
  // "Variation" (#482): fx "Pause" – tom for standardudgaven
  // "Tempo" (#561): fx "3-1-1-0" – tom uden tempo
  const rows = [['Dato', 'Træning', 'Øvelse', 'Sæt', 'Vægt (kg)', 'Reps', 'RPE', 'Sek.', 'Meter', 'Belastning (kg)', 'Mærke', 'Følelse', 'Energi', 'Reps V', 'Reps H', 'Variation', 'Tempo']];
  for (const w of [...state.history].reverse()) {
    const date = new Date(w.startedAt).toISOString();
    const feel = [isFeeling(w.feeling) ? String(w.feeling) : '', isEnergy(w.energy) ? ENERGY_NAMES[w.energy] : ''];
    for (const ex of w.exercises) {
      const bw = isBodyweightReps(state, ex.exerciseId);
      ex.sets.forEach((s, i) => {
        const load = bw && !isTimedSet(s) ? String(setLoad(state, w, ex.exerciseId, s)) : '';
        const mark = s.warmup ? 'Opvarmning' : (setTagInfo(s.tag)?.name ?? '');
        rows.push([date, w.name, name.get(ex.exerciseId) ?? ex.exerciseId, String(i + 1), s.weight, s.reps, s.rpe, s.seconds ?? '', (s.meters ?? '').replace(',', '.'), load, mark, ...feel, s.repsLeft ?? '', s.repsRight ?? '', cleanVariation(ex.variation), formatTempo(ex.tempo)]);
      });
    }
    // Finishers (#331): én række hver, med beskrivelsen som "Øvelse" og tiden i "Sek."
    (w.finishers ?? []).forEach((f, i) => {
      rows.push([date, w.name, finisherLabel(f), String(i + 1), '', f.rounds != null ? String(f.rounds) : '', '', String(f.seconds), '', '', 'Finisher', ...feel, '', '', '', '']);
    });
  }
  return rows.map((r) => r.map(esc).join(',')).join('\n');
}
