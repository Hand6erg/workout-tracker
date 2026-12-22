/**
 * The extended built-in exercise library (#1102). Static data – only the plain `Exercise` fields end up in the
 * user's state; names for search/import, helper muscles, injury areas, pattern and cues are looked up by id.
 *
 * Ids are saved in the user's history: never change or reuse one.
 */
import type { Equipment, Exercise, ExerciseKind, InjuryArea, MovementPattern, Muscle } from './types';

export interface LibraryInfo {
  /** Engelske navne til søgning og import, det mest almindelige først */
  english: string[];
  nicknames: string[];
  secondary: Muscle[];
  /** Kropsdele, øvelsen belaster (skadetilstand) */
  areas: InjuryArea[];
  cues: string[];
  /** Mangler = standard ud fra muskelgruppen */
  pattern?: MovementPattern;
}

interface RowOptions {
  kind?: ExerciseKind;
  unilateral?: true;
  pattern?: MovementPattern;
  /** Danske kælenavne, adskilt af "|" */
  nick?: string;
}

/** [id, navn, engelske navne "|", hjælpemuskler " ", belastede kropsdele " ", tips "|", evt. andet] */
type Row = [string, string, string, string, string, string, RowOptions?];

const ONE_SIDE: RowOptions = { unilateral: true };

