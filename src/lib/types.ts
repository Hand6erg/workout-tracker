export type Muscle = 'Bryst' | 'Ryg' | 'Ben' | 'Skuldre' | 'Arme' | 'Mave';
export type Equipment = 'Stang' | 'Håndvægt' | 'Kabel' | 'Maskine' | 'Kropsvægt';

export const MUSCLES: Muscle[] = ['Bryst', 'Ryg', 'Ben', 'Skuldre', 'Arme', 'Mave'];
export const EQUIPMENT: Equipment[] = ['Stang', 'Håndvægt', 'Kabel', 'Maskine', 'Kropsvægt'];

/** Hvordan en øvelse logges (#133): vægt × reps (standard), tid i sekunder, eller distance + tid */
export type ExerciseKind = 'reps' | 'time' | 'distance';
export const EXERCISE_KINDS: ExerciseKind[] = ['reps', 'time', 'distance'];

export interface Exercise {
  id: string;
  name: string;
  muscle: Muscle;
  equipment: Equipment;
  custom?: boolean;
  /** Mangler = 'reps' (vægt × reps), så gamle data er uændrede */
  kind?: ExerciseKind;
  /** Egen pausetid i sekunder (#119). Mangler = forslag/standard fra Profil */
  restSeconds?: number;
  /** Hvornår en egen øvelse sidst blev ændret (til fletning mellem enheder) */
  updatedAt?: number;
  /** Testet 1RM i kg (#250). Mangler = brug den estimerede 1RM fra historikken */
  testedOneRM?: number;
  /** Egne teknik-tips til en egen øvelse (#337), ét tip pr. linje. Mangler = ingen */
  cues?: string;
  /** Bevægelsesmønster for en egen øvelse (#369). Mangler = standard ud fra muskelgruppen */
  pattern?: MovementPattern;
  /** Én side ad gangen (#395): reps logges for venstre og højre side. Mangler = standard (indbyggede ensidede øvelser er slået til). */
  unilateral?: boolean;
  /** Eget vægtspring i kg (#437), 0,25–20. Mangler = forslag ud fra udstyret */
  weightStep?: number;
  /** Back-off-procent (#465), 5–30 i spring af 5. Mangler = 10 % */
  backOffPct?: number;
  /** Hjælpemuskler for en egen øvelse (#568), tæller som ½ sæt. Mangler = ingen */
  secondaryMuscles?: Muscle[];
  /** Skjult fra lister og vælgere (#652). Historik, rekorder og skabeloner er uændrede. Mangler = vist */
  hidden?: true;
}

/** Bevægelsesmønster: pres, træk, ben eller mave (#367) */
export type MovementPattern = 'push' | 'pull' | 'legs' | 'core';

export interface SetEntry {
  id: string;
  /** Tom streng = ikke udfyldt endnu */
  weight: string;
  reps: string;
  rpe: string;
  done: boolean;
  /** Tid i sekunder (tidssæt og distancesæt, #133) */
  seconds?: string;
  /** Distance i meter (distancesæt, #133) */
  meters?: string;
  /** Stopuret for et tidssæt kører siden dette tidspunkt (ms, #134). Gemmes som tidspunkt, så det tåler skærmlås og genindlæsning. */
  timerStartedAt?: number;
  /** Opvarmningssæt tæller ikke med i volumen, rekorder og statistik */
  warmup?: boolean;
  /** Sæt-mærke (#243): drop-sæt, til failure eller AMRAP. Mangler = almindeligt sæt. */
  tag?: SetTag;
  /** Hvornår sættet blev krydset af (ms, #315). Fjernes, når krydset fjernes. Mangler i gamle data. */
  doneAt?: number;
  /** Træningens samlede pausetid (ms), da sættet blev krydset af (#315) – så pauser trækkes fra hviletiden */
  donePausedMs?: number;
  /** Reps for venstre og højre side (#395) ved øvelser, der tages én side ad gangen. `reps` er så den svageste side. */
  repsLeft?: string;
  repsRight?: string;
  /** "Det er rigtigt" (#443): sættet er bekræftet og markeres aldrig som en mulig tastefejl. Mangler i gamle data. */
  confirmed?: true;
  /** Short note on this set (#644), e.g. "Fik hjælp". Max 80 characters. Missing in old data. */
  note?: string;
}

