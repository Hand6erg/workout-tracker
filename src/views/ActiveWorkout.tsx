import { UnfinishedCard } from '../components/UnfinishedCard';
import { GymPicker } from '../components/GymPicker';
import { SetTargetRings } from '../components/SetTargets';
import { createContext, Fragment, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ExercisePicker } from '../components/ExercisePicker';
import { RestPicker, formatRest } from '../components/RestPicker';
import { FinisherList, IntervalBar, IntervalButton } from '../components/IntervalTimer';
import { SwapPicker } from '../components/SwapPicker';
import { VariationSheet } from '../components/VariationSheet';
import { TempoMetronome, TempoSheet } from '../components/TempoSheet';
import { PeekSheet } from '../components/PeekSheet';
import { SetNoteSheet } from '../components/SetNoteSheet';
import { ExerciseDetail } from './ExercisesView';
import { playCountdownCue, unlockAudio } from '../lib/alerts';
import { ConfirmButton, Empty, Modal } from '../components/ui';
import {
  canMoveExercise,
  nextUnfinishedSet,
  workoutProgress,
  firstUnfinishedSet,
  type SetRef,
  exerciseCues,
  canSwapInTemplate,
  doneSetCount,
  exerciseKind,
  isSetFilled,
  formatClock,
  actualRests,
  formatDuration,
  timeLeftEstimate,
  parseClock,
  stopwatchSeconds,
  countdown,
  countdownCuesBetween,
  countdownText,
  setTargetSeconds,
  lastExerciseNote,
  NOTE_MAX,
  num,
  previousSetsFor,
  progressionHint,
  exerciseStall,
  isStallDismissed,
  deloadWeightInput,
  deloadWeightText,
  restFor,
  recordsBrokenBy,
  supersetGroups,
  uncheckedFilledCount,
  vsLastTime,
  vsRowCells,
  waitingExercises,
  waitingReminder,
  warmupBaseWeight,
  workoutDuration,
  workoutTimingError,
  isPastDraft,
  PAST_EMPTY_ERROR,
  type Action,
  type ProgressionHint,
  type RecordKind,
  type VsLastTime,
  type VsStatus,
  type WorkoutChange,
  bodyweightText,
  formatWeight,
  toDisplay,
  weightFromInput,
  weightInputText,
  weightStep,
  weightStepLb,
  displayNumber,
  bodyWeightOn,
  isBodyweightReps,
  effortScaleOf,
  effortName,
  effortRangeText,
  formatEffortValue,
  progressionEffortText,
  parseEffort,
  isValidEffort,
  setLabel,
  SET_TAGS,
  formatRepRange,
  isUnilateral,
  sideReps,
  sideRepsPatch,
  sideBalance,
  weakSideFirstHint,
  recordChances,
  recordChanceText,
  recordChanceBeaten,
  suspectSet,
  suspectFixPatch,
  suspectSuggestionText,
  backOffFill,
  backOffPct,
  BACK_OFF_PCTS,
  cleanVariation,
  formatTempo,
  injuryFlag,
} from '../lib/logic';
import type { EffortScale, SetTag, WeightUnit } from '../lib/types';
import { useNow, useStore, useUnit } from '../lib/store';
import type { AppState, ExerciseKind, SetEntry, Workout, WorkoutExercise } from '../lib/types';
import { FeelingPicker } from '../components/FeelingPicker';

/**
 * Den træning, der vises i editoren: enten den aktive træning eller en kladde af en afsluttet træning (#92).
 * `base` er tilstanden, som "forrige", rekorder og opvarmning beregnes ud fra (ved en kladde: træningerne før den).
 */
interface WorkoutCtxValue {
  w: Workout;
  base: AppState;
  edit: boolean;
  send: (a: WorkoutChange) => void;
  /** Sammenligning med sidst (#176). Kun i den aktive træning. */
  vs?: VsLastTime | null;
  /** Hop til næste sæt (#390): det fremhævede sæt efter et kryds. Kun i den aktive træning. */
  jump?: SetRef | null;
  setJump?: (r: SetRef | null) => void;
}
const WorkoutCtx = createContext<WorkoutCtxValue | null>(null);
const useWorkout = () => useContext(WorkoutCtx)!;

export function ActiveWorkout({ onMinimize }: { onMinimize: () => void }) {
  const { state, dispatch, exerciseById } = useStore();
  const now = useNow();
  const [finishing, setFinishing] = useState(false);
  // "Du mangler stadig …" (#629): vises ved "Afslut", når en parkeret øvelse stadig har sæt tilbage
  const [reminding, setReminding] = useState(false);
  const [jump, setJump] = useState<SetRef | null>(null);
  const w = state.active;
  if (!w) return null;

  const done = doneSetCount(w);
  const unchecked = uncheckedFilledCount(w, state);
  const finish = (includeUnchecked: boolean) => dispatch({ type: 'FINISH_WORKOUT', now: Date.now(), includeUnchecked });
  const waiting = waitingExercises(w);
  const reminder = waitingReminder(waiting.map((e) => exerciseById(e.exerciseId)?.name ?? 'Ukendt øvelse'));
  const takeWaiting = () => {
    // Bagfra, så de lander i samme rækkefølge, som de ventede i
    for (const e of [...waiting].reverse()) dispatch({ type: 'UNPARK_EXERCISE', weId: e.id });
    setReminding(false);
    if (waiting[0]) setTimeout(() => document.getElementById(`ex-${waiting[0].id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 30);
  };
  const finishAnyway = () => {
    setReminding(false);
    if (unchecked > 0) setFinishing(true);
    else finish(false);
  };
  const vs = vsLastTime(state, w);
  const timeLeft = state.showTimeLeft !== false ? timeLeftEstimate(state, now) : null;

  return (
    <WorkoutCtx.Provider value={{ w, base: state, edit: false, send: dispatch, vs, jump, setJump }}>
    <section className="workout" aria-label="Aktiv træning">
      <header className="workout-head">
        <button className="btn-ghost" onClick={onMinimize} aria-label="Minimér">
          ⌄
        </button>
        <span className="timer-wrap">
          <span className={`timer ${w.pausedAt ? 'paused' : ''}`} data-testid="elapsed">
            {formatDuration(workoutDuration(w, now))}
          </span>
          {timeLeft !== null && <span className="time-left">ca. {timeLeft} min tilbage</span>}
        </span>
        <button
          className="btn-ghost small"
          aria-pressed={!!w.pausedAt}
          onClick={() => dispatch({ type: w.pausedAt ? 'RESUME_WORKOUT' : 'PAUSE_WORKOUT', now: Date.now() })}
        >
          {w.pausedAt ? '▶ Fortsæt' : '⏸ Pause'}
        </button>
        {reminder ? (
          <button className="btn-primary" onClick={() => setReminding(true)}>
            Afslut
          </button>
        ) : unchecked > 0 ? (
          <button className="btn-primary" onClick={() => setFinishing(true)}>
            Afslut
          </button>
        ) : (
          <ConfirmButton
            className="btn-primary"
            confirmText={done || w.finishers?.length ? 'Bekræft' : 'Intet udfyldt – kassér?'}
            onConfirm={() => finish(false)}
          >
            Afslut
          </ConfirmButton>
        )}
      </header>

      <ProgressBar w={w} onJump={setJump} />

      <WaitingChips />

      <UnfinishedCard />

      <GymPicker />

      <SetTargetRings compact />

      {w.pausedAt && (
        <p className="paused-banner" role="status">
          Træningen er sat på pause – uret står stille.
        </p>
      )}
      <WorkoutBody top={vs?.started ? <VsLastBar vs={vs} /> : null}>
        <FinisherList finishers={w.finishers} onRemove={(finisherId) => dispatch({ type: 'REMOVE_FINISHER', finisherId })} />
        <IntervalButton />
        <ConfirmButton className="btn-danger wide" onConfirm={() => dispatch({ type: 'CANCEL_WORKOUT' })}>
          Annullér træning
        </ConfirmButton>
      </WorkoutBody>

      <IntervalBar />
      <RestBar />

      {reminding && reminder && (
        <Modal title="Afslut træning" onClose={() => setReminding(false)}>
          <div className="stack">
            <p role="status">{reminder}.</p>
            <button className="btn-primary wide" onClick={takeWaiting}>
              {waiting.length === 1 ? 'Tag den nu' : 'Tag dem nu'}
            </button>
            {unchecked === 0 && !done && !w.finishers?.length ? (
              <ConfirmButton className="btn-secondary wide" confirmText="Intet udfyldt – kassér?" onConfirm={finishAnyway}>
                Afslut alligevel
              </ConfirmButton>
            ) : (
              <button className="btn-secondary wide" onClick={finishAnyway}>
                Afslut alligevel
              </button>
            )}
          </div>
        </Modal>
      )}
      {finishing && (
        <Modal title="Afslut træning" onClose={() => setFinishing(false)}>
          <div className="stack">
            <p>
              {unchecked === 1 ? '1 sæt er udfyldt' : `${unchecked} sæt er udfyldt`}, men ikke krydset af. Skal de gemmes
              med?
            </p>
            <button className="btn-primary wide" onClick={() => finish(true)}>
              Gem alle udfyldte sæt
            </button>
            {done > 0 && (
              <button className="btn-secondary wide" onClick={() => finish(false)}>
                Gem kun afkrydsede sæt ({done})
              </button>
            )}
            <button className="btn-secondary wide" onClick={() => setFinishing(false)}>
              Fortsæt træningen
            </button>
          </div>
        </Modal>
      )}
    </section>
    </WorkoutCtx.Provider>
  );
}

/** Fremskridt (#576): "12 af 20 sæt" under hovedet – et tryk ruller til og fremhæver det første ufærdige sæt */
function ProgressBar({ w, onJump }: { w: Workout; onJump: (r: SetRef | null) => void }) {
  const { done, total } = workoutProgress(w);
  if (total === 0) return null;
  const complete = done >= total;
  const text = complete ? `Alle ${total} sæt klaret ✓` : `${done} af ${total} sæt`;
  const go = () => {
    const first = firstUnfinishedSet(w);
    if (!first) return;
    onJump(first);
    setTimeout(
      () => document.getElementById(`set-${first.weId}-${first.setId}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }),
      30,
    );
  };
  return (
    <button
      type="button"
      className={`progress-bar ${complete ? 'complete' : ''}`}
      aria-label={complete ? `Fremskridt: alle ${total} sæt klaret` : `Fremskridt: ${done} af ${total} sæt – gå til næste sæt`}
      onClick={go}
    >
      <span className="progress-text">{text}</span>
      <span className="progress-track" aria-hidden="true">
        <span className="progress-fill" style={{ width: `${Math.round((done / total) * 100)}%` }} />
      </span>
    </button>
  );
}