const GROUPS: [Muscle, Equipment, Row[]][] = [
  /* ---------- Bryst ---------- */
  ['Bryst', 'Stang', [
    ['incline-bench', 'Skrå bænkpres med stang', 'incline barbell bench press|incline barbell press', 'Arme Skuldre', 'Skulder Håndled', 'Bænken i 30–45 grader|Stangen ned til øvre bryst|Skulderblade samlet og nede|Undgå at løfte ballerne fra bænken'],
    ['decline-bench', 'Negativ bænkpres', 'decline barbell bench press|decline bench press', 'Arme Skuldre', 'Skulder Håndled', 'Fødderne låst godt fast|Stangen ned til nederste bryst|Pres lige op|Undgå at studse på brystet'],
    ['close-grip-bench', 'Bænkpres med smalt greb', 'close grip bench press|narrow grip bench press', 'Arme Skuldre', 'Skulder Albue Håndled', 'Hænderne i skulderbredde|Albuerne tæt ind til kroppen|Stræk armene helt ud|Undgå at gribe for smalt'],
    ['floor-press', 'Gulvpres med stang', 'barbell floor press|floor press', 'Arme Skuldre', 'Skulder Håndled', 'Lig på gulvet med bøjede knæ|Overarmene let mod gulvet|Hold en kort pause i bunden|Undgå at støde albuerne i gulvet'],
    ['spoto-press', 'Bænkpres med pause over brystet', 'spoto press', 'Arme Skuldre', 'Skulder Håndled', 'Stop stangen lige over brystet|Hold stille et sekund|Pres eksplosivt op|Undgå at miste spændingen'],
  ]],
  ['Bryst', 'Håndvægt', [
    ['db-bench', 'Bænkpres med håndvægte', 'dumbbell bench press|db bench press|dumbbell press', 'Arme Skuldre', 'Skulder Håndled', 'Skulderblade samlet og nede|Sænk til siden af brystet|Pres op og let ind mod midten|Undgå at slå vægtene sammen'],
    ['db-decline', 'Negativ bænkpres med håndvægte', 'decline dumbbell bench press|decline dumbbell press', 'Arme Skuldre', 'Skulder Håndled', 'Fødderne låst godt fast|Sænk til nederste bryst|Pres lige op|Undgå at tabe kontrollen i bunden'],
    ['db-floor-press', 'Gulvpres med håndvægte', 'dumbbell floor press', 'Arme Skuldre', 'Skulder Håndled', 'Lig på gulvet med bøjede knæ|Albuerne i 45 grader|Kort pause i bunden|Undgå at støde albuerne i gulvet'],
    ['db-fly', 'Flyes med håndvægte', 'dumbbell fly|dumbbell flyes|flat dumbbell fly', 'Skuldre', 'Skulder', 'Let bøjede albuer hele vejen|Åbn armene i en stor bue|Stop i skulderhøjde|Undgå for tunge vægte'],
    ['incline-db-fly', 'Skrå flyes med håndvægte', 'incline dumbbell fly|incline dumbbell flyes', 'Skuldre', 'Skulder', 'Bænken i ca. 30 grader|Let bøjede albuer hele vejen|Mærk strækket i øvre bryst|Undgå at gøre det til et pres'],
    ['squeeze-press', 'Bænkpres med samlede håndvægte', 'squeeze press|hex press|crush press', 'Arme Skuldre', 'Skulder Håndled', 'Pres håndvægtene mod hinanden|Hold presset hele vejen|Rolig vej ned|Undgå at vægtene skilles'],
    ['db-pullover', 'Pullover med håndvægt', 'dumbbell pullover|pullover', 'Ryg Arme', 'Skulder', 'Hold om den ene vægtskive|Sænk vægten bag hovedet|Let bøjede albuer|Undgå at svaje i lænden'],
  ]],
  ['Bryst', 'Kabel', [
    ['low-cable-fly', 'Kabel flyes nedefra', 'low cable fly|low to high cable fly|low cable crossover', 'Skuldre', 'Skulder', 'Kablerne i bunden|Før hænderne op foran brystet|Klem øverst i brystet|Undgå at bøje albuerne mere undervejs'],
    ['high-cable-fly', 'Kabel flyes oppefra', 'high cable fly|high to low cable fly|high cable crossover', 'Skuldre', 'Skulder', 'Kablerne over skulderhøjde|Før hænderne ned foran hoften|Klem i bunden|Undgå at læne dig for langt frem'],
    ['cable-chest-press', 'Brystpres i kabel', 'cable chest press|standing cable press|cable bench press', 'Arme Skuldre', 'Skulder', 'Stå i skridtstilling|Pres frem i brysthøjde|Spænd maven|Undgå at rotere kroppen'],
    ['single-cable-fly', 'Enarms kabel flyes', 'single arm cable fly|one arm cable fly', 'Skuldre Mave', 'Skulder', 'Stå stabilt med spændt mave|Før hånden over mod midten|Rolig vej tilbage|Undgå at dreje overkroppen', ONE_SIDE],
  ]],
  ['Bryst', 'Maskine', [
    ['chest-press-machine', 'Brystpres i maskine', 'machine chest press|chest press|seated chest press', 'Arme Skuldre', 'Skulder', 'Håndtagene ud for midt på brystet|Ryggen mod puden|Pres helt frem|Undgå at skuldrene ruller frem'],
    ['incline-machine-press', 'Skrå brystpres i maskine', 'incline machine chest press|incline machine press|incline chest press', 'Arme Skuldre', 'Skulder', 'Håndtagene ud for øvre bryst|Skulderblade mod puden|Rolig vej tilbage|Undgå at løfte skuldrene'],
    ['pec-deck', 'Butterfly', 'pec deck|machine fly|chest fly machine|butterfly machine', 'Skuldre', 'Skulder', 'Håndtagene i brysthøjde|Klem brystet sammen foran|Rolig vej tilbage|Undgå at gå for langt bagud'],
    ['smith-bench', 'Bænkpres i smithmaskine', 'smith machine bench press|bench press smith machine', 'Arme Skuldre', 'Skulder Håndled', 'Bænken lige under stangen|Ned til midt på brystet|Drej krogene fri før start|Undgå at glemme sikkerhedsstoppene'],
    ['smith-incline', 'Skrå bænkpres i smithmaskine', 'smith machine incline bench press|incline bench press smith machine', 'Arme Skuldre', 'Skulder Håndled', 'Bænken i ca. 30 grader|Stangen ned til øvre bryst|Skulderblade samlet|Undgå at albuerne flader helt ud'],
    ['assisted-dips', 'Dips med hjælp', 'assisted dip|assisted dips|machine dip', 'Arme Skuldre', 'Skulder Albue Håndled', 'Knæene på puden|Skuldrene nede|Ned til ca. 90° i albuen|Undgå at falde hurtigt ned'],
  ]],
  ['Bryst', 'Kropsvægt', [
    ['push-up', 'Armbøjninger', 'push up|push ups|press up', 'Arme Skuldre Mave', 'Skulder Håndled', 'Kroppen i en lige linje|Hænderne lidt bredere end skuldrene|Brystet næsten ned i gulvet|Undgå at hoften hænger'],
    ['incline-push-up', 'Skrå armbøjninger', 'incline push up|elevated push up', 'Arme Skuldre', 'Skulder Håndled', 'Hænderne på en bænk|Kroppen i en lige linje|Brystet ned til kanten|Undgå at hoften hænger'],
    ['decline-push-up', 'Armbøjninger med fødderne oppe', 'decline push up|feet elevated push up', 'Arme Skuldre Mave', 'Skulder Håndled', 'Fødderne på en bænk|Spænd mave og baller|Brystet næsten ned i gulvet|Undgå at svaje i lænden'],
  ]],

  /* ---------- Ryg ---------- */
  ['Ryg', 'Stang', [
    ['sumo-deadlift', 'Sumo dødløft', 'sumo deadlift|barbell sumo deadlift', 'Ben', 'Lænd Hofte', 'Bred stand, tæerne udad|Hænderne inden for knæene|Skub knæene ud over tæerne|Undgå at hoften skyder op først', { pattern: 'legs' }],
    ['trap-bar-deadlift', 'Dødløft med trapbar', 'trap bar deadlift|hex bar deadlift', 'Ben', 'Lænd Hofte Knæ', 'Stå midt i stangen|Brystet frem, ryggen neutral|Skub gulvet væk|Undgå at runde lænden', { pattern: 'legs' }],
    ['rack-pull', 'Rack pull', 'rack pull|block pull|partial deadlift', 'Ben Arme', 'Lænd Hofte', 'Stangen lige under eller over knæ|Skuldrene over stangen|Stræk hoften helt|Undgå at læne dig bagover i toppen', { pattern: 'legs' }],
    ['deficit-deadlift', 'Dødløft fra forhøjning', 'deficit deadlift', 'Ben', 'Lænd Hofte Knæ', 'Stå på en lav, stabil klods|Stangen tæt på skinnebenene|Ryggen neutral|Undgå for høj forhøjning', { pattern: 'legs' }],
    ['pendlay-row', 'Pendlay row', 'pendlay row|dead stop row', 'Arme', 'Lænd', 'Overkroppen næsten vandret|Stangen starter på gulvet hver gang|Træk eksplosivt mod brystet|Undgå at rejse overkroppen'],
    ['underhand-row', 'Roning med underhåndsgreb', 'underhand barbell row|reverse grip barbell row|yates row', 'Arme', 'Lænd Albue', 'Håndfladerne peger fremad|Træk mod navlen|Albuerne tæt ind til kroppen|Undgå at rykke med overkroppen'],
    ['t-bar-row', 'T-bar roning', 't bar row|landmine row', 'Arme', 'Lænd', 'Hofteknæk med lige ryg|Træk håndtaget mod brystet|Klem skulderbladene sammen|Undgå at runde ryggen'],
    ['seal-row', 'Seal row', 'seal row|barbell bench pull', 'Arme', '', 'Lig fladt på en høj bænk|Træk stangen op under bænken|Hold brystet mod bænken|Undgå at sparke med benene'],
    ['meadows-row', 'Meadows row', 'meadows row', 'Arme', 'Lænd', 'Stå på tværs af stangens ende|Støt underarmen på låret|Træk albuen op og tilbage|Undgå at dreje overkroppen', ONE_SIDE],
    ['good-morning', 'Good morning', 'good morning|barbell good morning', 'Ben', 'Lænd Hofte', 'Stangen på øvre ryg|Skub hoften bagud|Bløde knæ, lige ryg|Undgå at starte for tungt', { pattern: 'legs' }],
  ]],
  ['Ryg', 'Håndvægt', [
    ['db-row', 'Enarms roning med håndvægt', 'one arm dumbbell row|dumbbell row|single arm dumbbell row', 'Arme', 'Lænd', 'Støt hånd og knæ på bænken|Træk albuen op mod hoften|Ryggen lige|Undgå at dreje overkroppen', ONE_SIDE],
    ['db-bent-row', 'Foroverbøjet roning med håndvægte', 'bent over dumbbell row|bent over row dumbbell|two arm dumbbell row', 'Arme', 'Lænd', 'Hofteknæk med lige ryg|Træk albuerne bagud|Klem skulderbladene sammen|Undgå at rejse overkroppen'],
    ['chest-supported-row', 'Roning på skråbænk med håndvægte', 'chest supported dumbbell row|chest supported row|incline dumbbell row', 'Arme', '', 'Brystet mod en skråbænk|Lad armene hænge helt|Træk albuerne op og tilbage|Undgå at løfte brystet fra bænken'],
    ['renegade-row', 'Renegade row', 'renegade row|plank row', 'Mave Arme', 'Skulder Håndled', 'Planke med hænderne på vægtene|Bred fodstilling|Træk én vægt op ad gangen|Undgå at hoften vrider sig'],
    ['db-deadlift', 'Dødløft med håndvægte', 'dumbbell deadlift', 'Ben', 'Lænd Hofte', 'Vægtene tæt på benene|Ryggen neutral|Skub gulvet væk|Undgå at runde lænden', { pattern: 'legs' }],
  ]],
  ['Ryg', 'Kabel', [
    ['seated-cable-row', 'Siddende kabelroning', 'seated cable row|cable row|seated row|seated row cable', 'Arme', 'Lænd', 'Ret ryg og let bøjede knæ|Træk håndtaget mod navlen|Klem skulderbladene sammen|Undgå at vugge med overkroppen'],
    ['wide-cable-row', 'Siddende kabelroning med bredt greb', 'wide grip cable row|wide grip seated row', 'Arme Skuldre', 'Skulder', 'Bredt overhåndsgreb|Træk mod nederste bryst|Albuerne ud til siden|Undgå at trække skuldrene op'],
    ['single-cable-row', 'Enarms kabelroning', 'single arm cable row|one arm cable row', 'Arme', '', 'Stræk armen helt frem|Træk albuen tilbage langs siden|Hold skulderen nede|Undgå at dreje overkroppen', ONE_SIDE],
    ['close-pulldown', 'Lat pulldown med smalt greb', 'close grip lat pulldown|close grip pulldown|v bar pulldown', 'Arme', 'Skulder Albue', 'Smalt, neutralt greb|Brystet op mod håndtaget|Albuerne ned foran kroppen|Undgå at læne dig langt tilbage'],
    ['underhand-pulldown', 'Lat pulldown med underhåndsgreb', 'reverse grip lat pulldown|underhand lat pulldown|supinated pulldown', 'Arme', 'Skulder Albue', 'Håndfladerne mod dig selv|Træk ned til øvre bryst|Albuerne tæt på kroppen|Undgå at trække med armene alene'],
    ['single-pulldown', 'Enarms lat pulldown', 'single arm lat pulldown|one arm lat pulldown', 'Arme', 'Skulder', 'Stræk armen helt op|Træk albuen ned mod hoften|Mærk siden af ryggen|Undgå at læne dig til siden', ONE_SIDE],
    ['straight-arm-pulldown', 'Pulldown med strakte arme', 'straight arm pulldown|lat pushdown|straight arm lat pulldown', 'Arme', 'Skulder', 'Let foroverlænet|Næsten strakte arme hele vejen|Før stangen ned til lårene|Undgå at bøje albuerne'],
    ['cable-pullover', 'Kabel pullover', 'cable pullover|rope pullover', 'Arme', 'Skulder', 'Rebet over hovedhøjde|Før hænderne ned til hoften|Let bøjede albuer|Undgå at svaje i lænden'],
    ['high-cable-row', 'Høj kabelroning', 'high cable row|kneeling cable row', 'Arme Skuldre', 'Skulder', 'Kablet over hovedhøjde|Træk skråt ned mod brystet|Skuldrene væk fra ørerne|Undgå at læne dig bagover'],
  ]],
  ['Ryg', 'Maskine', [
    ['machine-row', 'Siddende roning i maskine', 'machine row|seated row machine|seated machine row', 'Arme', '', 'Brystet mod puden|Træk albuerne bagud|Hold kort i yderstillingen|Undgå at løfte brystet fra puden'],
    ['t-bar-machine', 'T-bar roning med bryststøtte', 'chest supported t bar row|machine t bar row', 'Arme', '', 'Brystet mod puden|Træk mod nederste bryst|Stræk armene helt ud|Undgå at rykke vægten op'],
    ['machine-pulldown', 'Lat pulldown i maskine', 'machine lat pulldown|plate loaded pulldown|machine pulldown', 'Arme', 'Skulder', 'Lårene godt fast under puden|Træk albuerne ned mod siden|Rolig vej op|Undgå at læne dig tilbage'],
    ['assisted-pullup', 'Pull-up med hjælp', 'assisted pull up|machine assisted pull up|band assisted pull up', 'Arme', 'Skulder Albue', 'Knæene på puden|Start fra strakte arme|Hagen over stangen|Undgå at falde hurtigt ned'],
    ['back-extension-machine', 'Rygstræk i maskine', 'machine back extension|lower back machine', 'Ben', 'Lænd', 'Puden mod øvre ryg|Stræk roligt bagud|Rolig vej frem|Undgå at overstrække lænden', { pattern: 'legs' }],
  ]],
  ['Ryg', 'Kropsvægt', [
    ['chin-up', 'Chin-up', 'chin up|chin ups|chinup', 'Arme', 'Skulder Albue', 'Håndfladerne mod dig selv|Start fra strakte arme|Hagen over stangen|Undgå at svinge med kroppen'],
    ['neutral-pullup', 'Pull-up med neutralt greb', 'neutral grip pull up|hammer grip pull up', 'Arme', 'Skulder Albue', 'Håndfladerne mod hinanden|Træk albuerne ned langs siden|Rolig vej ned|Undgå at svinge med kroppen'],
    ['inverted-row', 'Omvendt roning', 'inverted row|bodyweight row|australian pull up', 'Arme', '', 'Kroppen i en lige linje|Træk brystet op til stangen|Klem skulderbladene sammen|Undgå at hoften hænger'],
    ['back-extension', 'Rygstræk', 'back extension|hyperextension|45 degree back extension', 'Ben', 'Lænd', 'Puden lige under hoften|Bøj i hoften med lige ryg|Op til kroppen er lige|Undgå at overstrække i toppen', { pattern: 'legs' }],
    ['superman', 'Superman', 'superman|superman hold', 'Ben', 'Lænd', 'Lig på maven med strakte arme|Løft arme og ben samtidig|Kig ned i gulvet|Undgå at rykke dig op', { kind: 'time', pattern: 'core' }],
  ]],

  /* ---------- Ben ---------- */
  ['Ben', 'Stang', [
    ['front-squat', 'Front squat', 'front squat|barbell front squat', 'Mave', 'Knæ Hofte Håndled', 'Stangen hviler på forskuldrene|Albuerne højt|Overkroppen oprejst|Undgå at albuerne falder', { nick: 'frontbøj' }],
    ['box-squat', 'Box squat', 'box squat|barbell box squat', 'Mave', 'Knæ Lænd Hofte', 'Sæt dig bagud på kassen|Hold spændingen i bunden|Skub op gennem hælene|Undgå at dumpe ned på kassen'],
    ['pause-squat', 'Squat med pause', 'pause squat|paused squat', 'Mave', 'Knæ Lænd Hofte', 'Hold 2 sekunder i bunden|Behold spændingen i maven|Kør eksplosivt op|Undgå at slappe af i bunden'],
    ['low-bar-squat', 'Low bar squat', 'low bar squat|low bar back squat', 'Mave Ryg', 'Knæ Lænd Hofte Skulder', 'Stangen lavt på bagskuldrene|Let foroverlænet overkrop|Hoften bagud og ned|Undgå at stangen glider'],
    ['zercher-squat', 'Zercher squat', 'zercher squat', 'Mave Arme', 'Knæ Hofte Albue', 'Stangen i albuebøjningen|Hold stangen tæt ind til kroppen|Overkroppen oprejst|Undgå at runde øvre ryg'],
    ['overhead-squat', 'Overhead squat', 'overhead squat', 'Skuldre Mave', 'Knæ Hofte Skulder Håndled', 'Bredt greb, strakte arme|Stangen over midtfoden|Sæt dig lige ned|Undgå at stangen falder frem'],
    ['landmine-squat', 'Landmine squat', 'landmine squat', 'Mave', 'Knæ Hofte', 'Hold stangenden ved brystet|Albuerne ind mellem knæene|Overkroppen oprejst|Undgå at hælene letter'],
    ['hip-thrust', 'Hip thrust', 'hip thrust|barbell hip thrust', 'Mave', 'Hofte', 'Øvre ryg mod bænken|Stangen over hoften med pude|Klem ballerne i toppen|Undgå at svaje i lænden', { nick: 'hofteløft' }],
    ['barbell-glute-bridge', 'Glute bridge med stang', 'barbell glute bridge', 'Mave', 'Hofte', 'Lig på gulvet med bøjede knæ|Pres gennem hælene|Hold et sekund i toppen|Undgå at svaje i lænden'],
    ['stiff-leg-deadlift', 'Dødløft med strakte ben', 'stiff leg deadlift|straight leg deadlift|stiff legged deadlift', 'Ryg', 'Lænd Hofte', 'Næsten strakte knæ|Bøj i hoften med lige ryg|Mærk strækket bag i lårene|Undgå at runde ryggen'],
    ['barbell-lunge', 'Lunges med stang', 'barbell lunge|barbell lunges', 'Mave', 'Knæ Hofte', 'Stangen på øvre ryg|Langt, stabilt skridt|Bagerste knæ næsten i gulvet|Undgå at knæet falder indad', ONE_SIDE],
    ['barbell-split-squat', 'Split squat med stang', 'barbell split squat', 'Mave', 'Knæ Hofte', 'Fødderne på hver sit spor|Sænk dig lige ned|Vægten på forreste hæl|Undgå at læne dig fremover', ONE_SIDE],
    ['barbell-step-up', 'Step-up med stang', 'barbell step up', 'Mave', 'Knæ Hofte', 'Hele foden på kassen|Skub fra med øverste ben|Rolig vej ned|Undgå at sætte af med nederste ben', ONE_SIDE],
    ['barbell-calf-raise', 'Lægløft med stang', 'barbell calf raise|standing barbell calf raise', '', '', 'Forfoden på en klods|Fuldt stræk i bunden|Hold toppen et sekund|Undgå at bøje i knæene'],
    ['power-clean', 'Power clean', 'power clean|clean', 'Ryg Skuldre', 'Lænd Hofte Knæ Håndled', 'Start som i et dødløft|Stræk hoften eksplosivt|Grib stangen på skuldrene|Undgå at trække med armene for tidligt', { nick: 'frivending' }],
    ['clean-and-jerk', 'Clean and jerk', 'clean and jerk', 'Ryg Skuldre Arme', 'Lænd Hofte Knæ Skulder Håndled', 'Stangen tæt på kroppen|Grib på skuldrene og rejs dig|Stød stangen op over hovedet|Undgå at presse med bløde arme'],
    ['snatch', 'Snatch', 'snatch|barbell snatch', 'Ryg Skuldre', 'Lænd Hofte Knæ Skulder Håndled', 'Bredt greb|Stræk hoften eksplosivt|Grib med strakte arme over hovedet|Undgå at stangen svinger udad'],
  ]],
  ['Ben', 'Håndvægt', [
    ['goblet-squat', 'Goblet squat', 'goblet squat|kettlebell goblet squat', 'Mave', 'Knæ Hofte', 'Hold vægten tæt ved brystet|Albuerne ind mellem knæene|Overkroppen oprejst|Undgå at hælene letter'],
    ['db-squat', 'Squat med håndvægte', 'dumbbell squat', 'Mave', 'Knæ Hofte', 'Vægtene langs siden|Knæene følger tæerne|Sæt dig ned og lidt bagud|Undgå at runde ryggen'],
    ['bulgarian-split-squat', 'Bulgarsk split squat', 'bulgarian split squat|rear foot elevated split squat|bulgarian split squat dumbbell', 'Mave', 'Knæ Hofte', 'Bagerste fod på en bænk|Sænk dig lige ned|Vægten på forreste hæl|Undgå at stå for tæt på bænken', ONE_SIDE],
    ['db-split-squat', 'Split squat med håndvægte', 'dumbbell split squat|split squat', 'Mave', 'Knæ Hofte', 'Fast skridtstilling|Bagerste knæ mod gulvet|Overkroppen oprejst|Undgå at knæet falder indad', ONE_SIDE],
    ['reverse-lunge', 'Baglæns lunges', 'reverse lunge|dumbbell reverse lunge', 'Mave', 'Knæ Hofte', 'Træd et langt skridt bagud|Vægten på forreste hæl|Skub dig op igen|Undgå at læne dig fremover', ONE_SIDE],
    ['walking-lunge', 'Gående lunges', 'walking lunge|walking lunges|dumbbell walking lunge', 'Mave', 'Knæ Hofte', 'Lange, rolige skridt|Bagerste knæ næsten i gulvet|Overkroppen oprejst|Undgå at vakle – find balancen først', ONE_SIDE],
    ['side-lunge', 'Sidelæns lunges', 'side lunge|lateral lunge|dumbbell lateral lunge', '', 'Knæ Hofte', 'Træd langt ud til siden|Hoften bagud, andet ben strakt|Skub tilbage til midten|Undgå at hælen letter', ONE_SIDE],
    ['step-up', 'Step-up med håndvægte', 'step up|dumbbell step up|step ups', 'Mave', 'Knæ Hofte', 'Hele foden på kassen|Skub fra med øverste ben|Rolig vej ned|Undgå at sætte af med nederste ben', ONE_SIDE],
    ['db-rdl', 'Rumænsk dødløft med håndvægte', 'dumbbell romanian deadlift|db rdl', 'Ryg', 'Lænd Hofte', 'Vægtene glider ned langs lårene|Skub hoften bagud|Bløde knæ, lige ryg|Undgå at gå længere ned end ryggen kan'],
    ['single-leg-rdl', 'Etbens rumænsk dødløft', 'single leg romanian deadlift|single leg deadlift|one leg rdl', 'Ryg Mave', 'Lænd Hofte', 'Let bøjet standben|Bagerste ben og krop i én linje|Hoften lige mod gulvet|Undgå at dreje hoften op', ONE_SIDE],
    ['db-hip-thrust', 'Hip thrust med håndvægt', 'dumbbell hip thrust', 'Mave', 'Hofte', 'Øvre ryg mod bænken|Hold vægten over hoften|Klem ballerne i toppen|Undgå at svaje i lænden'],
    ['sumo-db-squat', 'Sumo squat med håndvægt', 'dumbbell sumo squat|sumo squat|plie squat', 'Mave', 'Knæ Hofte', 'Bred stand, tæerne udad|Vægten hænger mellem benene|Knæene ud over tæerne|Undgå at læne dig frem'],
    ['db-calf-raise', 'Lægløft med håndvægte', 'dumbbell calf raise|standing calf raise dumbbell', '', '', 'Forfoden på en klods|Helt ned i strækket|Pres op på storetåen|Undgå at hoppe i bunden'],
    ['kb-swing', 'Kettlebell swing', 'kettlebell swing|kb swing|russian kettlebell swing', 'Ryg Mave', 'Lænd Hofte', 'Bevægelsen kommer fra hoften|Lige ryg hele vejen|Spænd ballerne i toppen|Undgå at løfte med armene'],
    ['db-snatch', 'Snatch med håndvægt', 'dumbbell snatch|single arm dumbbell snatch', 'Skuldre Ryg', 'Lænd Hofte Skulder', 'Vægten mellem fødderne|Stræk hoften eksplosivt|Lås armen over hovedet|Undgå at runde ryggen', ONE_SIDE],
    ['db-thruster', 'Thruster med håndvægte', 'dumbbell thruster|thruster', 'Skuldre Arme Mave', 'Knæ Hofte Skulder', 'Vægtene på skuldrene|Dyb squat, brystet op|Brug farten til at presse op|Undgå at holde vejret hele vejen'],
  ]],
  ['Ben', 'Kabel', [
    ['cable-pull-through', 'Cable pull-through', 'cable pull through|pull through', 'Ryg', 'Lænd Hofte', 'Rebet mellem benene|Skub hoften bagud|Klem ballerne i toppen|Undgå at trække med armene'],
    ['cable-kickback', 'Glute kickback i kabel', 'cable glute kickback|glute kickback', '', 'Hofte', 'Rem om anklen|Før benet bagud fra hoften|Hold kort i toppen|Undgå at svaje i lænden', ONE_SIDE],
    ['cable-hip-abduction', 'Benløft til siden i kabel', 'cable hip abduction|standing cable hip abduction', '', 'Hofte', 'Rem om det yderste ben|Før benet ud til siden|Stå helt rank|Undgå at læne overkroppen væk', ONE_SIDE],
    ['cable-hip-adduction', 'Benføring indad i kabel', 'cable hip adduction|standing cable hip adduction', '', 'Hofte', 'Rem om det inderste ben|Før benet ind foran standbenet|Rolig vej ud|Undgå at dreje hoften', ONE_SIDE],
    ['cable-rdl', 'Rumænsk dødløft i kabel', 'cable romanian deadlift|cable deadlift', 'Ryg', 'Lænd Hofte', 'Kablet i bunden|Skub hoften bagud|Lige ryg hele vejen|Undgå at bøje for meget i knæene'],
    ['cable-squat', 'Squat i kabel', 'cable squat|cable goblet squat', 'Mave', 'Knæ Hofte', 'Hold håndtaget ved brystet|Sæt dig ned mellem hælene|Overkroppen oprejst|Undgå at blive trukket fremover'],
  ]],
  ['Ben', 'Maskine', [
    ['hack-squat', 'Hack squat', 'hack squat|hack squat machine|machine hack squat', '', 'Knæ Hofte', 'Ryg og hofte mod puden|Knæene følger tæerne|Dybt og kontrolleret ned|Undgå at låse knæene hårdt'],
    ['pendulum-squat', 'Pendulum squat', 'pendulum squat', '', 'Knæ Hofte', 'Ryggen mod puden|Dybt ned med kontrol|Pres gennem hele foden|Undgå at hælene letter'],
    ['belt-squat', 'Belt squat', 'belt squat', '', 'Knæ Hofte', 'Bæltet lavt om hoften|Overkroppen oprejst|Knæene følger tæerne|Undgå at trække med armene'],
    ['smith-squat', 'Squat i smithmaskine', 'smith machine squat|squat smith machine', 'Mave', 'Knæ Hofte Lænd', 'Fødderne lidt foran stangen|Sæt dig lige ned|Drej krogene fri før start|Undgå at glemme sikkerhedsstoppene'],
    ['smith-split-squat', 'Split squat i smithmaskine', 'smith machine split squat|smith machine lunge', '', 'Knæ Hofte', 'Forreste fod under stangen|Sænk dig lige ned|Vægten på forreste hæl|Undgå at knæet falder indad', ONE_SIDE],
    ['single-leg-press', 'Etbens benpres', 'single leg press|one leg press', '', 'Knæ Hofte', 'Foden midt på pladen|Knæet følger tæerne|Hoften bliver på sædet|Undgå at låse knæet helt', ONE_SIDE],
    ['seated-leg-curl', 'Siddende leg curl', 'seated leg curl|seated hamstring curl', '', 'Knæ', 'Knæet ud for maskinens akse|Lårene spændt godt fast|Bøj helt ned og hold kort|Undgå at slippe vægten tilbage'],
    ['standing-leg-curl', 'Stående leg curl', 'standing leg curl|single leg curl', '', 'Knæ', 'Støt overkroppen|Før hælen op mod ballen|Rolig vej ned|Undgå at hoften følger med', ONE_SIDE],
    ['hip-abduction', 'Hofteabduktion i maskine', 'hip abduction|hip abductor|hip abduction machine|hip abductor machine', '', 'Hofte', 'Ryggen mod puden|Pres knæene ud til siden|Hold kort yderst|Undgå at lade vægten smække ind'],
    ['hip-adduction', 'Hofteadduktion i maskine', 'hip adduction|hip adductor|hip adduction machine|hip adductor machine', '', 'Hofte', 'Start med et let stræk|Klem knæene sammen|Rolig vej ud|Undgå at starte for bredt', { nick: 'inderlår' }],
    ['hip-thrust-machine', 'Hip thrust i maskine', 'machine hip thrust|glute drive', '', 'Hofte', 'Bæltet stramt over hoften|Pres gennem hælene|Klem ballerne i toppen|Undgå at svaje i lænden'],
    ['glute-kickback-machine', 'Glute kickback i maskine', 'machine glute kickback|glute machine', '', 'Hofte', 'Overkroppen mod puden|Pres foden bagud og op|Hold kort i toppen|Undgå at svaje i lænden', ONE_SIDE],
    ['seated-calf', 'Siddende lægløft', 'seated calf raise|seated calf raise machine', '', '', 'Puden tæt over knæene|Fuldt stræk i bunden|Hold toppen et sekund|Undgå at hoppe i bunden'],
    ['leg-press-calf', 'Lægløft i benpres', 'leg press calf raise|calf press|calf press on leg press', '', '', 'Forfoden nederst på pladen|Næsten strakte knæ|Pres helt ud på tæerne|Undgå at foden glider af pladen'],
    ['smith-calf', 'Lægløft i smithmaskine', 'smith machine calf raise', '', '', 'Forfoden på en klods|Helt ned i strækket|Hold toppen et sekund|Undgå at bøje i knæene'],
    ['sled-push', 'Slædeskub', 'sled push|prowler push', 'Mave Skuldre', 'Knæ', 'Lav vinkel, strakte arme|Korte, kraftige skridt|Spænd maven|Undgå at runde ryggen', { kind: 'distance' }],
    ['treadmill', 'Løbebånd', 'treadmill|running|run|running treadmill', 'Mave', 'Knæ Hofte', 'Korte, lette skridt|Kig frem, ikke ned|Afslappede skuldre|Undgå at holde fast i gelænderet', { kind: 'distance', nick: 'løb' }],
    ['exercise-bike', 'Motionscykel', 'stationary bike|exercise bike|cycling|spinning', '', 'Knæ', 'Sadlen i hoftehøjde|Let bøjet knæ i bunden|Jævn kadence|Undgå at vippe med hoften', { kind: 'distance', nick: 'kondicykel' }],
    ['elliptical', 'Crosstrainer', 'elliptical|elliptical machine|cross trainer', 'Arme', '', 'Hele foden på pedalen|Skub og træk med armene|Rank overkrop|Undgå at læne dig på håndtagene', { kind: 'distance' }],
    ['stair-climber', 'Trappemaskine', 'stair climber|stairmaster|stair machine', '', 'Knæ Hofte', 'Hele foden på trinnet|Rank overkrop|Pres gennem hælen|Undgå at hænge på gelænderet', { kind: 'time' }],
  ]],
  ['Ben', 'Kropsvægt', [
    ['air-squat', 'Squat uden vægt', 'air squat|bodyweight squat', 'Mave', 'Knæ Hofte', 'Armene strakt frem|Sæt dig ned og lidt bagud|Knæene følger tæerne|Undgå at hælene letter'],
    ['jump-squat', 'Squat med hop', 'jump squat|squat jump', 'Mave', 'Knæ Hofte', 'Halvdyb squat|Hop så højt du kan|Land blødt på hele foden|Undgå at lande med strakte knæ'],
    ['box-jump', 'Box jump', 'box jump|box jumps', 'Mave', 'Knæ Hofte', 'Sving med armene|Land blødt med hele foden|Træd ned – hop ikke ned|Undgå for høj kasse'],
    ['pistol-squat', 'Etbens squat', 'pistol squat|single leg squat', 'Mave', 'Knæ Hofte', 'Strakt ben frem foran dig|Rolig vej ned|Hele foden i gulvet|Undgå at knæet falder indad', ONE_SIDE],
    ['wall-sit', 'Wall sit', 'wall sit|wall squat hold', '', 'Knæ', 'Ryggen fladt mod væggen|90 grader i knæ og hofte|Træk vejret roligt|Undgå at støtte hænderne på lårene', { kind: 'time' }],
    ['glute-bridge', 'Glute bridge', 'glute bridge|hip bridge', 'Mave', 'Hofte', 'Fødderne tæt på ballerne|Pres gennem hælene|Klem ballerne i toppen|Undgå at svaje i lænden', { nick: 'bækkenløft' }],
    ['single-glute-bridge', 'Etbens glute bridge', 'single leg glute bridge|one leg glute bridge', 'Mave', 'Hofte', 'Det ene ben strakt|Pres gennem hælen|Hold hoften vandret|Undgå at svaje i lænden', ONE_SIDE],
    ['nordic-curl', 'Nordic hamstring curl', 'nordic curl|nordic hamstring curl|nordic hamstring', '', 'Knæ', 'Anklerne holdt godt fast|Lige linje fra knæ til skuldre|Fald så langsomt du kan|Undgå at knække i hoften'],
    ['glute-ham-raise', 'Glute ham raise', 'glute ham raise|ghr', 'Ryg', 'Knæ', 'Knæene lige bag puden|Spænd baller og baglår|Rolig vej ned|Undgå at svaje i lænden'],
    ['bw-calf-raise', 'Lægløft uden vægt', 'bodyweight calf raise|standing calf raise bodyweight', '', '', 'Stå på kanten af et trin|Helt ned i strækket|Hold toppen et sekund|Undgå at hoppe i bunden'],
    ['jump-rope', 'Sjippetov', 'jump rope|skipping rope|rope skipping', 'Skuldre', 'Knæ', 'Små hop på forfoden|Håndleddene drejer tovet|Albuerne tæt på kroppen|Undgå at hoppe for højt', { kind: 'time', nick: 'sjipning' }],
  ]],

  /* ---------- Skuldre ---------- */
  ['Skuldre', 'Stang', [
    ['push-press', 'Push press', 'push press|barbell push press', 'Arme Ben', 'Skulder Håndled Knæ', 'Lille dyk i knæene|Skub fra med benene|Pres stangen op over hovedet|Undgå at læne dig bagover'],
    ['seated-ohp', 'Siddende skulderpres med stang', 'seated barbell shoulder press|seated barbell overhead press|seated military press', 'Arme', 'Skulder Håndled', 'Ryggen mod ryglænet|Sænk til hagehøjde|Pres lige op|Undgå at svaje i lænden'],
    ['behind-neck-press', 'Nakkepres', 'behind the neck press|behind neck press', 'Arme', 'Skulder Håndled', 'Bredt greb|Sænk kun til ørehøjde|Let vægt og god kontrol|Undgå hvis skuldrene gør ondt'],
    ['barbell-shrug', 'Skuldertræk med stang', 'barbell shrug|shrug barbell', 'Ryg', '', 'Strakte arme|Løft skuldrene lige op|Hold toppen et sekund|Undgå at rulle med skuldrene', { pattern: 'pull', nick: 'shrugs' }],
    ['upright-row', 'Opretstående roning med stang', 'barbell upright row|upright row', 'Ryg Arme', 'Skulder Håndled', 'Greb lidt bredere end skuldrene|Led med albuerne|Stop i brysthøjde|Undgå at trække helt op til hagen', { pattern: 'pull' }],
    ['barbell-front-raise', 'Frontløft med stang', 'barbell front raise', '', 'Skulder', 'Overhåndsgreb i skulderbredde|Løft til skulderhøjde|Rolig vej ned|Undgå at svinge med kroppen'],
    ['landmine-press', 'Landmine pres', 'landmine press|single arm landmine press', 'Arme Bryst', 'Skulder', 'Hold stangenden ved skulderen|Pres skråt op og frem|Spænd maven|Undgå at svaje i lænden', ONE_SIDE],
  ]],
  ['Skuldre', 'Håndvægt', [
    ['db-shoulder-press', 'Skulderpres med håndvægte', 'dumbbell shoulder press|shoulder press dumbbell|seated dumbbell press|overhead press dumbbell', 'Arme', 'Skulder Håndled', 'Ryggen mod ryglænet|Vægtene ned til ørehøjde|Pres op over hovedet|Undgå at svaje i lænden'],
    ['standing-db-press', 'Stående skulderpres med håndvægte', 'standing dumbbell press|standing dumbbell shoulder press', 'Arme Mave', 'Skulder Håndled', 'Stramme baller og mave|Vægtene ved skuldrene|Pres lige op|Undgå at læne dig bagover'],
    ['arnold-press', 'Arnold press', 'arnold press|arnold dumbbell press', 'Arme', 'Skulder Håndled', 'Start med håndfladerne mod dig|Drej udad mens du presser|Samme vej ned igen|Undgå at svaje i lænden'],
    ['front-raise', 'Frontløft med håndvægte', 'front raise|dumbbell front raise', '', 'Skulder', 'Næsten strakte arme|Løft til skulderhøjde|Rolig vej ned|Undgå at svinge med kroppen'],
    ['rear-delt-fly', 'Omvendte flyes med håndvægte', 'rear delt fly|reverse fly|dumbbell reverse fly|bent over lateral raise|rear delt raise', 'Ryg', 'Skulder', 'Bøj forover med lige ryg|Løft ud til siden|Led med albuerne|Undgå at bruge farten', { pattern: 'pull' }],
    ['seated-lateral', 'Siddende sidehævninger', 'seated lateral raise|seated dumbbell lateral raise', '', 'Skulder', 'Sid rank på bænken|Løft til skulderhøjde|Rolig vej ned|Undgå at trække skuldrene op'],
    ['leaning-lateral', 'Enarms sidehævninger', 'leaning lateral raise|single arm lateral raise|one arm lateral raise', '', 'Skulder', 'Hold fast og læn dig let ud|Løft til skulderhøjde|Rolig vej ned|Undgå at svinge vægten op', ONE_SIDE],
    ['db-shrug', 'Skuldertræk med håndvægte', 'dumbbell shrug|shrug dumbbell|shrug', 'Ryg', '', 'Vægtene langs siden|Løft skuldrene mod ørerne|Hold toppen et sekund|Undgå at rulle med skuldrene', { pattern: 'pull' }],
    ['db-upright-row', 'Opretstående roning med håndvægte', 'dumbbell upright row', 'Ryg Arme', 'Skulder', 'Vægtene tæt på kroppen|Led med albuerne|Stop i brysthøjde|Undgå at trække helt op til hagen', { pattern: 'pull' }],
    ['kb-press', 'Skulderpres med kettlebell', 'kettlebell press|kettlebell shoulder press|kettlebell overhead press', 'Arme Mave', 'Skulder Håndled', 'Kettlebellen hviler på underarmen|Lige håndled|Pres op og lås armen|Undgå at læne dig til siden', ONE_SIDE],
    ['turkish-get-up', 'Turkish get-up', 'turkish get up|kettlebell turkish get up', 'Mave Ben', 'Skulder Knæ Håndled', 'Strakt arm hele vejen|Hold øje med vægten|Tag ét trin ad gangen|Undgå at skynde dig', ONE_SIDE],
  ]],
  ['Skuldre', 'Kabel', [
    ['cable-lateral', 'Sidehævninger i kabel', 'cable lateral raise|single arm cable lateral raise', '', 'Skulder', 'Kablet i bunden, bag kroppen|Løft til skulderhøjde|Let bøjet albue|Undgå at læne dig væk fra kablet', ONE_SIDE],
    ['cable-front-raise', 'Frontløft i kabel', 'cable front raise', '', 'Skulder', 'Stå med ryggen til kablet|Løft til skulderhøjde|Rolig vej ned|Undgå at svaje i lænden'],
    ['cable-rear-fly', 'Omvendte flyes i kabel', 'cable rear delt fly|cable reverse fly|rear delt cable fly', 'Ryg', 'Skulder', 'Kryds kablerne i skulderhøjde|Før armene ud og bagud|Næsten strakte arme|Undgå at trække skuldrene op', { pattern: 'pull' }],
    ['cable-shoulder-press', 'Skulderpres i kabel', 'cable shoulder press|cable overhead press', 'Arme', 'Skulder', 'Håndtagene i skulderhøjde|Pres op over hovedet|Spænd maven|Undgå at svaje i lænden'],
    ['cable-upright-row', 'Opretstående roning i kabel', 'cable upright row', 'Ryg Arme', 'Skulder Håndled', 'Kablet i bunden|Led med albuerne|Stop i brysthøjde|Undgå at trække helt op til hagen', { pattern: 'pull' }],
    ['cable-shrug', 'Skuldertræk i kabel', 'cable shrug', 'Ryg', '', 'Strakte arme|Løft skuldrene lige op|Hold toppen et sekund|Undgå at bøje albuerne', { pattern: 'pull' }],
    ['cable-external-rotation', 'Udadrotation i kabel', 'cable external rotation|external rotation|external shoulder rotation', '', 'Skulder', 'Albuen fast ind til siden|Drej underarmen udad|Let vægt og rolig fart|Undgå at albuen flytter sig', { unilateral: true, pattern: 'pull' }],
    ['cable-internal-rotation', 'Indadrotation i kabel', 'cable internal rotation|internal rotation|internal shoulder rotation', 'Bryst', 'Skulder', 'Albuen fast ind til siden|Drej underarmen ind mod maven|Let vægt og rolig fart|Undgå at dreje overkroppen', ONE_SIDE],
  ]],
  ['Skuldre', 'Maskine', [
    ['machine-shoulder-press', 'Skulderpres i maskine', 'machine shoulder press|shoulder press machine|seated shoulder press machine', 'Arme', 'Skulder', 'Håndtagene i skulderhøjde|Ryggen mod puden|Pres næsten helt op|Undgå at trække skuldrene op'],
    ['smith-shoulder-press', 'Skulderpres i smithmaskine', 'smith machine shoulder press|smith machine overhead press', 'Arme', 'Skulder Håndled', 'Bænken lige under stangen|Sænk til hagehøjde|Pres lige op|Undgå at svaje i lænden'],
    ['machine-lateral', 'Sidehævninger i maskine', 'machine lateral raise|lateral raise machine', '', 'Skulder', 'Puderne mod albuerne|Løft til skulderhøjde|Rolig vej ned|Undgå at trække skuldrene op'],
    ['reverse-pec-deck', 'Omvendt butterfly', 'reverse pec deck|reverse fly machine|machine rear delt fly|reverse machine fly', 'Ryg', 'Skulder', 'Brystet mod puden|Før armene ud og bagud|Hold kort yderst|Undgå at rykke vægten bagud', { pattern: 'pull' }],
  ]],
  ['Skuldre', 'Kropsvægt', [
    ['pike-push-up', 'Pike armbøjninger', 'pike push up|pike push ups', 'Arme', 'Skulder Håndled', 'Hoften højt som et omvendt V|Hovedet ned mellem hænderne|Pres skråt op igen|Undgå at hoften falder ned'],
    ['handstand-push-up', 'Håndstående armbøjninger', 'handstand push up|handstand push ups', 'Arme Mave', 'Skulder Håndled Albue', 'Hælene let mod væggen|Rolig vej ned til hovedet|Spænd hele kroppen|Undgå at svaje i lænden'],
    ['handstand-hold', 'Håndstand mod væg', 'handstand hold|wall handstand', 'Arme Mave', 'Skulder Håndled', 'Strakte arme|Skub gulvet væk|Spænd mave og baller|Undgå at svaje i lænden', { kind: 'time' }],
  ]],

  /* ---------- Arme ---------- */
  ['Arme', 'Stang', [
    ['barbell-curl', 'Biceps curl med stang', 'barbell curl|barbell biceps curl|barbell bicep curl', '', 'Albue Håndled', 'Hænderne i skulderbredde|Albuerne ind til siden|Kontrolleret vej ned|Undgå at svinge med kroppen'],
    ['ez-curl', 'Biceps curl med EZ-stang', 'ez bar curl|ez curl|bicep curl ez bar', '', 'Albue', 'Hænderne på de skrå greb|Albuerne ind til siden|Helt ned i strækket|Undgå at svinge med kroppen'],
    ['preacher-curl', 'Preacher curl', 'preacher curl|barbell preacher curl|ez bar preacher curl', '', 'Albue Håndled', 'Overarmene fladt mod puden|Næsten helt strakte arme|Krøl roligt op|Undgå at slippe spændingen i bunden', { nick: 'scott curl' }],
    ['spider-curl', 'Spider curl', 'spider curl', '', 'Albue', 'Brystet mod en skråbænk|Armene hænger lige ned|Hold kort i toppen|Undgå at overarmene svinger'],
    ['drag-curl', 'Drag curl', 'drag curl|barbell drag curl', '', 'Albue Håndled', 'Træk stangen op langs kroppen|Albuerne bevæger sig bagud|Stop ved nederste bryst|Undgå at trække skuldrene op'],
    ['reverse-curl', 'Omvendt curl med stang', 'reverse curl|reverse barbell curl|reverse grip curl', '', 'Albue Håndled', 'Overhåndsgreb|Lige håndled|Albuerne ind til siden|Undgå at bøje håndleddene'],
    ['wrist-curl', 'Håndledscurl med stang', 'wrist curl|barbell wrist curl', '', 'Håndled', 'Underarmene på bænken|Rul stangen ud i fingrene|Krøl håndleddet helt op|Undgå at løfte underarmene'],
    ['reverse-wrist-curl', 'Omvendt håndledscurl med stang', 'reverse wrist curl|barbell reverse wrist curl', '', 'Håndled', 'Overhåndsgreb, let vægt|Underarmene på bænken|Løft håndryggen op|Undgå at rykke vægten op'],
    ['overhead-barbell-extension', 'Triceps pres over hovedet med stang', 'barbell overhead triceps extension|french press|ez bar overhead extension|triceps extension barbell', '', 'Albue Skulder', 'Overarmene lodret|Sænk bag hovedet|Stræk kun i albuen|Undgå at svaje i lænden'],
    ['jm-press', 'JM press', 'jm press', 'Bryst', 'Albue Håndled', 'Mellem pres og skullcrusher|Sænk mod halsen|Albuerne peger fremad|Undgå at starte for tungt'],
  ]],
  ['Arme', 'Håndvægt', [
    ['incline-curl', 'Skrå biceps curl', 'incline dumbbell curl|incline curl|incline bicep curl', '', 'Albue Skulder', 'Bænken i 45–60 grader|Armene hænger bag kroppen|Hold overarmene stille|Undgå at skuldrene ruller frem'],
    ['concentration-curl', 'Koncentrationscurl', 'concentration curl|dumbbell concentration curl', '', 'Albue', 'Albuen mod inderlåret|Krøl helt op og klem|Rolig vej ned|Undgå at læne dig bagover', ONE_SIDE],
    ['alternating-curl', 'Skiftevis biceps curl', 'alternating dumbbell curl|alternating bicep curl', '', 'Albue', 'Én arm ad gangen|Drej håndfladen op undervejs|Albuen ind til siden|Undgå at vugge fra side til side', ONE_SIDE],
    ['db-preacher-curl', 'Preacher curl med håndvægt', 'dumbbell preacher curl|single arm preacher curl', '', 'Albue', 'Overarmen fladt mod puden|Næsten helt strakt arm|Krøl roligt op|Undgå at løfte overarmen', ONE_SIDE],
    ['cross-hammer', 'Hammer curl på tværs', 'cross body hammer curl|cross body curl', '', 'Albue Håndled', 'Tommelfingeren peger op|Krøl mod modsatte skulder|Rolig vej ned|Undgå at dreje overkroppen', ONE_SIDE],
    ['zottman-curl', 'Zottman curl', 'zottman curl', '', 'Albue Håndled', 'Håndfladerne op på vej op|Drej håndfladerne ned i toppen|Langsomt ned|Undgå for tunge vægte'],
    ['db-wrist-curl', 'Håndledscurl med håndvægte', 'dumbbell wrist curl', '', 'Håndled', 'Underarmene på lårene|Rul vægten ud i fingrene|Krøl håndleddet helt op|Undgå at løfte underarmene'],
    ['overhead-db-extension', 'Triceps pres over hovedet med håndvægt', 'dumbbell overhead triceps extension|overhead dumbbell extension|triceps extension dumbbell', '', 'Albue Skulder', 'Begge hænder om én vægt|Overarmene tæt på hovedet|Sænk bag nakken|Undgå at svaje i lænden'],
    ['single-overhead-extension', 'Enarms triceps pres over hovedet', 'single arm overhead triceps extension|one arm triceps extension', '', 'Albue Skulder', 'Overarmen lodret|Sænk bag hovedet|Stræk armen helt|Undgå at albuen falder ud', ONE_SIDE],
    ['db-skullcrusher', 'Skullcrusher med håndvægte', 'dumbbell skullcrusher|dumbbell skull crusher|lying dumbbell triceps extension', '', 'Albue Håndled', 'Håndfladerne mod hinanden|Sænk ned ved siden af hovedet|Stræk kun i albuen|Undgå at overarmene flytter sig'],
    ['db-kickback', 'Triceps kickback', 'triceps kickback|dumbbell kickback|tricep kickback', '', 'Albue', 'Overarmen langs kroppen|Stræk armen helt bagud|Hold et sekund|Undgå at svinge med overarmen', ONE_SIDE],
    ['tate-press', 'Tate press', 'tate press', 'Bryst', 'Albue', 'Albuerne peger ud til siden|Sænk vægtene mod brystet|Stræk armene helt|Undgå for tunge vægte'],
    ['suitcase-carry', 'Suitcase carry', 'suitcase carry|single arm farmers walk', 'Mave Skuldre', 'Håndled', 'Vægt i kun den ene hånd|Gå helt rank|Skift side bagefter|Undgå at læne dig til siden', { kind: 'distance', pattern: 'pull' }],
  ]],
  ['Arme', 'Kabel', [
    ['cable-curl', 'Biceps curl i kabel', 'cable curl|cable bicep curl|cable biceps curl', '', 'Albue Håndled', 'Kablet i bunden|Albuerne ind til siden|Hold kort i toppen|Undgå at læne dig bagover'],
    ['rope-hammer-curl', 'Hammer curl i kabel med reb', 'rope hammer curl|cable hammer curl|cable rope hammer curl', '', 'Albue', 'Tommelfingrene peger op|Albuerne ind til siden|Træk rebet let fra hinanden|Undgå at læne dig bagover'],
    ['bayesian-curl', 'Biceps curl bag kroppen i kabel', 'bayesian curl|behind the back cable curl|bayesian cable curl', '', 'Albue Skulder', 'Stå med ryggen til kablet|Armen starter bag kroppen|Hold overarmen stille|Undgå at skulderen ruller frem', ONE_SIDE],
    ['high-cable-curl', 'Høj biceps curl i kabel', 'high cable curl|overhead cable curl', '', 'Albue Skulder', 'Kablerne i skulderhøjde|Krøl ind mod ørerne|Overarmene vandret|Undgå at albuerne falder'],
    ['cable-preacher-curl', 'Preacher curl i kabel', 'cable preacher curl', '', 'Albue', 'Overarmene fladt mod puden|Krøl helt op|Rolig vej ned|Undgå at løfte albuerne'],
    ['cable-reverse-curl', 'Omvendt curl i kabel', 'cable reverse curl|reverse cable curl', '', 'Albue Håndled', 'Overhåndsgreb|Lige håndled|Albuerne ind til siden|Undgå at bøje håndleddene'],
    ['rope-pushdown', 'Triceps pushdown med reb', 'rope pushdown|triceps rope pushdown|rope triceps pushdown', '', 'Albue', 'Albuerne låst ind til siden|Træk rebet fra hinanden i bunden|Langsomt op igen|Undgå at læne dig over'],
    ['reverse-pushdown', 'Triceps pushdown med underhåndsgreb', 'reverse grip pushdown|underhand triceps pushdown|reverse grip triceps pushdown', '', 'Albue Håndled', 'Håndfladerne opad|Albuerne ind til siden|Stræk armene helt|Undgå at bøje håndleddene'],
    ['single-pushdown', 'Enarms triceps pushdown', 'single arm pushdown|one arm triceps pushdown|single arm triceps pushdown', '', 'Albue', 'Albuen låst ind til siden|Stræk armen helt ned|Langsomt op igen|Undgå at dreje overkroppen', ONE_SIDE],
    ['overhead-cable-extension', 'Triceps pres over hovedet i kabel', 'cable overhead triceps extension|overhead cable extension|overhead rope extension|triceps extension cable', '', 'Albue Skulder', 'Stå med ryggen til kablet|Albuerne peger fremad|Stræk armene helt|Undgå at albuerne spreder sig'],
    ['cable-tri-kickback', 'Triceps kickback i kabel', 'cable triceps kickback|cable tricep kickback', '', 'Albue', 'Overarmen langs kroppen|Stræk armen helt bagud|Rolig vej tilbage|Undgå at svinge med overarmen', ONE_SIDE],
  ]],
  ['Arme', 'Maskine', [
    ['machine-curl', 'Biceps curl i maskine', 'machine bicep curl|machine biceps curl|bicep curl machine|machine curl', '', 'Albue', 'Albuen ud for maskinens akse|Overarmene mod puden|Helt ned i strækket|Undgå at løfte albuerne'],
    ['machine-triceps', 'Triceps pres i maskine', 'machine triceps extension|triceps extension machine|triceps press machine|seated dip machine', '', 'Albue', 'Ryggen mod puden|Albuerne tæt på kroppen|Stræk armene helt|Undgå at skuldrene løfter sig'],
  ]],
  ['Arme', 'Kropsvægt', [
    ['bench-dip', 'Bænkdips', 'bench dip|bench dips', 'Bryst Skuldre', 'Skulder Albue Håndled', 'Hænderne på bænkens kant|Hoften tæt på bænken|Ned til ca. 90° i albuen|Undgå at gå for dybt'],
    ['diamond-push-up', 'Diamant armbøjninger', 'diamond push up|close grip push up|triceps push up', 'Bryst Skuldre', 'Albue Håndled Skulder', 'Hænderne samlet under brystet|Albuerne tæt på kroppen|Kroppen i en lige linje|Undgå at hoften hænger'],
  ]],

  /* ---------- Mave ---------- */
  ['Mave', 'Stang', [
    ['barbell-rollout', 'Rollout med stang', 'barbell rollout|barbell ab rollout', 'Skuldre Ryg', 'Lænd Skulder', 'Runde skiver på stangen|Spænd mave og baller|Rul kun så langt du kan styre|Undgå at lænden falder ned'],
    ['landmine-twist', 'Landmine rotation', 'landmine twist|landmine rotation|landmine 180', 'Skuldre', 'Lænd', 'Strakte arme foran dig|Før stangen fra side til side|Drej med på fødderne|Undgå at vride lænden'],
  ]],
  ['Mave', 'Håndvægt', [
    ['russian-twist', 'Russian twist', 'russian twist|dumbbell russian twist', '', 'Lænd', 'Læn dig let bagover, ret ryg|Drej hele overkroppen|Rolig, jævn fart|Undgå at runde lænden'],
    ['side-bend', 'Sidebøjninger med håndvægt', 'side bend|dumbbell side bend', '', 'Lænd', 'Vægt i den ene hånd|Bøj lige ned til siden|Træk dig op med siden af maven|Undgå at læne dig frem', ONE_SIDE],
    ['weighted-sit-up', 'Mavebøjninger med vægt', 'weighted sit up|dumbbell sit up|weighted crunch', '', 'Lænd', 'Hold vægten ved brystet|Rul op led for led|Rolig vej ned|Undgå at rykke dig op'],
    ['db-woodchop', 'Woodchop med håndvægt', 'dumbbell woodchop|dumbbell wood chop', 'Skuldre', 'Lænd', 'Begge hænder om vægten|Før den skråt over kroppen|Drej med på fødderne|Undgå at vride lænden', ONE_SIDE],
  ]],
  ['Mave', 'Kabel', [
    ['pallof-press', 'Pallof press', 'pallof press|cable pallof press', 'Skuldre', '', 'Stå med siden til kablet|Pres hænderne lige frem|Hold imod drejningen|Undgå at kroppen drejer med', ONE_SIDE],
    ['cable-woodchop', 'Woodchop i kabel', 'cable woodchop|cable wood chop|high to low woodchop', 'Skuldre', 'Lænd', 'Kablet over skulderhøjde|Træk skråt ned over kroppen|Næsten strakte arme|Undgå at trække med armene alene', ONE_SIDE],
    ['cable-rotation', 'Kabel rotation', 'cable rotation|cable twist|standing cable twist', 'Skuldre', 'Lænd', 'Kablet i brysthøjde|Drej overkrop og hofte sammen|Rolig vej tilbage|Undgå at vride lænden', ONE_SIDE],
    ['cable-side-bend', 'Sidebøjninger i kabel', 'cable side bend', '', 'Lænd', 'Kablet i bunden|Bøj lige ned til siden|Stræk dig op igen|Undgå at læne dig frem', ONE_SIDE],
    ['cable-knee-raise', 'Knæløft i kabel', 'cable knee raise|cable reverse crunch', '', 'Hofte', 'Rem om anklerne|Træk knæene op mod brystet|Rul bækkenet med op|Undgå at svaje i lænden'],
  ]],
  ['Mave', 'Maskine', [
    ['ab-machine', 'Mavebøjninger i maskine', 'ab crunch machine|machine crunch|ab machine|crunch machine', '', 'Lænd', 'Puden mod brystet|Krum overkroppen fremad|Rolig vej tilbage|Undgå at trække med armene'],
    ['torso-rotation', 'Rotation i maskine', 'torso rotation|torso rotation machine|rotary torso', '', 'Lænd', 'Sid rank med hoften fast|Drej roligt til siden|Let til moderat vægt|Undgå at rykke vægten rundt', ONE_SIDE],
  ]],
  ['Mave', 'Kropsvægt', [
    ['sit-up', 'Mavebøjninger', 'sit up|sit ups|situp', '', 'Lænd', 'Fødderne i gulvet, bøjede knæ|Rul op led for led|Rolig vej ned|Undgå at trække i nakken'],
    ['floor-crunch', 'Crunch på gulv', 'floor crunch|bodyweight crunch|ab crunch', '', '', 'Lænden bliver i gulvet|Løft kun skulderbladene|Pust ud på vej op|Undgå at trække i nakken'],
    ['reverse-crunch', 'Omvendt crunch', 'reverse crunch', '', '', 'Knæene bøjet over hoften|Rul bækkenet op fra gulvet|Rolig vej ned|Undgå at svinge benene'],
    ['decline-sit-up', 'Mavebøjninger på skråbænk', 'decline sit up|decline crunch', '', 'Lænd', 'Fødderne låst fast|Rul op led for led|Rolig vej ned|Undgå at rykke dig op'],
    ['bicycle-crunch', 'Cykel-crunch', 'bicycle crunch|bicycle crunches', '', '', 'Modsat albue mod knæ|Stræk det andet ben ud|Rolig fart|Undgå at trække i nakken'],
    ['hanging-leg-raise', 'Hængende benløft', 'hanging leg raise|hanging leg raises|toes to bar', 'Arme', 'Skulder Hofte', 'Hæng i strakte arme|Løft benene med maven|Rul bækkenet op i toppen|Undgå at svinge med kroppen'],
    ['hanging-knee-raise', 'Hængende knæløft', 'hanging knee raise|hanging knee raises|captains chair knee raise|knee raise', 'Arme', 'Skulder Hofte', 'Hæng i strakte arme|Træk knæene op mod brystet|Rolig vej ned|Undgå at svinge med kroppen'],
    ['lying-leg-raise', 'Liggende benløft', 'lying leg raise|leg raise|leg raises', '', 'Lænd Hofte', 'Pres lænden mod gulvet|Løft benene til lodret|Rolig vej ned|Undgå at lænden slipper gulvet'],
    ['v-up', 'V-up', 'v up|v ups|jackknife sit up', '', 'Lænd Hofte', 'Start helt strakt|Mød hænder og fødder i toppen|Rolig vej ned|Undgå at falde ned på ryggen'],
    ['flutter-kicks', 'Flutter kicks', 'flutter kicks|flutter kick|scissor kicks', '', 'Lænd Hofte', 'Pres lænden mod gulvet|Små, hurtige spark|Benene næsten strakte|Undgå at svaje i lænden', { kind: 'time' }],
    ['ab-wheel', 'Mavehjul', 'ab wheel|ab wheel rollout|ab rollout', 'Skuldre Ryg', 'Lænd Skulder', 'Spænd mave og baller|Rul kun så langt du kan styre|Træk tilbage med maven|Undgå at lænden falder ned'],
    ['side-plank', 'Sideplanke', 'side plank', 'Skuldre', 'Skulder', 'Albuen under skulderen|Kroppen i en lige linje|Skift side bagefter|Undgå at hoften synker', { kind: 'time' }],
    ['hollow-hold', 'Hollow hold', 'hollow hold|hollow body hold', '', 'Lænd', 'Pres lænden mod gulvet|Arme og ben let løftet|Træk vejret roligt|Undgå at lænden slipper gulvet', { kind: 'time' }],
    ['l-sit', 'L-sit', 'l sit|l sit hold', 'Arme', 'Skulder Håndled Hofte', 'Strakte arme, skuldrene nede|Benene strakt frem|Start med bøjede knæ|Undgå at synke ned i skuldrene', { kind: 'time' }],
    ['mountain-climber', 'Mountain climbers', 'mountain climber|mountain climbers', 'Skuldre Ben', 'Skulder Håndled', 'Hænderne under skuldrene|Træk knæene frem på skift|Hoften lavt og stille|Undgå at hoppe op og ned', { kind: 'time' }],
    ['dead-bug', 'Dead bug', 'dead bug|dead bugs', '', '', 'Pres lænden mod gulvet|Modsat arm og ben ud|Pust ud undervejs|Undgå at lænden slipper gulvet'],
    ['bird-dog', 'Bird dog', 'bird dog|bird dogs', 'Ryg', '', 'På alle fire, neutral ryg|Stræk modsat arm og ben|Hold et sekund|Undgå at hoften drejer'],
    ['dragon-flag', 'Dragon flag', 'dragon flag|dragon flags', 'Ryg', 'Lænd Skulder', 'Hold fast bag hovedet|Kroppen strakt som et bræt|Sænk så langsomt du kan|Undgå at knække i hoften'],
    ['burpee', 'Burpees', 'burpee|burpees', 'Ben Bryst Skuldre', 'Knæ Skulder Håndled', 'Ned i planke, bryst mod gulv|Hop fødderne frem|Hop op med strakte arme|Undgå at hoften hænger i planken'],
  ]],
];