/** Sæt-mærker (#243). Drop-sæt tæller i volumen, men aldrig som rekord eller "sidste gang". */
export type SetTag = 'drop' | 'failure' | 'amrap';

export interface WorkoutExercise {
  id: string;
  exerciseId: string;
  sets: SetEntry[];
  /** Øvelser med samme id i træk udgør et supersæt */
  supersetId?: string;
  /** Note til øvelsen i denne træning (fx "sædehøjde 4") */
  note?: string;
  /** Rep-interval fra skabelonen (#257), fx 8–12. Mangler = intet interval. */
  repMin?: number;
  repMax?: number;
  /** "1 topsæt + back-off" fra skabelonen (#467): udfyld resten, når topsættet krydses af */
  backOff?: boolean;
  /** Variant af øvelsen i denne træning (#479), fx "Pause" eller "Smalt greb". Mangler = standardudgaven. */
  variation?: string;
  /** Løftetempo (#561), fx "3-1-1-0" (ned – bund – op – top i sekunder, X = eksplosivt). Mangler = intet tempo. */
  tempo?: string;
  /** Måltid i sekunder for tidssæt (#553), fra skabelonen. Mangler = intet mål (så bruges sidste gang). */
  targetSeconds?: number;
  /** Venter på en ledig maskine (#627) – flyttet til sidst i træningen. Mangler = ikke parkeret. */
  parked?: boolean;
}

export interface Workout {
  id: string;
  name: string;
  startedAt: number;
  finishedAt?: number;
  /** Sat mens træningen er sat på pause (tidspunkt for pausens start) */
  pausedAt?: number;
  /** Samlet tid træningen har været sat på pause (ms) */
  pausedMs?: number;
  exercises: WorkoutExercise[];
  /** Note til hele træningen (fx "sov dårligt") */
  note?: string;
  /** Skabelonen træningen blev startet fra (til programmet, #106) */
  templateId?: string;
  /** Træningsstedet træningen blev lavet på (#502). Mangler i gamle data. */
  gymId?: string;
  /** Den afsluttede træning, denne gentager (#149). "Forrige" hentes derfra. Mangler = seneste gang. */
  repeatOf?: string;
  /** Hvornår træningen sidst blev rettet efter den var afsluttet (til fletning mellem enheder, #91) */
  updatedAt?: number;
  /** Finishers fra intervaltimeren (#331), fx "EMOM 10 min". Mangler i gamle data. */
  finishers?: Finisher[];
  /** Let uge (#361): træningen blev lavet med lettere vægt efter "Let uge". Mangler i gamle data. */
  deload?: boolean;
  /** Hvordan træningen føltes (#381): 1 = 😫 … 5 = 🔥. Mangler = ikke vurderet (også i gamle data). */
  feeling?: number;
  /** Energi før træningen (#381). Mangler = ikke angivet. */
  energy?: Energy;
  /** "Fortsæt træningen" (#526): when the "forgot to finish?" question was last dismissed (ms). Only on the running workout. */
  keptGoingAt?: number;
  /** Arbejdssæt i træningen, da den blev afsluttet (#575) – før uafkrydsede sæt blev fjernet. Mangler i gamle data. */
  plannedSets?: number;
  /** Øvelser (exerciseId) sprunget over pga. en skade (#814) – tæller ikke som missede. Mangler i gamle data. */
  injurySkipped?: string[];
  /** Set only on a new past workout in the editor (#637) that is not saved to History yet. Removed on save. */
  pastDraft?: true;
}

/** Energi før en træning (#381) */
export type Energy = 'low' | 'normal' | 'high';
export const ENERGIES: Energy[] = ['low', 'normal', 'high'];

export interface TemplateExercise {
  exerciseId: string;
  sets: number;
  supersetId?: string;
  /** Rep-interval (#257), fx 8–12. Begge mangler = intet interval. */
  repMin?: number;
  repMax?: number;
  /** "1 topsæt + back-off" (#467): resten af sættene udfyldes automatisk fra topsættet */
  backOff?: boolean;
  /** Variant (#480), fx "Pause". Mangler = standardudgaven. */
  variation?: string;
  /** Løftetempo (#561), fx "3-1-1-0". Mangler = intet tempo. */
  tempo?: string;
  /** Måltid i sekunder for tidssæt (#553), fx 60 for planke. Mangler = intet mål. */
  targetSeconds?: number;
}