/** Rul til en øvelse, når den er landet (efter et tryk på "Venter"-chippen eller "Tag nu") */
function scrollToExercise(weId: string) {
  setTimeout(() => document.getElementById(`ex-${weId}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 30);
}

/** "Venter: Bænkpres" (#628): øvelser, der venter på en ledig maskine – et tryk henter dem tilbage */
function WaitingChips() {
  const { exerciseById, dispatch } = useStore();
  const { w } = useWorkout();
  const waiting = waitingExercises(w);
  if (!waiting.length) return null;
  return (
    <div className="waiting-row" role="group" aria-label="Venter på en ledig maskine">
      <span className="waiting-label">Venter:</span>
      {waiting.map((we) => {
        const name = exerciseById(we.exerciseId)?.name ?? 'Ukendt øvelse';
        return (
          <button
            key={we.id}
            type="button"
            className="chip waiting-chip"
            aria-label={`Hent ${name} tilbage`}
            onClick={() => {
              dispatch({ type: 'UNPARK_EXERCISE', weId: we.id });
              scrollToExercise(we.id);
            }}
          >
            ⏭ {name}
          </button>
        );
      })}
    </div>
  );
}

/** Lille kort for en parkeret øvelse (#628) nederst i træningen */
function ParkedBlock({ we }: { we: WorkoutExercise }) {
  const { exerciseById, dispatch } = useStore();
  const name = exerciseById(we.exerciseId)?.name ?? 'Ukendt øvelse';
  const left = we.sets.filter((s) => !s.done).length;
  return (
    <article className="ex-block parked" id={`ex-${we.id}`} aria-label={name}>
      <div className="parked-text">
        <strong>{name}</strong>
        <span className="muted">
          Venter på en ledig maskine{left > 0 ? ` · ${left === 1 ? '1 sæt' : `${left} sæt`} tilbage` : ''}
        </span>
      </div>
      <button
        type="button"
        className="btn-secondary small"
        aria-label={`Tag ${name} nu`}
        onClick={() => {
          dispatch({ type: 'UNPARK_EXERCISE', weId: we.id });
          scrollToExercise(we.id);
        }}
      >
        Tag nu
      </button>
    </article>
  );
}

/** Retter en afsluttet træning (#92): samme editor som under træningen, men med "Gem" og "Annullér" og uden pausetimer */
export function WorkoutEditor() {
  const { state, dispatch } = useStore();
  const w = state.editing;
  if (!w) return null;
  const base: AppState = {
    ...state,
    history: state.history.filter((x) => x.id !== w.id && x.startedAt < w.startedAt),
    active: null,
    rest: null,
  };
  const send = (a: WorkoutChange) => dispatch({ ...a, edit: true } as Action);
  const hasSets = w.exercises.some((e) => e.sets.some((x) => x.done || isSetFilled(x, exerciseKind(state, e.exerciseId))));
  const [timingError, setTimingError] = useState<string | null>(null);
  const error = w.name.trim() ? timingError : 'Træningen skal have et navn.';
  const canSave = hasSets && !error;
  const isNew = isPastDraft(w); // a past workout added afterwards (#638)
  const heading = isNew ? 'Tidligere træning' : 'Redigér træning';

  return (
    <WorkoutCtx.Provider value={{ w, base, edit: true, send }}>
      <section className="workout" aria-label={heading}>
        <header className="workout-head">
          <button className="btn-ghost" onClick={() => dispatch({ type: 'CANCEL_EDIT' })}>
            Annullér
          </button>
          <strong className="edit-title">{heading}</strong>
          <button className="btn-primary" disabled={!canSave} onClick={() => dispatch({ type: 'SAVE_EDIT' })}>
            Gem
          </button>
        </header>
        <WorkoutBody
          top={
            <>
              <WorkoutTiming w={w} onError={setTimingError} />
              <label className="toggle">
                <input type="checkbox" checked={w.deload === true} onChange={(e) => send({ type: 'SET_DELOAD', on: e.target.checked })} />
                Let uge (tæller ikke med i "vs. sidst" og stilstand)
              </label>
            </>
          }
        >
          <FeelingPicker workout={w} edit />
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {!hasSets && (
            <p className="muted" role="status">
              {isNew ? PAST_EMPTY_ERROR : 'Udfyld mindst ét sæt for at gemme – vil du fjerne hele træningen, så brug "Slet" i Historik.'}
            </p>
          )}
        </WorkoutBody>
      </section>
    </WorkoutCtx.Provider>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');
const dateValue = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const timeValue = (t: number) => {
  const d = new Date(t);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** Dato, starttid og varighed for en træning, der rettes bagefter (#93) */
function WorkoutTiming({ w, onError }: { w: Workout; onError: (msg: string | null) => void }) {
  const { dispatch } = useStore();
  const [date, setDate] = useState(() => dateValue(w.startedAt));
  const [time, setTime] = useState(() => timeValue(w.startedAt));
  const [minutes, setMinutes] = useState(() => String(Math.max(1, Math.round(workoutDuration(w, w.startedAt) / 60_000))));

  const apply = (d: string, t: string, m: string) => {
    const [y, mo, day] = d.split('-').map(Number);
    const [h, mi] = t.split(':').map(Number);
    const startedAt = d && t ? new Date(y, mo - 1, day, h, mi).getTime() : NaN;
    const durationMin = m.trim() === '' ? NaN : Number(m.replace(',', '.'));
    const now = Date.now();
    const err = workoutTimingError(w.name || '-', startedAt, Number.isNaN(durationMin) ? 0 : durationMin, now);
    onError(err);
    if (!err) dispatch({ type: 'SET_EDIT_TIMING', startedAt, durationMin, now });
  };

  return (
    <div className="timing-grid" role="group" aria-label="Tidspunkt">
      <label className="field">
        Dato
        <input
          type="date"
          value={date}
          max={dateValue(Date.now())}
          onChange={(e) => {
            setDate(e.target.value);
            apply(e.target.value, time, minutes);
          }}
        />
      </label>
      <label className="field">
        Starttid
        <input
          type="time"
          value={time}
          onChange={(e) => {
            setTime(e.target.value);
            apply(date, e.target.value, minutes);
          }}
        />
      </label>
      <label className="field">
        Varighed (min)
        <input
          inputMode="numeric"
          value={minutes}
          onChange={(e) => {
            setMinutes(e.target.value);
            apply(date, time, e.target.value);
          }}
        />
      </label>
    </div>
  );
}

/** Navn, øvelser, "Tilføj øvelser" og note – fælles for den aktive træning og editoren */
function WorkoutBody({ children, top }: { children?: ReactNode; top?: ReactNode }) {
  const { exerciseById } = useStore();
  const { w, send, edit } = useWorkout();
  const [picking, setPicking] = useState(false);
  return (
    <div className="workout-body">
      <input
        className="title-input"
        aria-label="Navn på træning"
        value={w.name}
        onChange={(e) => send({ type: 'RENAME_WORKOUT', name: e.target.value })}
      />
      {top}

      {!w.exercises.length && <Empty>Tilføj din første øvelse for at komme i gang.</Empty>}

      {supersetGroups(w.exercises).map((g) =>
        g.length > 1 ? (
          <div
            key={g[0].supersetId}
            className="superset"
            role="group"
            aria-label={`Supersæt: ${g.map((e) => exerciseById(e.exerciseId)?.name ?? '').join(' + ')}`}
          >
            <span className="superset-tag">Supersæt</span>
            {g.map((we) => (edit || !we.parked ? <ExerciseBlock key={we.id} we={we} /> : <ParkedBlock key={we.id} we={we} />))}
          </div>
        ) : edit || !g[0].parked ? (
          <ExerciseBlock key={g[0].id} we={g[0]} />
        ) : (
          <ParkedBlock key={g[0].id} we={g[0]} />
        ),
      )}

      <button className="btn-secondary wide" onClick={() => setPicking(true)}>
        + Tilføj øvelser
      </button>
      <WorkoutNote />
      {children}
      {picking && (
        <ExercisePicker
          onClose={() => setPicking(false)}
          onPick={(ids) => {
            send({ type: 'ADD_EXERCISES', exerciseIds: ids });
            setPicking(false);
          }}
        />
      )}
    </div>
  );
}

const VS_MARKS: Record<VsStatus, { icon: string; label: string }> = {
  up: { icon: '▲', label: 'Slog sidst' },
  same: { icon: '●', label: 'Som sidst' },
  down: { icon: '▼', label: 'Under sidst' },
};

/** ▲ ● ▼ ved øvelsens navn, når alle dens sæt er krydset af (#176) */
function VsMark({ status }: { status: VsStatus }) {
  const m = VS_MARKS[status];
  return (
    <span className={`vs-mark ${status}`} role="img" aria-label={m.label} title={m.label}>
      {m.icon}
    </span>
  );
}

/** "+320 kg vs. sidst" – løbende forskel mod sidste gang samme skabelon blev lavet (#176) */
function vsBarText(diffKg: number, unit: WeightUnit = 'kg'): string {
  if (diffKg === 0) return 'Som sidst';
  const sign = diffKg > 0 ? '+' : '−';
  const v = Math.abs(unit === 'lb' ? toDisplay(diffKg, 'lb') : diffKg);
  return `${sign}${v.toLocaleString('da-DK', { maximumFractionDigits: 1 })} ${unit} vs. sidst`;
}

function VsLastBar({ vs }: { vs: VsLastTime }) {
  const unit = useStore().state.unit ?? 'kg';
  const [open, setOpen] = useState(false);
  const tone = vs.diffKg > 0 ? 'up' : vs.diffKg < 0 ? 'down' : 'same';
  return (
    <>
      <button
        type="button"
        className={`vs-bar ${tone}`}
        aria-label={`Mod sidst: ${vsBarText(vs.diffKg, unit)}. Vis pr. øvelse`}
        aria-haspopup="dialog"
        data-testid="vs-bar"
        onClick={() => setOpen(true)}
      >
        {vsBarText(vs.diffKg, unit)}
      </button>
      {open && <VsLastSheet vs={vs} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Oversigt pr. øvelse: denne gang / sidst (#177) */
function VsLastSheet({ vs, onClose }: { vs: VsLastTime; onClose: () => void }) {
  const unit = useUnit();
  const date = new Date(vs.previousDate).toLocaleDateString('da-DK', { weekday: 'short', day: 'numeric', month: 'long' });
  return (
    <Modal title="Mod sidst" onClose={onClose}>
      <p className="muted vs-sheet-date">Sammenlignet med {date}</p>
      <table className="vs-table">
        <thead>
          <tr>
            <th scope="col">Øvelse</th>
            <th scope="col">I dag</th>
            <th scope="col">Sidst</th>
            <th scope="col"><span className="sr-only">Status</span></th>
          </tr>
        </thead>
        <tbody>
          {vs.rows.map((r) => {
            const c = vsRowCells(r, unit);
            return (
              <tr key={r.weId} aria-label={r.name}>
                <th scope="row">{r.name}</th>
                <td>{c.now}</td>
                <td className={r.last === null ? 'vs-new' : undefined}>{c.last}</td>
                <td>{r.status && <VsMark status={r.status} />}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Modal>
  );
}

/** "Forrige"-kolonnen i samme format som sættet */
function prevText(p: SetEntry, kind: ExerciseKind, bodyweight = false, unit: WeightUnit = 'kg'): string {
  if (bodyweight && kind === 'reps') {
    const sides = sideReps(p);
    return `${bodyweightText(p.weight, unit)}×${sides ? `${sides.left}/${sides.right}` : p.reps}`;
  }
  if (kind === 'time') return p.seconds ? `${num(p.seconds)} sek.` : '–';
  if (kind === 'distance') return p.meters ? `${p.meters.replace('.', ',')} m${p.seconds ? ` · ${formatClock(num(p.seconds))}` : ''}` : '–';
  // V/H-sæt (#396): "20×10/8"
  const sides = sideReps(p);
  const reps = sides ? `${sides.left}/${sides.right}` : p.reps;
  return `${weightInputText(p.weight, unit) || 0}×${reps}`;
}

/** Felt til en tid som m:ss. Mens man skriver, vises teksten som skrevet; sættet gemmer sekunder. */
function ClockInput({
  label,
  seconds,
  placeholder,
  onChange,
}: {
  label: string;
  seconds: string;
  placeholder: string;
  onChange: (seconds: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (seconds.trim() ? formatClock(num(seconds)) : '');
  return (
    <input
      inputMode="text"
      aria-label={label}
      placeholder={placeholder}
      value={shown}
      onChange={(e) => {
        setDraft(e.target.value);
        const sec = parseClock(e.target.value);
        onChange(sec === null ? '' : String(sec));
      }}
      onBlur={() => setDraft(null)}
    />
  );
}

/**
 * Vægtfelt (#345): sættet gemmer kg, men feltet viser og tager imod den valgte enhed.
 * Mens man skriver, vises teksten som skrevet; ændres vægten udefra (fx et forslag), vises den gemte værdi.
 */
function WeightInput({
  label,
  weight,
  unit,
  placeholder,
  inputMode,
  onChange,
}: {
  label: string;
  weight: string;
  unit: WeightUnit;
  placeholder: string;
  inputMode: 'text' | 'decimal';
  onChange: (kg: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  useEffect(() => {
    if (draft !== null && weightFromInput(draft, unit) !== weight) setDraft(null);
  }, [weight, unit]);
  return (
    <input
      inputMode={inputMode}
      aria-label={label}
      placeholder={placeholder}
      value={draft ?? weightInputText(weight, unit)}
      onChange={(e) => {
        setDraft(e.target.value);
        onChange(weightFromInput(e.target.value, unit));
      }}
      onBlur={() => setDraft(null)}
    />
  );
}

function recordText(kinds: RecordKind[], weight: string, bodyweight = false, unit: WeightUnit = 'kg'): string {
  const names = kinds.map((k) =>
    k === 'heaviest'
      ? 'tungeste vægt'
      : k === '1rm'
        ? 'estimeret 1RM'
        : k === 'hold'
          ? 'længste hold'
          : k === 'distance'
            ? 'længste distance'
            : k === 'pace'
              ? 'hurtigste tid'
              : `flest reps på ${bodyweight ? bodyweightText(weight, unit) : formatWeight(num(weight), unit)}`,
  );
  return `Ny rekord: ${names.join(', ')}`;
}

const kgText = (n: number) => String(n).replace('.', ',');

/**
 * RPE-felt (#238): kun gyldige værdier (6–10 i halve trin) gemmes. En ugyldig værdi bliver stående i feltet
 * med rød ramme og "RPE 6–10", men gemmes som tom, så den aldrig påvirker forslag eller historik.
 */
function RpeInput({
  label,
  value,
  scale,
  onChange,
}: {
  label: string;
  value: string;
  scale: EffortScale;
  onChange: (rpe: string) => void;
}) {
  // RIR (#678): feltet viser og læser RIR, men sættet gemmer altid RPE
  const shown = (rpe: string) => (scale === 'rir' ? formatEffortValue(rpe, 'rir') : rpe);
  const stored = (t: string) => (scale === 'rir' ? parseEffort(t, 'rir') : valid(t) ? t.trim() : '');
  const [draft, setDraft] = useState(() => shown(value));
  const [focused, setFocused] = useState(false);
  const valid = (t: string) => isValidEffort(t, scale);
  // Ændret udefra (fx Fortryd, hint eller skift af skala): vis den gemte værdi
  useEffect(() => {
    if (stored(draft) !== value) setDraft(shown(value));
  }, [value]);
  const invalid = !valid(draft);
  const showError = invalid && !focused;
  return (
    <>
      <input
        inputMode="decimal"
        aria-label={label}
        aria-invalid={showError || undefined}
        className={`rpe ${showError ? 'invalid' : ''}`}
        value={draft}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          const t = e.target.value;
          setDraft(t);
          const next = stored(t);
          if (next !== value) onChange(next);
        }}
      />
      {showError && (
        <small className="rpe-error" role="alert">
          {effortRangeText(scale)}
        </small>
      )}
    </>
  );
}

function HintButton({ weId, hint }: { weId: string; hint: ProgressionHint }) {
  if (hint.timed) return <TimedHintButton weId={weId} timed={hint.timed} />;
  return <RepsHintButton weId={weId} hint={hint} />;
}

/** Afslutter en tekst med punktum, uden at "sek." får to */
const sentence = (t: string) => (t.endsWith('.') ? t : `${t}.`);

/** Forslag for tids- og distanceøvelser (#136) */
function TimedHintButton({ weId, timed }: { weId: string; timed: NonNullable<ProgressionHint['timed']> }) {
  const { send: dispatch } = useWorkout();
  const { last, next } = timed;
  const lastText = timed.kind === 'time' ? `${last.seconds} sek.` : `${kgText(last.meters)} m på ${formatClock(last.seconds)}`;
  const nextText = timed.kind === 'time' ? `${next.seconds} sek.` : `${kgText(next.meters)} m på ${formatClock(next.seconds)}`;
  return (
    <button
      className="hint"
      aria-label={`Sidst: ${sentence(lastText)} Prøv ${sentence(nextText)} Tryk for at udfylde.`}
      onClick={() =>
        dispatch({ type: 'APPLY_HINT', weId, weight: 0, reps: 0, seconds: next.seconds, meters: next.meters || undefined })
      }
    >
      Sidst: {lastText} → <strong>prøv {nextText}</strong>
    </button>
  );
}

function RepsHintButton({ weId, hint }: { weId: string; hint: ProgressionHint }) {
  const { send: dispatch } = useWorkout();
  const { state } = useStore();
  const unit = state.unit ?? 'kg';
  const { last, next } = hint;
  const same = last.repsList.every((r) => r === last.reps);
  const repsText = same ? `${last.sets} × ${last.reps}` : `${last.repsList.join(', ')} reps`;
  // Kropsvægtsøvelser (#209): "@ KV +10" og "prøv KV −17,5"
  const w = (n: number) =>
    hint.bodyweight ? bodyweightText(String(n), unit) : unit === 'lb' ? formatWeight(n, 'lb') : `${kgText(n)} kg`;
  // RPE (#238): forklar hvorfor forslaget blev ændret, fx "(RPE 10)" – eller "(RIR 0)" med RIR valgt (#679)
  const rpeText = progressionEffortText(hint.rpe, effortScaleOf(state));
  const lastText = `${repsText}${last.weight ? ` @ ${w(last.weight)}` : ''}${rpeText}`;
  const nextText = next.weight !== last.weight ? w(next.weight) : `${next.reps} reps`;
  // Dobbelt progression (#259): "Alle sæt nåede 12 – prøv 62,5 kg × 8" / "Bliv på 60 kg og gå efter 10 reps"
  if (hint.range) {
    const weightText = next.weight ? w(next.weight) : '';
    const advice = hint.range.topReached
      ? `Alle sæt nåede ${hint.range.max} – prøv ${weightText ? `${weightText} × ` : ''}${next.reps}`
      : `${weightText ? `Bliv på ${weightText} og gå` : 'Gå'} efter ${next.reps} reps`;
    return (
      <button
        className="hint"
        aria-label={`Sidst: ${lastText}. ${advice}. Tryk for at udfylde.`}
        onClick={() => dispatch({ type: 'APPLY_HINT', weId, weight: next.weight, reps: next.reps })}
      >
        Sidst: {lastText} → <strong>{advice}</strong>
      </button>
    );
  }
  return (
    <button
      className="hint"
      aria-label={`Sidst: ${lastText}. Prøv ${hint.increase ? nextText : 'det samme igen'}. Tryk for at udfylde.`}
      onClick={() => dispatch({ type: 'APPLY_HINT', weId, weight: next.weight, reps: next.reps })}
    >
      Sidst: {lastText} → {hint.increase ? <strong>prøv {nextText}</strong> : 'prøv det samme igen'}
    </button>
  );
}

/** "Står stille – prøv en let uge" med "Let uge"-knap (#361). Skjules, hvis påmindelsen er skjult på startskærmen. */
function StallHint({ we }: { we: WorkoutExercise }) {
  const { base: state, send: dispatch } = useWorkout();
  const stall = exerciseStall(state, we.exerciseId);
  if (!stall || isStallDismissed(state, we.exerciseId)) return null;
  const unit = state.unit ?? 'kg';
  const weightText = deloadWeightText(stall, unit);
  return (
    <div className="stall-hint" role="group" aria-label={`Står stille: ${stall.name}`}>
      <span>
        Står stille i {stall.sessions} træninger – prøv en let uge med {weightText}
      </span>
      <button
        className="btn-secondary small"
        aria-label={`Let uge: udfyld ${stall.name} med ${weightText}`}
        onClick={() => dispatch({ type: 'APPLY_DELOAD', weId: we.id, weight: deloadWeightInput(stall, unit), reps: stall.lastReps })}
      >
        Let uge
      </button>
    </div>
  );
}

const TAG_ORDER: SetTag[] = ['drop', 'failure', 'amrap'];

/** Menu fra sæt-nummeret (#244): opvarmning, drop-sæt, til failure, AMRAP, fjern mærke, tilføj drop-sæt og slet */
function SetMenu({
  title,
  deleteLabel,
  warmup,
  tag,
  onClose,
  onWarmup,
  onTag,
  onAddDrop,
  onNote,
  hasNote,
  onDelete,
}: {
  title: string;
  deleteLabel: string;
  warmup: boolean;
  tag: SetTag | undefined;
  onClose: () => void;
  onWarmup: () => void;
  onTag: (tag: SetTag | null) => void;
  onAddDrop: () => void;
  /** Opens the set note sheet (#645) */
  onNote: () => void;
  hasNote: boolean;
  onDelete: () => void;
}) {
  const pick = (fn: () => void) => () => {
    fn();
    onClose();
  };
  return (
    <Modal title={title} onClose={onClose}>
      <div className="set-menu" role="group" aria-label="Mærke">
        <button className={`set-menu-item ${warmup ? 'on' : ''}`} aria-pressed={warmup} onClick={pick(onWarmup)}>
          <span className="set-menu-letter warmup">O</span> Opvarmning
        </button>
        {TAG_ORDER.map((t) => (
          <button key={t} className={`set-menu-item ${tag === t ? 'on' : ''}`} aria-pressed={tag === t} onClick={pick(() => onTag(t))}>
            <span className={`set-menu-letter tag-${t}`}>{SET_TAGS[t].letter}</span> {SET_TAGS[t].name}
          </button>
        ))}
        <button className="set-menu-item" disabled={!warmup && !tag} onClick={pick(() => onTag(null))}>
          <span className="set-menu-letter">–</span> Fjern mærke
        </button>
      </div>
      <div className="set-menu-actions">
        <button className="btn-secondary" onClick={pick(onAddDrop)}>
          + Tilføj drop-sæt
        </button>
        <button className="btn-secondary" onClick={pick(onNote)}>
          💬 {hasNote ? 'Ret note' : 'Note'}
        </button>
        <button className="btn-danger" aria-label={deleteLabel} onClick={pick(onDelete)}>
          Slet sæt
        </button>
      </div>
    </Modal>
  );
}

function ExerciseBlock({ we }: { we: WorkoutExercise }) {
  const { exerciseById } = useStore();
  const { w, base: state, edit, send: dispatch, vs, jump, setJump } = useWorkout();
  const ex = exerciseById(we.exerciseId);
  // Hop til næste sæt (#390): efter et kryds rulles det næste ufærdige sæt frem og fremhæves
  const tick = (s: SetEntry) => {
    const next = !edit && !s.done && state.autoJump !== false ? nextUnfinishedSet(w, we.id, s.id) : null;
    dispatch({ type: 'TOGGLE_SET', weId: we.id, setId: s.id, now: Date.now() });
    setJump?.(next);
    if (next) {
      setTimeout(
        () => document.getElementById(`set-${next.weId}-${next.setId}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }),
        30,
      );
    }
  };
  const vsStatus = edit ? null : (vs?.rows.find((r) => r.weId === we.id)?.status ?? null);
  const prev = previousSetsFor(state.history, w, we.exerciseId, we.variation);
  const kind = exerciseKind(state, we.exerciseId);
  const now = useNow(we.sets.some((x) => !!x.timerStartedAt));
  // Nedtælling for tidssæt (#554): 3-2-1-bip og et langt bip ved målet, med pausealarmens lyd- og vibrationsvalg
  const heldRef = useRef<Record<string, number>>({});
  const cueSettings = useRef({ sound: state.restSound, vibrate: state.restVibrate });
  cueSettings.current = { sound: state.restSound, vibrate: state.restVibrate };
  useEffect(() => {
    if (kind !== 'time' || edit) return;
    for (const s of we.sets) {
      if (!s.timerStartedAt) {
        delete heldRef.current[s.id];
        continue;
      }
      const held = stopwatchSeconds(s, now);
      const before = heldRef.current[s.id] ?? held - 1;
      heldRef.current[s.id] = held;
      for (const c of countdownCuesBetween(setTargetSeconds(state, we, s.id), before, held)) playCountdownCue(c, cueSettings.current);
    }
  }, [now, kind, edit, we]);
  const hint = state.showHints && !edit ? progressionHint(state, we.exerciseId, we) : null;
  // "Vis RPE-felt" i Profil (#238): slået fra → ingen RPE-kolonne; loggede værdier beholdes
  const showRpe = state.showRpe !== false;
  const effortScale = effortScaleOf(state);
  const [warmupMsg, setWarmupMsg] = useState(false);
  // Sæt-menuen (#244): id for sættet hvis menu er åben
  const [menuFor, setMenuFor] = useState<string | null>(null);
  // Set note sheet (#645): id of the set whose note is open
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const isBarbell = ex?.equipment === 'Stang';
  // Kropsvægtsøvelse (#208): vægtfeltet er ekstra vægt (+10) eller assistance (−20)
  const bw = isBodyweightReps(state, we.exerciseId);
  // "−"/"+" ved vægtfeltet (#439): ét vægtspring ad gangen
  const stepButtons = state.weightButtons !== false;
  const stepKg = weightStep(state, we.exerciseId);
  const stepText = state.unit === 'lb' ? `${displayNumber(weightStepLb(stepKg))} lb` : `${displayNumber(stepKg)} kg`;
  // Én side ad gangen (#396): V- og H-felter i stedet for ét reps-felt
  const oneSide = kind === 'reps' && isUnilateral(state, we.exerciseId);
  // Start med den svage side (#397)
  const sideHint = oneSide && !edit ? weakSideFirstHint(sideBalance(state.history, we.exerciseId, Date.now())) : null;
  // Enhed (#345): sæt gemmes i kg, men vises og indtastes i kg eller lb
  const unit: WeightUnit = state.unit ?? 'kg';
  const bwMissing = bw && bodyWeightOn(state, w.startedAt) === null;
  const all = w.exercises;
  const pos = all.findIndex((e) => e.id === we.id);
  const next = all[pos + 1];
  const canLink = !!next && !(we.supersetId && we.supersetId === next.supersetId);
  // Flyt op/ned (#376): et supersæt flytter som én blok
  const canUp = canMoveExercise(all, we.id, 'up');
  const canDown = canMoveExercise(all, we.id, 'down');
  const move = (direction: 'up' | 'down') => {
    dispatch({ type: 'MOVE_EXERCISE', weId: we.id, direction });
    // Vis kortet, hvor det landede
    setTimeout(() => document.getElementById(`ex-${we.id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 30);
  };
  const lastNote = lastExerciseNote(state.history, we.exerciseId);
  // Rekordchance (#417): dagens mest realistiske rekord – vises kun når forslag er slået til
  const showChance = !!state.showHints && !edit;
  const chance = useMemo(
    () => (showChance ? (recordChances(state, we.exerciseId, unit, w.startedAt, we.variation ?? '')[0] ?? null) : null),
    // Genberegn kun når historikken eller øvelsen ændres, ikke ved hvert tastetryk
    [showChance, state.history, state.exercises, we.exerciseId, unit, w.startedAt, we.variation],
  );
  // Back-off (#466): når topsættet er krydset af og der er tomme sæt tilbage
  const backOff = !edit && kind === 'reps' ? backOffFill(state, we.id) : null;
  const backOffPctNow = backOffPct(state, we.exerciseId);
  // "1 topsæt + back-off" fra skabelonen (#467): vis hvad der blev udfyldt automatisk
  const autoBackOff = (() => {
    if (!we.backOff || backOff || kind !== 'reps') return null;
    const top = we.sets.findIndex((s) => s.done && !s.warmup && num(s.weight) > 0 && num(s.reps) > 0);
    const after = top < 0 ? undefined : we.sets.slice(top + 1).find((s) => !s.warmup && num(s.weight) > 0);
    return after ? { weight: num(after.weight), reps: after.reps } : null;
  })();
  const store = useStore();
  const [noteOpen, setNoteOpen] = useState(!!we.note);
  const [noteDraft, setNoteDraft] = useState(we.note ?? '');
  const name = ex?.name ?? 'Ukendt øvelse';
  const [restOpen, setRestOpen] = useState(false);
  const [swapOpen, setSwapOpen] = useState(false);
  // Variant (#480): "Bænkpres · Pause"
  const [variationOpen, setVariationOpen] = useState(false);
  const variation = cleanVariation(we.variation);
  // Løftetempo (#562): "Tempo 3-1-1-0" og metronomen "▶ Tempo"
  const [tempoOpen, setTempoOpen] = useState(false);
  const [metronomeOpen, setMetronomeOpen] = useState(false);
  const tempo = formatTempo(we.tempo);
  const showTempo = !!tempo || kind === 'reps';
  // Teknik-tips (#339): "?" vises kun når øvelsen har tips
  const cues = exerciseCues(state, we.exerciseId);
  const [cuesOpen, setCuesOpen] = useState(false);
  // Øvelsen fra skabelonen før byttet (#128) – null = ikke byttet, eller valget er truffet
  const [swappedFrom, setSwappedFrom] = useState<string | null>(null);
  const [savedInTemplate, setSavedInTemplate] = useState(false);
  const { state: live, dispatch: liveDispatch } = useStore();
  const askTemplate =
    !edit && !!swappedFrom && swappedFrom !== we.exerciseId && canSwapInTemplate(live, w.templateId, swappedFrom);
  const templateName = live.templates.find((t) => t.id === w.templateId)?.name ?? '';
  const restLabel = formatRest(restFor(live, we.exerciseId));
  // Reel pause før hvert afkrydset sæt (#316)
  const restBefore = new Map(actualRests(w).filter((r) => r.weId === we.id).map((r) => [r.setId, r.seconds]));
  // Hurtigt kig (#621): tryk på navnet → seneste 3 gange, bedste sæt og 1RM-linje
  const [peekOpen, setPeekOpen] = useState(false);
  const [fullOpen, setFullOpen] = useState(false);
  // Skånetilstand (#814): en øvelse, som en aktiv skade rammer
  const injury = !edit ? injuryFlag(live, we.exerciseId, Date.now(), w.exercises.map((e) => e.exerciseId)) : null;

  return (
    <article className="ex-block" id={`ex-${we.id}`} aria-label={ex?.name}>
      <header>
        <h3>
          {!edit && ex ? (
            <button className="peek-name" aria-label={`Kig på ${name}`} onClick={() => setPeekOpen(true)}>
              {name}
            </button>
          ) : (
            name
          )}
          {vsStatus && <VsMark status={vsStatus} />}
          <button
            className={`variation-btn${variation ? ' on' : ''}`}
            aria-label={variation ? `Variant for ${name}: ${variation}` : `Variant for ${name}`}
            onClick={() => setVariationOpen(true)}
          >
            {variation ? `· ${variation}` : '+ variant'}
          </button>
          {showTempo && (
            <button
              className={`variation-btn tempo-btn${tempo ? ' on' : ''}`}
              aria-label={tempo ? `Tempo for ${name}: ${tempo}` : `Tempo for ${name}`}
              onClick={() => setTempoOpen(true)}
            >
              {tempo ? `Tempo ${tempo}` : '+ tempo'}
            </button>
          )}
        </h3>
        {cues.length > 0 && (
          <button className="btn-ghost small cues-btn" aria-label={`Teknik for ${name}`} onClick={() => setCuesOpen(true)}>
            ?
          </button>
        )}
        {!edit && ex && (
          <button className="btn-ghost small rest-btn" aria-label={`Pause for ${name}: ${restLabel}`} onClick={() => setRestOpen(true)}>
            ⏱ {restLabel}
          </button>
        )}
        <button
          className="btn-ghost small"
          aria-expanded={noteOpen}
          aria-label={`Note til ${name}`}
          onClick={() => setNoteOpen((o) => !o)}
        >
          Note
        </button>
        <button className="btn-ghost small" aria-label={`Byt ${name}`} onClick={() => setSwapOpen(true)}>
          Byt
        </button>
        <ConfirmButton className="btn-ghost small" confirmText="Fjern?" onConfirm={() => dispatch({ type: 'REMOVE_EXERCISE', weId: we.id })}>
          Fjern
        </ConfirmButton>
      </header>
      {injury && (
        <div className="injury-flag" role="group" aria-label={`Skånes: ${name}`}>
          <span>🩹 Skånes ({injury.label})</span>
          {injury.swap && (
            <button className="btn-secondary small" onClick={() => dispatch({ type: 'SWAP_EXERCISE', weId: we.id, exerciseId: injury.swap!.id })}>
              Byt til {injury.swap.name}
            </button>
          )}
          <button className="btn-ghost small" aria-label={`Andre øvelser i stedet for ${name}`} onClick={() => setSwapOpen(true)}>
            Andre
          </button>
          <button className="btn-ghost small" aria-label={`Spring ${name} over`} onClick={() => liveDispatch({ type: 'SKIP_INJURED_EXERCISE', weId: we.id })}>
            Spring over
          </button>
        </div>
      )}
      {peekOpen && ex && (
        <PeekSheet
          ex={ex}
          onClose={() => setPeekOpen(false)}
          onOpenFull={() => {
            setPeekOpen(false);
            setFullOpen(true);
          }}
        />
      )}
      {fullOpen && ex && <ExerciseDetail ex={ex} onClose={() => setFullOpen(false)} />}
      {cuesOpen && (
        <Modal title={`Teknik: ${name}`} onClose={() => setCuesOpen(false)}>
          <ul className="cues-list">
            {cues.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        </Modal>
      )}
      {variationOpen && (
        <VariationSheet
          name={name}
          exerciseId={we.exerciseId}
          current={variation}
          onClose={() => setVariationOpen(false)}
          onPick={(v) => {
            dispatch({ type: 'SET_EXERCISE_VARIATION', weId: we.id, variation: v });
            setVariationOpen(false);
          }}
        />
      )}
      {tempo && !edit && (
        <button className="btn-secondary small tempo-play" onClick={() => { unlockAudio(); setMetronomeOpen(true); }}>
          ▶ Tempo
        </button>
      )}
      {tempoOpen && (
        <TempoSheet
          name={name}
          current={tempo}
          onClose={() => setTempoOpen(false)}
          onSave={(t) => {
            dispatch({ type: 'SET_EXERCISE_TEMPO', weId: we.id, tempo: t });
            setTempoOpen(false);
          }}
        />
      )}
      {metronomeOpen && tempo && (
        <TempoMetronome
          name={name}
          tempo={tempo}
          onClose={() => setMetronomeOpen(false)}
          onFill={(reps) => {
            dispatch({ type: 'FILL_TEMPO_REPS', weId: we.id, reps });
            setMetronomeOpen(false);
          }}
        />
      )}
      {restOpen && <RestPicker exerciseId={we.exerciseId} onClose={() => setRestOpen(false)} />}
      {swapOpen && (
        <SwapPicker
          exerciseId={we.exerciseId}
          workout={w}
          onClose={() => setSwapOpen(false)}
          onPick={(exerciseId) => {
            dispatch({ type: 'SWAP_EXERCISE', weId: we.id, exerciseId });
            setSwappedFrom((f) => f ?? we.exerciseId);
            setSavedInTemplate(false);
            setSwapOpen(false);
          }}
        />
      )}
      {askTemplate && (
        <div className="swap-ask" role="group" aria-label="Gem byttet">
          <span>
            {exerciseById(swappedFrom!)?.name} → {name}. Også i skabelonen "{templateName}"?
          </span>
          <button className="btn-ghost small" onClick={() => setSwappedFrom(null)}>
            Kun i dag
          </button>
          <button
            className="btn-primary small"
            onClick={() => {
              liveDispatch({ type: 'SWAP_IN_TEMPLATE', templateId: w.templateId!, fromExerciseId: swappedFrom!, toExerciseId: we.exerciseId });
              setSwappedFrom(null);
              setSavedInTemplate(true);
            }}
          >
            Gem i skabelonen
          </button>
        </div>
      )}
      {savedInTemplate && (
        <p className="swap-saved" role="status">
          ✓ Gemt i skabelonen "{templateName}"
        </p>
      )}
      {hint && <HintButton weId={we.id} hint={hint} />}
      {chance && (
        <p className="record-chance" data-testid="record-chance">
          {recordChanceBeaten(we, chance) ? (
            <>🏆 Rekordchance: <strong>✓ Slået!</strong></>
          ) : (
            <>🏆 Rekordchance: {recordChanceText(chance, bw, unit)}</>
          )}
        </p>
      )}
      {!edit && <StallHint we={we} />}
      {sideHint && <p className="side-hint">↔ {sideHint}</p>}
      {lastNote && <p className="last-note">📝 Sidst: {lastNote.note}</p>}
      {noteOpen && (
        <textarea
          className="note-input"
          aria-label={`Skriv note til ${name}`}
          placeholder="Fx sædehøjde 4"
          maxLength={NOTE_MAX}
          rows={2}
          value={noteDraft}
          onChange={(e) => {
            setNoteDraft(e.target.value);
            dispatch({ type: 'SET_EXERCISE_NOTE', weId: we.id, note: e.target.value });
          }}
        />
      )}
      {bwMissing && <p className="muted bw-hint">Angiv din kropsvægt i Profil for at tælle den med</p>}
      <table className="sets">
        <thead>
          <tr>
            <th>Sæt</th>
            <th>Forrige</th>
            {kind === 'reps' && (
              <>
                <th>{bw ? `+${unit}` : unit}</th>
                <th>{oneSide ? 'V / H' : 'Reps'}</th>
                {showRpe && <th>{effortName(effortScale)}</th>}
              </>
            )}
            {kind === 'time' && <th colSpan={2}>Sek.</th>}
            {kind === 'distance' && (
              <>
                <th>Meter</th>
                <th>Tid</th>
              </>
            )}
            <th aria-label="Udført">✓</th>
          </tr>
        </thead>
        <tbody>
          {we.sets.map((s, idx) => {
            // Opvarmning ("O") og drop-sæt ("D") nummereres for sig, så arbejdssæt beholder 1, 2, 3 … (#244)
            const label = setLabel(we.sets, idx);
            const i = label.no - 1;
            const what = label.kind === 'warmup' ? 'opvarmning' : label.kind === 'drop' ? 'drop-sæt' : 'sæt';
            const p = label.kind === 'work' ? prev[i] : undefined;
            const records = s.done ? recordsBrokenBy(state, we.exerciseId, s) : [];
            // Tastefejl-tjek (#444): "Mente du 80 kg?" under et afkrydset sæt, der ligner en tastefejl
            const typo = s.done && kind === 'reps' ? suspectSet(state, we.exerciseId, s, w.startedAt) : null;
            const isNext = !s.done && jump?.weId === we.id && jump.setId === s.id;
            // Nedtælling (#554): målet for tidssæt (skabelon eller sidste gang) og den kørende nedtælling
            const target = kind === 'time' && !edit && !s.done ? setTargetSeconds(state, we, s.id) : null;
            const cd = countdown(s, target, now);
            return (
              <Fragment key={s.id}>
              <tr
                id={`set-${we.id}-${s.id}`}
                className={`${s.done ? 'done' : ''} ${s.warmup ? 'warmup' : ''} ${s.tag ? `tag-${s.tag}` : ''} ${isNext ? 'next-set' : ''}`}
                aria-current={isNext ? 'step' : undefined}
                onPointerDown={() => {
                  // Et tryk på et andet sæt fjerner fremhævningen (#390)
                  if (jump && !isNext) setJump?.(null);
                }}
              >
                <td className="set-no-cell">
                  <button
                    className="set-no"
                    title="Mærke eller slet sæt"
                    aria-label={`Valg for ${what} ${i + 1}`}
                    aria-haspopup="dialog"
                    onClick={() => setMenuFor(s.id)}
                  >
                    {label.text}
                  </button>
                  {menuFor === s.id && (
                    <SetMenu
                      title={`${what[0].toUpperCase()}${what.slice(1)} ${i + 1}`}
                      deleteLabel={`Slet ${what} ${i + 1}`}
                      warmup={!!s.warmup}
                      tag={s.tag}
                      onClose={() => setMenuFor(null)}
                      onWarmup={() => dispatch({ type: 'SET_SET_WARMUP', weId: we.id, setId: s.id, warmup: true })}
                      onTag={(tag) => {
                        if (s.warmup) dispatch({ type: 'SET_SET_WARMUP', weId: we.id, setId: s.id, warmup: false });
                        dispatch({ type: 'SET_SET_TAG', weId: we.id, setId: s.id, tag });
                      }}
                      onAddDrop={() => dispatch({ type: 'ADD_DROP_SET', weId: we.id, setId: s.id })}
                      onNote={() => setNoteFor(s.id)}
                      hasNote={!!s.note}
                      onDelete={() => dispatch({ type: 'REMOVE_SET', weId: we.id, setId: s.id })}
                    />
                  )}
                  {s.note && (
                    <button
                      className="set-note-badge"
                      title={s.note}
                      aria-label={`Note på ${what} ${i + 1}: ${s.note}`}
                      onClick={() => setNoteFor(s.id)}
                    >
                      💬
                    </button>
                  )}
                  {noteFor === s.id && (
                    <SetNoteSheet
                      title={`${what} ${i + 1}`}
                      note={s.note}
                      onChange={(note) => dispatch({ type: 'SET_SET_NOTE', weId: we.id, setId: s.id, note })}
                      onClose={() => setNoteFor(null)}
                    />
                  )}
                </td>
                <td className="prev">
                  {p ? prevText(p, kind, bw, unit) : '–'}
                  {p?.note && (
                    <span className="prev-note" role="img" title={p.note} aria-label={`Note sidst ${what} ${i + 1}: ${p.note}`}>
                      {' '}💬
                    </span>
                  )}
                </td>
                {kind === 'time' && (
                  <>
                    <td>
                      <input
                        inputMode="numeric"
                        aria-label={`Sekunder ${what} ${i + 1}`}
                        placeholder={target !== null ? `Mål ${target} s` : p?.seconds || ''}
                        className={cd ? `countdown-field ${cd.over > 0 ? 'over' : ''}` : undefined}
                        value={cd ? countdownText(cd) : s.timerStartedAt ? String(stopwatchSeconds(s, now)) : (s.seconds ?? '')}
                        readOnly={!!s.timerStartedAt}
                        onChange={(e) => dispatch({ type: 'UPDATE_SET', weId: we.id, setId: s.id, patch: { seconds: e.target.value } })}
                      />
                    </td>
                    <td>
                      {!edit && !s.done && (
                        <button
                          className={`stopwatch ${s.timerStartedAt ? 'running' : ''}`}
                          aria-label={`${s.timerStartedAt ? 'Stop' : 'Start'} stopur ${what} ${i + 1}`}
                          onClick={() =>
                            dispatch({
                              type: s.timerStartedAt ? 'STOP_SET_TIMER' : 'START_SET_TIMER',
                              weId: we.id,
                              setId: s.id,
                              now: Date.now(),
                            })
                          }
                        >
                          {s.timerStartedAt ? '■ Stop' : '▶ Start'}
                        </button>
                      )}
                    </td>
                  </>
                )}
                {kind === 'distance' && (
                  <>
                    <td>
                      <input
                        inputMode="decimal"
                        aria-label={`Meter ${what} ${i + 1}`}
                        placeholder={p?.meters || ''}
                        value={s.meters ?? ''}
                        onChange={(e) => dispatch({ type: 'UPDATE_SET', weId: we.id, setId: s.id, patch: { meters: e.target.value } })}
                      />
                    </td>
                    <td>
                      <ClockInput
                        label={`Tid ${what} ${i + 1}`}
                        seconds={s.seconds ?? ''}
                        placeholder={p?.seconds ? formatClock(num(p.seconds)) : 'm:ss'}
                        onChange={(sec) => dispatch({ type: 'UPDATE_SET', weId: we.id, setId: s.id, patch: { seconds: sec } })}
                      />
                    </td>
                  </>
                )}
                {kind === 'reps' && (
                <>
                <td className={stepButtons ? 'weight-cell' : undefined}>
                  {stepButtons && (
                    <button
                      type="button"
                      className="step-btn"
                      aria-label={`${what[0].toUpperCase()}${what.slice(1)} ${i + 1}: \u2212${stepText}`}
                      onClick={() => dispatch({ type: 'BUMP_WEIGHT', weId: we.id, setId: s.id, dir: -1 })}
                    >
                      −
                    </button>
                  )}
                  <WeightInput
                    inputMode={bw ? 'text' : 'decimal'}
                    label={`${bw ? 'Ekstra vægt' : 'Vægt'} ${what} ${i + 1}`}
                    unit={unit}
                    placeholder={(p && weightInputText(p.weight, unit)) || (bw ? 'KV' : '')}
                    weight={s.weight}
                    onChange={(weight) => dispatch({ type: 'UPDATE_SET', weId: we.id, setId: s.id, patch: { weight } })}
                  />
                  {stepButtons && (
                    <button
                      type="button"
                      className="step-btn"
                      aria-label={`${what[0].toUpperCase()}${what.slice(1)} ${i + 1}: +${stepText}`}
                      onClick={() => dispatch({ type: 'BUMP_WEIGHT', weId: we.id, setId: s.id, dir: 1 })}
                    >
                      +
                    </button>
                  )}
                </td>
                {oneSide ? (
                  <td className="side-reps">
                    <input
                      inputMode="numeric"
                      aria-label={`Reps venstre ${what} ${i + 1}`}
                      placeholder={p ? (p.repsLeft ?? p.reps) : formatRepRange(we) || 'V'}
                      value={s.repsLeft ?? s.reps}
                      onChange={(e) =>
                        dispatch({ type: 'UPDATE_SET', weId: we.id, setId: s.id, patch: sideRepsPatch(s, 'left', e.target.value) })
                      }
                    />
                    <input
                      inputMode="numeric"
                      aria-label={`Reps højre ${what} ${i + 1}`}
                      placeholder={p ? (p.repsRight ?? p.reps) : formatRepRange(we) || 'H'}
                      value={s.repsRight ?? s.reps}
                      onChange={(e) =>
                        dispatch({ type: 'UPDATE_SET', weId: we.id, setId: s.id, patch: sideRepsPatch(s, 'right', e.target.value) })
                      }
                    />
                  </td>
                ) : (
                <td>
                  <input
                    inputMode="numeric"
                    aria-label={`Reps ${what} ${i + 1}`}
                    placeholder={p?.reps || formatRepRange(we) || ''}
                    value={s.reps}
                    onChange={(e) => dispatch({ type: 'UPDATE_SET', weId: we.id, setId: s.id, patch: { reps: e.target.value } })}
                  />
                </td>
                )}
                {showRpe && (
                  <td>
                    <RpeInput
                      key={effortScale}
                      label={`${effortName(effortScale)} ${what} ${i + 1}`}
                      value={s.rpe}
                      scale={effortScale}
                      onChange={(rpe) => dispatch({ type: 'UPDATE_SET', weId: we.id, setId: s.id, patch: { rpe } })}
                    />
                  </td>
                )}
                </>
                )}
                <td>
                  <button
                    className={`tick ${s.done ? 'on' : ''}`}
                    aria-label={`Udført ${what} ${i + 1}`}
                    aria-pressed={s.done}
                    onClick={() => tick(s)}
                  >
                    ✓
                  </button>
                </td>
              </tr>
              {cd && (
                <tr className="countdown-row">
                  <td colSpan={5}>
                    <span
                      role="timer"
                      aria-label={`Nedtælling ${what} ${i + 1}`}
                      className={`countdown-big ${cd.over > 0 ? 'over' : ''}`}
                    >
                      {countdownText(cd)}
                    </span>
                    <span className="countdown-sub">{cd.over > 0 ? `Mål ${target} s nået – hold ud!` : `af ${target} s`}</span>
                  </td>
                </tr>
              )}
              {s.done && restBefore.has(s.id) && (
                <tr className="rest-row">
                  <td colSpan={showRpe && kind === 'reps' ? 6 : 5}>hvilede {formatClock(restBefore.get(s.id)!)}</td>
                </tr>
              )}
              {typo && (
                <tr className="typo-row">
                  <td colSpan={showRpe && kind === 'reps' ? 6 : 5}>
                    <span className="typo-q">Mente du {suspectSuggestionText(typo, unit)}?</span>
                    <span className="typo-actions">
                      <button
                        className="btn-secondary small"
                        onClick={() => dispatch({ type: 'UPDATE_SET', weId: we.id, setId: s.id, patch: suspectFixPatch(typo) })}
                      >
                        Ret til {suspectSuggestionText(typo, unit)}
                      </button>
                      <button className="btn-ghost small" onClick={() => dispatch({ type: 'CONFIRM_SET', weId: we.id, setId: s.id })}>
                        Det er rigtigt
                      </button>
                    </span>
                  </td>
                </tr>
              )}
              {records.length > 0 && !typo && (
                <tr className="pr-row">
                  <td colSpan={showRpe && kind === 'reps' ? 6 : 5}>
                    <span role="img" aria-label={recordText(records, s.weight, bw, unit)}>
                      🏆
                    </span>{' '}
                    {recordText(records, s.weight, bw, unit)}
                  </td>
                </tr>
              )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      {autoBackOff && (
        <p className="back-off-auto muted" role="status">
          Back-off udfyldt: {formatWeight(autoBackOff.weight, unit)} × {autoBackOff.reps}
        </p>
      )}
      {backOff && (
        <div className="back-off" data-testid="back-off">
          <button className="btn-secondary small" onClick={() => dispatch({ type: 'FILL_BACK_OFF', weId: we.id })}>
            Back-off −{backOffPctNow} %
          </button>
          <span className="back-off-preview">
            {formatWeight(backOff.weight, unit)} × {backOff.reps}
          </span>
          <select
            aria-label={`Back-off-procent for ${name}`}
            value={backOffPctNow}
            onChange={(e) => store.dispatch({ type: 'SET_BACK_OFF_PCT', exerciseId: we.exerciseId, pct: Number(e.target.value) })}
          >
            {BACK_OFF_PCTS.map((p) => (
              <option key={p} value={p}>
                −{p} %
              </option>
            ))}
          </select>
        </div>
      )}
      <button className="btn-secondary wide small" onClick={() => dispatch({ type: 'ADD_SET', weId: we.id })}>
        + Tilføj sæt
      </button>
      <div className="ex-actions">
        {/* Maskinen er optaget (#628): vent med øvelsen og tag den senere */}
        {!edit && we.sets.some((s) => !s.done) && (
          <button
            className="btn-ghost small"
            aria-label={`Flyt ${name} til senere`}
            title="Maskinen er optaget – tag øvelsen senere"
            onClick={() => liveDispatch({ type: 'PARK_EXERCISE', weId: we.id })}
          >
            ⏭ Senere
          </button>
        )}
        {canUp && (
          <button className="btn-ghost small move-btn" aria-label={`Flyt ${name} op`} onClick={() => move('up')}>
            ↑
          </button>
        )}
        {canDown && (
          <button className="btn-ghost small move-btn" aria-label={`Flyt ${name} ned`} onClick={() => move('down')}>
            ↓
          </button>
        )}
        {canLink && (
          <button className="btn-ghost small" onClick={() => dispatch({ type: 'LINK_SUPERSET', weId: we.id })}>
            Supersæt med næste
          </button>
        )}
        {we.supersetId && (
          <button className="btn-ghost small" onClick={() => dispatch({ type: 'UNLINK_SUPERSET', weId: we.id })}>
            Fjern fra supersæt
          </button>
        )}
      {isBarbell && (
        <button
          className="btn-ghost small"
          onClick={() => {
            const base = warmupBaseWeight(state.history, we);
            setWarmupMsg(!base);
            if (base) dispatch({ type: 'ADD_WARMUP_SETS', weId: we.id });
          }}
        >
          {we.sets.some((x) => x.warmup) ? 'Beregn opvarmning igen' : 'Tilføj opvarmning'}
        </button>
      )}
      </div>
      {warmupMsg && !warmupBaseWeight(state.history, we) && (
        <p className="warmup-msg" role="status">
          Skriv vægten i sæt 1 først – så beregnes opvarmningen ud fra den.
        </p>
      )}
    </article>
  );
}

function RestBar() {
  const { state, dispatch } = useStore();
  const now = useNow(!!state.rest);
  if (!state.rest) return null;
  const left = state.rest.endsAt - now;
  if (left <= 0) {
    return (
      <div className="rest done" role="status">
        <span>Pausen er slut 💪</span>
        <button className="btn-ghost small" onClick={() => dispatch({ type: 'SKIP_REST' })}>
          OK
        </button>
      </div>
    );
  }
  const pct = Math.min(100, (left / (state.rest.total * 1000)) * 100);
  return (
    <div className="rest" role="status" aria-label="Pausetimer">
      <div className="rest-fill" style={{ width: `${pct}%` }} />
      <button className="btn-ghost small" onClick={() => dispatch({ type: 'ADJUST_REST', delta: -15 })}>
        −15
      </button>
      <span className="rest-time">{formatDuration(left + 999)}</span>
      <button className="btn-ghost small" onClick={() => dispatch({ type: 'ADJUST_REST', delta: 15 })}>
        +15
      </button>
      <button className="btn-ghost small" onClick={() => dispatch({ type: 'SKIP_REST' })}>
        Spring over
      </button>
    </div>
  );
}

/** Note til hele træningen (fx "sov dårligt") – vises på kortet i Historik */
function WorkoutNote() {
  const { w, send: dispatch } = useWorkout();
  // Lokal kladde, så mellemrum mens man skriver ikke forsvinder (noten renses i reduceren)
  const [draft, setDraft] = useState(w.note ?? '');
  return (
    <label className="workout-note">
      <span>Note til træningen</span>
      <textarea
        className="note-input"
        placeholder="Fx sov dårligt, ny PR-dag …"
        maxLength={NOTE_MAX}
        rows={2}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          dispatch({ type: 'SET_WORKOUT_NOTE', note: e.target.value });
        }}
      />
    </label>
  );
}