const words = <T extends string>(text: string) => (text ? text.split(' ') : []) as T[];
const parts = (text = '') => (text ? text.split('|') : []);

/** Øvelserne, som de står i brugerens øvelsesliste */
export const LIBRARY_EXERCISES: Exercise[] = GROUPS.flatMap(([muscle, equipment, rows]) =>
  rows.map(([id, name, , , , , o]) => ({
    id,
    name,
    muscle,
    equipment,
    ...(o?.kind ? { kind: o.kind } : {}),
    ...(o?.unilateral ? { unilateral: true as const } : {}),
  })),
);

/** Resten af biblioteket pr. øvelses-id – gemmes ikke hos brugeren */
export const LIBRARY_INFO: Record<string, LibraryInfo> = Object.fromEntries(
  GROUPS.flatMap(([, , rows]) =>
    rows.map(([id, , english, secondary, areas, cues, o]) => [
      id,
      {
        english: parts(english),
        nicknames: parts(o?.nick),
        secondary: words<Muscle>(secondary),
        areas: words<InjuryArea>(areas),
        cues: parts(cues),
        ...(o?.pattern ? { pattern: o.pattern } : {}),
      },
    ]),
  ),
);

/** Er øvelsen fra det udvidede bibliotek (og ikke en af de oprindelige grundøvelser)? */
export function isLibraryExtra(ex: Pick<Exercise, 'id' | 'custom'>): boolean {
  return !ex.custom && ex.id in LIBRARY_INFO;
}