/** Største tilladte rep-tal i et rep-interval (#257) */
export const MAX_TEMPLATE_REPS = 50;

export interface Template {
  id: string;
  name: string;
  exercises: TemplateExercise[];
  /** Hvornår skabelonen sidst blev ændret (til fletning mellem enheder) */
  updatedAt?: number;
  /** Mappen, skabelonen ligger i (#517). Ingen = uden mappe. */
  folder?: string;
  /** Lagt i "Arkiv" (#517) – mappen huskes, så den kommer tilbage samme sted */
  archived?: true;
  /** Plads i sin gruppe på startskærmen (#517). Ingen = rækkefølgen i listen. */
  position?: number;
}

/** Et slettet element i papirkurven (#658) med tidspunktet for sletningen */
export type TrashItem = { id: string; deletedAt: number } & (
  | { kind: 'workout'; workout: Workout }
  | { kind: 'template'; template: Template; index: number }
  | { kind: 'measurement'; measurement: BodyMeasurement }
);

export interface RestTimer {
  endsAt: number;
  total: number;
}

export interface BodyMeasurement {
  id: string;
  /** Tidspunkt i ms */
  date: number;
  /** Kropsvægt i kg */
  weight?: number;
  /** Fedtprocent */
  bodyFat?: number;
  /** Taljemål i cm */
  waist?: number;
}

/** Et løftemål, fx 100 kg × 1 i bænkpres (#197) */
export interface LiftGoal {
  id: string;
  exerciseId: string;
  /** Vægt i kg */
  weight: number;
  reps: number;
  /** Måldato (ms), valgfri */
  targetDate?: number;
  createdAt: number;
  /** Hvornår målet blev nået (afslutningstidspunktet for træningen) */
  achievedAt?: number;
  /** Hvornår målet sidst blev ændret (til fletning mellem enheder) */
  updatedAt?: number;
}

/** Farvetema (#293) */
export type Theme = 'dark' | 'light' | 'system';

/** Vægtenhed (#344). Data gemmes altid i kg – enheden ændrer kun visning og indtastning. */
export type WeightUnit = 'kg' | 'lb';

/** Intervaltimer til finishers (#329) */
export type IntervalMode = 'emom' | 'tabata' | 'amrap';

/**
 * Indstillinger for en finisher. Alle felter findes altid (efter `cleanIntervalConfig`), men bruges efter tilstand:
 * EMOM: `minutes` + `workSeconds` (arbejde pr. minut, 60 = hele minuttet). Tabata: `workSeconds`, `restSeconds`, `rounds`.
 * AMRAP: `minutes`.
 */
export interface IntervalConfig {
  mode: IntervalMode;
  minutes: number;
  workSeconds: number;
  restSeconds: number;
  rounds: number;
}

/** En gemt finisher på en træning (#331) */
export interface Finisher {
  id: string;
  /** Det, der faktisk blev lavet (en stoppet EMOM på 4 af 10 min gemmes som "EMOM 4 min") */
  config: IntervalConfig;
  /** AMRAP: antal runder (valgfrit) */
  rounds?: number;
  /** Tid brugt i sekunder */
  seconds: number;
  /** Hvornår den blev gemt (ms) */
  at: number;
}

/** En kørende intervaltimer (#330). Kun på denne enhed. */
export interface IntervalRun {
  config: IntervalConfig;
  startedAt: number;
}

/** En skjult "står stille"-påmindelse (#360). Den vises igen ved ny bedste e1RM eller 3 træninger mere. */
export interface StallDismissal {
  /** Bedste estimerede 1RM (kg), da påmindelsen blev skjult */
  best: number;
  /** Antal træninger med øvelsen, da påmindelsen blev skjult */
  sessions: number;
}

/** Et træningssted (#502), fx "Hjemme" med 15 kg stang og få skiver */
export interface Gym {
  id: string;
  name: string;
  /** Stangvægt i kg */
  barWeight: number;
  /** Skivestørrelser (kg), tungeste først */
  plates: number[];
  /** Udstyr, stedet ikke har */
  missingEquipment: Equipment[];
}

/** En indtastning i 1RM-beregneren (#547): vægt i kg × reps */
export interface OneRmCalcInput {
  weight: number;
  reps: number;
}

/** Formel til DOTS-styrkescoren (#603) */
export type StrengthFormula = 'male' | 'female';

/** Skala for anstrengelse (#677): RPE 6–10 eller RIR 0–4+ */
export type EffortScale = 'rpe' | 'rir';

export interface AppState {
  version: 1;
  exercises: Exercise[];
  templates: Template[];
  history: Workout[];
  active: Workout | null;
  /** Kladde af en afsluttet træning, der rettes i (#87). Kun på denne enhed – rører aldrig `active`. */
  editing: Workout | null;
  /** Træningen, der lige er afsluttet – dens opsummering vises (#142). Kun på denne enhed og nulstilles ved genindlæsning. */
  lastFinishedId?: string | null;
  rest: RestTimer | null;
  /** Kørende intervaltimer (#330) – kun på denne enhed, ligesom pausetimeren */
  interval?: IntervalRun | null;
  /** Senest brugte intervaltimer-indstillinger (#330) */
  intervalConfig?: IntervalConfig;
  restSeconds: number;
  /** Stangvægt i kg til pladeberegner og opvarmning */
  barWeight: number;
  /** Skivestørrelser man har adgang til (kg) */
  plates: number[];
  /** Træningssteder med egen stang, skiver og manglende udstyr (#502). Mangler i gamle data. */
  gyms?: Gym[];
  /** Skabelonmapper i den gemte rækkefølge (#517). "Arkiv" er ikke med – den ligger altid sidst. */
  templateFolders?: string[];
  /** Sammenfoldede mapper på startskærmen (#518) – kun på denne enhed. Mangler = kun "Arkiv" er foldet sammen. */
  collapsedFolders?: string[];
  /** Det valgte træningssted (#502). `barWeight`/`plates` ovenfor er altid dets stang og skiver. */
  activeGymId?: string;
  /** Stangvægt i lb, når enheden er lb (#347). Kg-indstillingen ovenfor røres ikke. */
  barWeightLb: number;
  /** Skivestørrelser i lb, når enheden er lb (#347) */
  platesLb: number[];
  /** Kropsmål, nyeste først */
  bodyLog: BodyMeasurement[];
  /** Mål for antal træninger pr. uge (til stime) */
  weeklyGoal: number;
  /** Vis forslag til næste vægt under træningen */
  showHints: boolean;
  /** Bip, når pausen er slut */
  restSound: boolean;
  /** Vibration, når pausen er ved at være / er slut */
  restVibrate: boolean;
  /** Besked på låseskærmen, når pausen er slut (#883). Slået fra som standard; mangler i gamle data. Kun på denne enhed. */
  restNotify?: boolean;
  /** Papirkurv (#658): slettede træninger, skabeloner og kropsmål i 30 dage, nyeste først. Mangler i gamle data. */
  trash?: TrashItem[];
  /** Hold skærmen tændt, mens en træning er i gang (#154) */
  keepAwake: boolean;
  /** Vis RPE-feltet i træningen (#237). Loggede RPE-værdier beholdes, når det er slået fra. */
  showRpe: boolean;
  /** Skala for hvor hårdt et sæt var (#677): 'rpe' (standard) eller 'rir' (reps i reserve). Sæt gemmer altid RPE. Mangler i gamle data. */
  effortScale?: EffortScale;
  /** Vægtenhed (#344): 'kg' (standard) eller 'lb'. Loggen gemmes altid i kg. */
  unit: WeightUnit;
  /** "ca. 15 min tilbage" i den aktive træning (#281) */
  showTimeLeft: boolean;
  /** Farvetema (#293): mørk (standard), lys eller følg telefonen. Gælder kun denne enhed. */
  theme: Theme;
  /** Stor tekst (#295): større felter og knapper i træningen. Gælder kun denne enhed. */
  largeText: boolean;
  /** Hop til næste sæt (#389): rul til og fremhæv det næste ufærdige sæt efter et kryds. Gælder kun denne enhed. */
  autoJump: boolean;
  /** "−"/"+" ved vægtfeltet i træningen (#439). Slået til som standard. */
  weightButtons: boolean;
  /** Den seneste måned ("2026-10"), hvis opsummering brugeren har lukket i Historik (#168). null = ingen. */
  recapDismissed: string | null;
  /** År, hvis "Dit træningsår"-kort brugeren har skjult i Historik (#309) */
  yearReviewHidden: number[];
  /** Skjulte "står stille"-påmindelser (#360): øvelses-id → bedste e1RM og antal træninger, da den blev skjult */
  stallDismissed: Record<string, StallDismissal>;
  /** Favoritøvelser (øvelses-id'er) – vises øverst i øvelsesvælgeren (#190) */
  favorites: string[];
  /** Nøgleløft fastgjort på forsiden (#683), højst 3, i rækkefølge. Mangler i gamle data. */
  keyLifts?: string[];
  /** Øvelser, brugeren bevidst har droppet (#450) – vises ikke som "Ikke trænet længe". Tom i gamle data. */
  droppedExercises: string[];
  /** Par af øvelser, brugeren har sagt er "to forskellige" (#583) – nøgler fra `duplicatePairKey`. Mangler i gamle data. */
  notDuplicates?: string[];
  /** "Skjul" på "Du har ikke lavet …"-kortet (#452): øvelses-id → skjult indtil dette tidspunkt. Kun på denne enhed. */
  forgottenSnoozed: Record<string, number>;
  /** "Skjul" på "På denne dag"-kortet (#672): id for den skjulte træning. null = intet skjult. Mangler i gamle data. */
  onThisDayHidden?: string | null;
  /** Kropsvægt (kg) fra Profil – bruges til kropsvægtsøvelser, når der ikke er et kropsmål (#206). null = ikke angivet. */
  bodyWeight: number | null;
  /** Målvægt i kg (#458). null = intet mål. */
  targetWeight: number | null;
  /** Sidste vægt × reps i 1RM-beregneren (#547), så den er udfyldt næste gang. Mangler i data fra før. */
  calcInput?: OneRmCalcInput | null;
  /** DOTS-formel til styrkescoren (#603). Mangler/null = ikke valgt endnu. */
  strengthFormula?: StrengthFormula | null;
  /** Sidst valgte tid og muskler i "Lav en træning" (#597). Mangler i data fra før. */
  quickPrefs?: { minutes: number; muscles: Muscle[] } | null;
  /** Ugentligt mål for arbejdssæt pr. muskelgruppe (#300). null = slået fra for den muskel. */
  setTargets: Record<Muscle, number | null>;
  /** Planlagte træningsdage (#322): 0 = mandag … 6 = søndag. Tom = ingen ugeplan. */
  trainingDays: number[];
  /** Løftemål (#197) */
  goals: LiftGoal[];
  /** Pauser – ferie, sygdom – der ikke bryder stimen (#430) */
  breaks: TrainingBreak[];
  /** Andre aktiviteter (#804), nyeste først. Mangler i gamle data. */
  activities?: Activity[];
  /** Tæl andre aktiviteter med i ugemål og stime (#804). Slået fra som standard. */
  activitiesCount?: boolean;
  /** Udfordringer (#540), fx "12 træninger på 30 dage". Mangler i gamle data. */
  challenges?: Challenge[];
  /** Skader/skånede øvelser og kropsdele (#812). Mangler i gamle data. */
  injuries?: Injury[];
  /** Program: skabelon-id'er i rækkefølge (tom = intet program, #106) */
  program: string[];
  /** Antal "Spring over" siden den seneste træning i programmet (`after` = den træning, null = ingen endnu) */
  programSkip: { after: string | null; n: number };
  /** Hvornår der sidst blev taget en JSON-backup (#403). null = aldrig. Kun på denne enhed. */
  lastBackupAt: number | null;
  /** "Ikke nu" på backup-påmindelsen (#403): skjult indtil dette tidspunkt. null = ikke udsat. */
  backupSnoozeUntil: number | null;
  /** "Nej tak" til kortet "Kom i gang med et færdigt program" (#425). Kun på denne enhed. */
  starterCardDismissed: boolean;
  /** "Installér Løft"-kortet (#510): "Ikke nu" og de dage, appen er åbnet. Kun på denne enhed. Mangler i gamle data. */
  installPrompt: InstallPrompt;
  /** Import fra anden app (#473): navn i den importerede fil → Løfts øvelses-id. Huskes til næste import. Tom i gamle data. */
  importMatches: Record<string, string>;
  /** Hvornår indstillingerne sidst blev ændret (0 = aldrig). Den nyeste ændring vinder ved fletning. */
  settingsAt: number;
  /** Slettede træninger, skabeloner, øvelser og kropsmål: id → tidspunkt. Så de forbliver slettede på alle enheder. */
  deleted: Record<string, number>;
}

/** Hvad der tæller i en udfordring (#540): træninger, kg løftet, reps af én øvelse eller uger i træk */
export type ChallengeKind = 'workouts' | 'volume' | 'reps' | 'weeks';

/** En udfordring med et mål og en frist (#540) */
/** Kropsdele, der kan skånes (#812) */
export const INJURY_AREAS = ['Knæ', 'Skulder', 'Lænd', 'Albue', 'Håndled', 'Hofte'] as const;
export type InjuryArea = (typeof INJURY_AREAS)[number];

/** En skade (#812): enten én øvelse eller en kropsdel skånes fra `startAt` til `endAt` (mangler = indtil videre) */
export interface Injury {
  id: string;
  /** Den skånede øvelse – eller */
  exerciseId?: string;
  /** den skånede kropsdel */
  area?: InjuryArea;
  note?: string;
  startAt: number;
  endAt?: number;
  /** Hvornår skaden sidst blev ændret (til fletning mellem enheder) */
  updatedAt?: number;
}

export interface Challenge {
  id: string;
  kind: ChallengeKind;
  /** Målet: antal træninger, kg (volume), reps eller uger i træk */
  target: number;
  /** Midnat (lokal tid) for første dag */
  startAt: number;
  /** Længde i dage */
  days: number;
  /** Øvelsen for en reps-udfordring */
  exerciseId?: string;
  /** Navnet fra en indbygget udfordring, fx "50 tons på en måned" */
  name?: string;
  /** Hvornår målet blev nået (afslutningstidspunktet for træningen) */
  completedAt?: number;
  /** Hvornår udfordringen blev stoppet */
  cancelledAt?: number;
  /** Hvornår udfordringen sidst blev ændret (til fletning mellem enheder) */
  updatedAt?: number;
}

/** "Installér Løft"-kortet (#510) */
export interface InstallPrompt {
  /** Seneste "Ikke nu" (null = aldrig) */
  dismissedAt: number | null;
  /** Antal gange "Ikke nu" er trykket (efter 2 vises kortet aldrig igen) */
  asks: number;
  /** Op til 2 forskellige dage (midnat), appen er åbnet */
  openDays: number[];
}

/** Slags anden aktivitet (#804) */
export type ActivityKind = 'løb' | 'gåtur' | 'cykling' | 'svømning' | 'fodbold' | 'yoga' | 'andet';

/** En anden aktivitet (#804), fx en løbetur. Tæller aldrig i løftevolumen, rekorder eller styrketal. */
export interface Activity {
  id: string;
  kind: ActivityKind;
  /** Starttidspunkt */
  startedAt: number;
  /** Varighed i hele minutter (1–1440) */
  minutes: number;
  note?: string;
  /** Hvornår aktiviteten sidst blev ændret (til fletning mellem enheder) */
  updatedAt?: number;
}

/** Slags pause i træningen (#430) */
export type BreakKind = 'ferie' | 'syg' | 'pause';

/** En pause (ferie, sygdom …), der ikke bryder stimen (#430). `from`/`to` = midnat (lokal tid) for første og sidste dag. */
export interface TrainingBreak {
  id: string;
  from: number;
  to: number;
  kind: BreakKind;
  /** Hvornår pausen sidst blev ændret (til fletning mellem enheder) */
  updatedAt?: number;
}

/** En træning i et færdigt program (#423) */
export interface StarterWorkout {
  name: string;
  exercises: TemplateExercise[];
}

/** Et indbygget, færdigt program (#423) */
export interface StarterProgram {
  id: string;
  name: string;
  description: string;
  daysPerWeek: number;
  workouts: StarterWorkout[];
}
