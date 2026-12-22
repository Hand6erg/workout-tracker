import { CuesSection } from '../components/CuesSection';
import { StrengthChart } from '../components/StrengthChart';
import { useMemo, useState } from 'react';
import { GoalsSection } from '../components/GoalsSection';
import { LifetimeCard } from '../components/LifetimeCard';
import { PercentTable } from '../components/PercentTable';
import { OneRmCalcButton } from '../components/OneRmCalc';
import { RepMaxTable } from '../components/RepMaxTable';
import { RestControls } from '../components/RestPicker';
import { WeightStepSection } from '../components/WeightStepSection';
import { MergeSheet } from '../components/MergeSheet';
import { EquipmentFilter } from '../components/EquipmentFilter';
import { DuplicateCard } from '../components/DuplicateCard';
import { Chips, ConfirmButton, Empty, Modal } from '../components/ui';
import {
  exerciseHistory,
  historyForVariation,
  variationsUsed,
  tempoSuffix,
  setNoteLabel,
  formatEffort,
  effortScaleOf,
  exerciseKind,
  formatClock,
  formatWeight,
  formatSet,
  sideBalance,
  sideBalanceText,
  setTagSuffix,
  isBodyweightReps,
  num,
  personalRecords,
  uid,
  defaultPattern,
  exercisePattern,
  forgottenExercises,
  musclesOf,
  musclesText,
  searchExercises,
  hiddenExercises,
  searchHint,
  keyLiftsOf,
  MAX_KEY_LIFTS,
  MOVEMENT_PATTERNS,
  PATTERN_NAMES,
  type PersonalRecords,
  exerciseInjury,
  injuryEndText,
} from '../lib/logic';
import { useStore, useUnit } from '../lib/store';
import { EQUIPMENT, MUSCLES, type Equipment, type Exercise, type ExerciseKind, type MovementPattern, type Muscle } from '../lib/types';

const KIND_LABEL: Record<ExerciseKind, string> = { reps: 'Vægt × reps', time: 'Tid', distance: 'Distance' };

const FAVORITES = 'Favoritter';
const FORGOTTEN = 'Ikke trænet længe';
type Filter = Muscle | typeof FAVORITES | typeof FORGOTTEN;

const shortDate = new Intl.DateTimeFormat('da-DK', { day: 'numeric', month: 'short' });

export function ExercisesView() {
  const { state } = useStore();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter | null>(null);
  const [equipment, setEquipment] = useState<Equipment | null>(null);
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const list = useMemo(() => {
    const favs = new Set(state.favorites ?? []);
    const match = (e: Exercise) =>
      (filter === FAVORITES ? favs.has(e.id) : !filter || e.muscle === filter) && (!equipment || e.equipment === equipment);
    // Tilgivende søgning (#611): bedste match først; uden søgning alfabetisk
    // Skjulte øvelser (#653) står kun i listen, når man søger efter dem
    const searching = !!query.trim();
    const hits = searchExercises(state, query).filter((h) => match(h.exercise) && (searching || !h.exercise.hidden));
    if (!query.trim()) hits.sort((a, b) => a.exercise.name.localeCompare(b.exercise.name, 'da'));
    return hits;
  }, [state, query, filter, equipment]);

  const open = state.exercises.find((e) => e.id === openId);
  const hidden = hiddenExercises(state);

  return (
    <div className="page">
      <div className="row-between">
        <h1>Øvelser</h1>
        <button className="btn-secondary small" onClick={() => setCreating(true)}>
          + Ny
        </button>
      </div>
      <DuplicateCard />
      <input className="search" type="search" placeholder="Søg" value={query} onChange={(e) => setQuery(e.target.value)} />
      <Chips<Filter> options={[FAVORITES, FORGOTTEN, ...MUSCLES]} value={filter} onChange={setFilter} label="Filtrer øvelser" />
      {filter === FORGOTTEN ? (
        <ForgottenList query={query} onOpen={setOpenId} />
      ) : (
        <>
          <EquipmentFilter value={equipment} onChange={setEquipment} count={list.length} />
          <ul className="list">
            {list.map((h) => {
              const e = h.exercise;
              const hint = searchHint(h);
              return (
              <li key={e.id} className="fav-row">
                <FavoriteButton exerciseId={e.id} name={e.name} />
                <button className="list-row" onClick={() => setOpenId(e.id)}>
                  <span>
                    <strong>{e.name}</strong>
                    {hint && <small className="search-hint">{hint}</small>}
                    <small>
                      {e.muscle} · {e.equipment}
                      {e.custom ? ' · egen' : ''}
                      {e.kind === 'time' || e.kind === 'distance' ? <b className="kind-tag">{KIND_LABEL[e.kind]}</b> : null}
                      {e.hidden ? <b className="kind-tag hidden-tag">skjult</b> : null}
                    </small>
                  </span>
                  <span className="muted">›</span>
                </button>
              </li>
              );
            })}
          </ul>
          {!list.length && (
            <Empty>{filter === FAVORITES && !equipment && !query.trim() ? 'Ingen favoritter endnu – tryk ☆ ved en øvelse.' : 'Ingen øvelser matcher.'}</Empty>
          )}
          {hidden.length > 0 && !query.trim() && <HiddenList hidden={hidden} onOpen={setOpenId} />}
        </>
      )}
      {creating && <NewExercise onClose={() => setCreating(false)} />}
      {open && <ExerciseDetail ex={open} onClose={() => setOpenId(null)} onOpen={setOpenId} />}
    </div>
  );
}

/** "Vis skjulte (n)" (#653): de skjulte øvelser nederst i listen, hver med "Vis igen" */
function HiddenList({ hidden, onOpen }: { hidden: Exercise[]; onOpen: (id: string) => void }) {
  const { dispatch } = useStore();
  const sorted = [...hidden].sort((a, b) => a.name.localeCompare(b.name, 'da'));
  return (
    <details className="dropped hidden-list">
      <summary>Vis skjulte ({hidden.length})</summary>
      <ul className="list" aria-label="Skjulte øvelser">
        {sorted.map((e) => (
          <li key={e.id} className="dropped-row">
            <button className="link-like" onClick={() => onOpen(e.id)}>
              {e.name}
            </button>
            <button
              className="btn-secondary small"
              aria-label={`Vis ${e.name} igen`}
              onClick={() => dispatch({ type: 'SET_EXERCISE_HIDDEN', exerciseId: e.id, hidden: false })}
            >
              Vis igen
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** "Ikke trænet længe" (#451): tidligere faste øvelser, der ikke er lavet i 4+ uger, og de droppede øvelser */
function ForgottenList({ query, onOpen }: { query: string; onOpen: (id: string) => void }) {
  const { state, dispatch } = useStore();
  const now = Date.now();
  const byId = new Map(state.exercises.map((e) => [e.id, e]));
  const found = new Set(searchExercises(state, query).map((h) => h.exercise.id));
  const matches = (id: string) => found.has(id);
  const list = forgottenExercises(state, now).filter((x) => matches(x.exerciseId));
  const dropped = (state.droppedExercises ?? []).filter((id) => byId.has(id));
  return (
    <>
      {list.length ? (
        <ul className="list" aria-label="Ikke trænet længe">
          {list.map((x) => {
            const e = byId.get(x.exerciseId)!;
            return (
              <li key={x.exerciseId} className="forgotten-row">
                <button className="list-row" onClick={() => onOpen(x.exerciseId)}>
                  <span>
                    <strong>{e.name}</strong>
                    <small>
                      {x.weeksAgo} uger siden · {x.times} gange
                    </small>
                  </span>
                  <span className="muted">›</span>
                </button>
                <ConfirmButton
                  className="btn-secondary small"
                  confirmText="Tryk igen for at droppe"
                  onConfirm={() => dispatch({ type: 'DROP_EXERCISE', exerciseId: x.exerciseId })}
                >
                  Jeg har droppet den
                </ConfirmButton>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty>{query.trim() ? 'Ingen øvelser matcher.' : 'Ingen glemte øvelser – flot!'}</Empty>
      )}
      {dropped.length > 0 && (
        <details className="dropped">
          <summary>Droppede øvelser ({dropped.length})</summary>
          <ul className="list" aria-label="Droppede øvelser">
            {dropped.map((id) => (
              <li key={id} className="dropped-row">
                <span>{byId.get(id)!.name}</span>
                <button
                  className="btn-secondary small"
                  aria-label={`Fortryd ${byId.get(id)!.name}`}
                  onClick={() => dispatch({ type: 'UNDROP_EXERCISE', exerciseId: id })}
                >
                  Fortryd
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

/** ☆/★ – marker en øvelse som favorit (#191). `name` gives med i listen, så hver knap har sit eget navn. */
export function FavoriteButton({ exerciseId, name, big }: { exerciseId: string; name?: string; big?: boolean }) {
  const { state, dispatch } = useStore();
  const on = (state.favorites ?? []).includes(exerciseId);
  const label = (on ? 'Fjern favorit' : 'Favorit') + (name ? ` ${name}` : '');
  return (
    <button
      className={`fav-btn ${on ? 'on' : ''} ${big ? 'big' : ''}`}
      aria-label={label}
      aria-pressed={on}
      onClick={() => dispatch({ type: 'TOGGLE_FAVORITE', exerciseId })}
    >
      {on ? '★' : '☆'}
      {big && <span>{on ? ' Favorit' : ' Gør til favorit'}</span>}
    </button>
  );
}

/** "Skån øvelsen" / "Skånes – Rask igen" på øvelsessiden (#813) */
function SpareExerciseButton({ exerciseId }: { exerciseId: string }) {
  const { state, dispatch } = useStore();
  const injury = exerciseInjury(state, exerciseId, Date.now());
  return (
    <section className="spare-exercise" aria-label="Skån øvelse">
      {injury ? (
        <>
          <p className="muted">
            🩹 Skånes · {injuryEndText(injury)}
            {injury.note ? ` · ${injury.note}` : ''}
          </p>
          <button className="btn-secondary" onClick={() => dispatch({ type: 'END_INJURY', id: injury.id, now: Date.now() })}>
            Skånes – Rask igen
          </button>
        </>
      ) : (
        <button className="btn-secondary" onClick={() => dispatch({ type: 'ADD_INJURY', injury: { exerciseId }, now: Date.now() })}>
          🩹 Skån øvelsen
        </button>
      )}
    </section>
  );
}

/** "📌 Fastgør på forsiden" / "Fjern fra forsiden" – op til 3 nøgleløft på startskærmen (#684) */
function KeyLiftPinButton({ exerciseId }: { exerciseId: string }) {
  const { state, dispatch } = useStore();
  const pinned = keyLiftsOf(state);
  const on = pinned.includes(exerciseId);
  const full = !on && pinned.length >= MAX_KEY_LIFTS;
  return (
    <div className="key-lift-pin">
      <button
        className="btn-secondary small"
        aria-pressed={on}
        disabled={full}
        aria-describedby={full ? 'key-lift-full' : undefined}
        onClick={() => dispatch({ type: on ? 'UNPIN_KEY_LIFT' : 'PIN_KEY_LIFT', exerciseId })}
      >
        {on ? 'Fjern fra forsiden' : '📌 Fastgør på forsiden'}
      </button>
      {full && (
        <p id="key-lift-full" className="muted small-note">
          Du kan fastgøre op til {MAX_KEY_LIFTS} løft
        </p>
      )}
    </div>
  );
}

export function NewExercise({ onClose, initialName = '', onSaved }: { onClose: () => void; initialName?: string; onSaved?: (id: string) => void }) {
  const { dispatch } = useStore();
  const [name, setName] = useState(initialName);
  const [muscle, setMuscle] = useState<Muscle>('Bryst');
  const [equipment, setEquipment] = useState<Equipment>('Stang');
  const [kind, setKind] = useState<ExerciseKind>('reps');
  // Bevægelse (#369): følger muskelgruppen, indtil brugeren selv vælger
  const [pickedPattern, setPickedPattern] = useState<MovementPattern | null>(null);
  const pattern = pickedPattern ?? defaultPattern(muscle, name);
  // Sekundære muskler (#570): den primære kan aldrig også være sekundær
  const [secondary, setSecondary] = useState<Muscle[]>([]);
  const helpers = secondary.filter((m) => m !== muscle);

  const save = () => {
    if (!name.trim()) return;
    const id = uid();
    dispatch({ type: 'ADD_CUSTOM_EXERCISE', id, name, muscle, equipment, kind, pattern, secondaryMuscles: helpers });
    onSaved?.(id);
    onClose();
  };

  return (
    <Modal
      title="Ny øvelse"
      onClose={onClose}
      footer={
        <button className="btn-primary wide" disabled={!name.trim()} onClick={save}>
          Gem øvelse
        </button>
      }
    >
      <label className="field">
        Navn
        <input value={name} onChange={(e) => setName(e.target.value)} autoFocus placeholder="Fx Hip thrust" />
      </label>
      <label className="field">
        Muskelgruppe
        <select value={muscle} onChange={(e) => setMuscle(e.target.value as Muscle)}>
          {MUSCLES.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      <SecondaryMusclesField primary={muscle} value={helpers} onChange={setSecondary} />
      <PatternField value={pattern} onChange={setPickedPattern} />
      <label className="field">
        Udstyr
        <select value={equipment} onChange={(e) => setEquipment(e.target.value as Equipment)}>
          {EQUIPMENT.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      <label className="field">
        Type
        <select value={kind} onChange={(e) => setKind(e.target.value as ExerciseKind)}>
          {(Object.keys(KIND_LABEL) as ExerciseKind[]).map((k) => (
            <option key={k} value={k}>
              {KIND_LABEL[k]}
            </option>
          ))}
        </select>
      </label>
    </Modal>
  );
}

/** "Sekundære muskler": slå hjælpemuskler til og fra – alle muskler undtagen den primære (#570) */
function SecondaryMusclesField({ primary, value, onChange }: { primary: Muscle; value: Muscle[]; onChange: (m: Muscle[]) => void }) {
  const toggle = (m: Muscle) => onChange(value.includes(m) ? value.filter((x) => x !== m) : [...value, m]);
  return (
    <div className="field secondary-muscles">
      <span id="secondary-muscles-label">Sekundære muskler</span>
      <div className="chips" role="group" aria-labelledby="secondary-muscles-label">
        {MUSCLES.filter((m) => m !== primary).map((m) => (
          <button key={m} type="button" className={`chip${value.includes(m) ? ' on' : ''}`} aria-pressed={value.includes(m)} onClick={() => toggle(m)}>
            {m}
          </button>
        ))}
      </div>
    </div>
  );
}

/** "Bevægelse": pres, træk, ben eller mave – bruges i Balance (#369) */
function PatternField({ value, onChange }: { value: MovementPattern; onChange: (p: MovementPattern) => void }) {
  return (
    <label className="field">
      Bevægelse
      <select value={value} onChange={(e) => onChange(e.target.value as MovementPattern)}>
        {MOVEMENT_PATTERNS.map((p) => (
          <option key={p} value={p}>
            {PATTERN_NAMES[p]}
          </option>
        ))}
      </select>
    </label>
  );
}

/** "Balance" mellem venstre og højre side de sidste 4 uger (#397) – skjult uden data */
function SideBalanceLine({ exerciseId }: { exerciseId: string }) {
  const { state } = useStore();
  const text = sideBalanceText(sideBalance(state.history, exerciseId, Date.now()));
  if (!text) return null;
  return (
    <p className="side-balance" role="status" aria-label="Balance mellem siderne">
      <strong>Balance</strong> {text}
    </p>
  );
}

/** Øvelsens side med rekorder og graf – bruges også fra "Rekorder" i Profil (#164) */
export function ExerciseDetail({ ex, onClose, onOpen }: { ex: Exercise; onClose: () => void; onOpen?: (exerciseId: string) => void }) {
  const unit = useUnit();
  const { state, dispatch } = useStore();
  const [merging, setMerging] = useState(false);
  // Variant-filter (#482): null = "Alle", '' = "Standard", ellers en brugt variant
  const used = variationsUsed(state, ex.id);
  const [filter, setFilter] = useState<string | null>(null);
  const active = filter !== null && filter !== '' && !used.some((v) => v.toLowerCase() === filter.toLowerCase()) ? null : filter;
  const shown = active === null ? state : { ...state, history: historyForVariation(state.history, ex.id, active) };
  const hist = exerciseHistory(shown.history, ex.id, state);
  const pattern = exercisePattern(ex);
  const best = Math.max(0, ...hist.map((h) => h.best1RM));
  const kind = exerciseKind(state, ex.id);
  // Tids- og distanceøvelser måles i sekunder/meter i stedet for 1RM (#136)
  const field = kind === 'time' ? 'seconds' : 'meters';
  const bestOf = (h: (typeof hist)[number]) => Math.max(0, ...h.sets.map((s) => num(s[field] ?? '')));
  const fmt = (n: number) => (kind === 'time' ? `${n} sek.` : `${String(n).replace('.', ',')} m`);

  return (
    <Modal title={ex.name} onClose={onClose}>
      <div className="row-between">
        <p className="muted">
          {ex.muscle} · {PATTERN_NAMES[pattern]} · {ex.equipment}
          {isBodyweightReps(state, ex.id) && (
            <>
              <br />
              <small>Kropsvægt + ekstra vægt</small>
            </>
          )}
        </p>
        <FavoriteButton exerciseId={ex.id} big />
      </div>
      <p className="muscles-line">{musclesText(ex)}</p>
      {kind === 'reps' && <KeyLiftPinButton exerciseId={ex.id} />}
      {ex.custom && (
        <SecondaryMusclesField
          primary={ex.muscle}
          value={musclesOf(ex).secondary}
          onChange={(muscles) => dispatch({ type: 'SET_SECONDARY_MUSCLES', exerciseId: ex.id, muscles, now: Date.now() })}
        />
      )}
      {ex.custom && (
        <PatternField value={pattern} onChange={(p) => dispatch({ type: 'SET_EXERCISE_PATTERN', exerciseId: ex.id, pattern: p })} />
      )}
      {kind === 'reps' && (
        <label className="toggle">
          <input
            type="checkbox"
            checked={ex.unilateral === true}
            onChange={(e) => dispatch({ type: 'SET_EXERCISE_UNILATERAL', exerciseId: ex.id, on: e.target.checked })}
          />
          Én side ad gangen (log reps for venstre og højre)
        </label>
      )}
      {kind === 'reps' && ex.unilateral === true && <SideBalanceLine exerciseId={ex.id} />}
      <CuesSection exerciseId={ex.id} />
      <section className="rest-picker exercise-rest" aria-label="Pause mellem sæt">
        <h3 className="section">⏱ Pause mellem sæt</h3>
        <RestControls exerciseId={ex.id} />
      </section>
      {kind === 'reps' && <WeightStepSection exerciseId={ex.id} />}
      {kind === 'reps' && <GoalsSection exerciseId={ex.id} />}
      <PercentTable exerciseId={ex.id} />
      {kind === 'reps' && <OneRmCalcButton exerciseId={ex.id} />}
      {used.length > 0 && (
        <div className="chips variation-filter" role="group" aria-label="Vis variant">
          {[
            { id: null, label: 'Alle' },
            { id: '', label: 'Standard' },
            ...used.map((v) => ({ id: v, label: v })),
          ].map((c) => (
            <button key={c.id === null ? '*' : `v:${c.id}`} className={`chip${active === c.id ? ' on' : ''}`} aria-pressed={active === c.id} onClick={() => setFilter(c.id)}>
              {c.label}
            </button>
          ))}
        </div>
      )}
      {!hist.length ? (
        <>
          <Empty>Du har ikke lavet denne øvelse endnu.</Empty>
          <Records records={personalRecords(state, ex.id, active)} />
        </>
      ) : (
        <>
          <div className="kpis">
            {kind === 'reps' ? (
              <div>
                <small>Est. 1RM</small>
                <strong data-testid="best-1rm">{formatWeight(best, unit)}</strong>
              </div>
            ) : (
              <div>
                <small>{kind === 'time' ? 'Længste hold' : 'Længste distance'}</small>
                <strong>{fmt(Math.max(0, ...hist.map(bestOf)))}</strong>
              </div>
            )}
            <div>
              <small>Træninger</small>
              <strong>{hist.length}</strong>
            </div>
          </div>
          <LifetimeCard exerciseId={ex.id} />
          <StrengthChart exerciseId={ex.id} history={shown.history} />
          <RepMaxTable exerciseId={ex.id} history={shown.history} />
          <Records records={personalRecords(state, ex.id, active)} />
          <h3 className="section">Historik</h3>
          <ul className="list">
            {hist.map((h) => (
              <li key={h.workoutId} className="list-row static">
                <span>
                  <strong>
                    {shortDate.format(h.date)}
                    {h.variation && <span className="muted"> · {h.variation}</span>}
                    {h.tempo && <span className="muted">{tempoSuffix(h.tempo)}</span>}
                  </strong>
                  <small>
                    {h.sets
                      .map((s) => formatSet(s, isBodyweightReps(state, ex.id), unit) + (formatEffort(s.rpe, effortScaleOf(state)) ? ` @ ${formatEffort(s.rpe, effortScaleOf(state))}` : '') + setTagSuffix(s) + (s.note ? ` (${setNoteLabel(s.note)})` : ''))
                      .join(' · ')}
                  </small>
                </span>
                <span className="muted">{kind === 'reps' ? formatWeight(h.best1RM, unit) : fmt(bestOf(h))}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <SpareExerciseButton exerciseId={ex.id} />
      <section className="hide-exercise" aria-label="Skjul øvelse">
        {ex.hidden ? (
          <>
            <p className="muted">Øvelsen er skjult fra listerne. Historik og rekorder er gemt.</p>
            <button className="btn-secondary" onClick={() => dispatch({ type: 'SET_EXERCISE_HIDDEN', exerciseId: ex.id, hidden: false })}>
              Vis igen
            </button>
          </>
        ) : (
          <>
            <button className="btn-secondary" onClick={() => dispatch({ type: 'SET_EXERCISE_HIDDEN', exerciseId: ex.id, hidden: true })}>
              Skjul øvelsen
            </button>
            <p className="muted small-note">Bruger du den aldrig? Skjul den fra listerne – historik og rekorder beholdes.</p>
          </>
        )}
      </section>
      {ex.custom && (
        <button className="btn-secondary merge-open" onClick={() => setMerging(true)}>
          Slå sammen med …
        </button>
      )}
      {merging && (
        <MergeSheet
          fromId={ex.id}
          onClose={() => setMerging(false)}
          onMerged={(intoId) => {
            setMerging(false);
            if (onOpen) onOpen(intoId);
            else onClose();
          }}
        />
      )}
    </Modal>
  );
}

function Records({ records }: { records: PersonalRecords }) {
  const unit = useUnit();
  const reps = Object.entries(records.repsAtWeight)
    .map(([w, r]) => ({ weight: Number(w), ...r }))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 5);
  const kg = (n: number) => (n > 0 ? formatWeight(n, unit) : 'Kropsvægt');
  return (
    <section aria-label="Rekorder">
      <h3 className="section">🏆 Rekorder</h3>
      {!records.heaviest && !records.best1RM && !reps.length && !records.longestHold && !records.longestDistance ? (
        <Empty>Ingen rekorder endnu</Empty>
      ) : (
        <ul className="list">
          {records.longestHold && (
            <li className="list-row static">
              <span>
                <strong>Længste hold</strong>
                <small>{shortDate.format(records.longestHold.date)}</small>
              </span>
              <span>{records.longestHold.seconds} sek.</span>
            </li>
          )}
          {records.longestDistance && (
            <li className="list-row static">
              <span>
                <strong>Længste distance</strong>
                <small>{shortDate.format(records.longestDistance.date)}</small>
              </span>
              <span>{String(records.longestDistance.meters).replace('.', ',')} m</span>
            </li>
          )}
          {records.fastest && (
            <li className="list-row static">
              <span>
                <strong>Hurtigste tid</strong>
                <small>
                  {formatClock(records.fastest.pace * 500)} pr. 500 m · {shortDate.format(records.fastest.date)}
                </small>
              </span>
              <span>
                {String(records.fastest.meters).replace('.', ',')} m · {formatClock(records.fastest.seconds)}
              </span>
            </li>
          )}
          {records.heaviest && (
            <li className="list-row static">
              <span>
                <strong>Tungeste vægt</strong>
                <small>{shortDate.format(records.heaviest.date)}</small>
              </span>
              <span>
                {formatWeight(records.heaviest.weight, unit)} × {records.heaviest.reps}
              </span>
            </li>
          )}
          {records.best1RM && (
            <li className="list-row static">
              <span>
                <strong>Bedste est. 1RM</strong>
                <small>
                  {formatWeight(records.best1RM.weight, unit)} × {records.best1RM.reps} · {shortDate.format(records.best1RM.date)}
                </small>
              </span>
              <span>{formatWeight(records.best1RM.value, unit)}</span>
            </li>
          )}
          {reps.map((r) => (
            <li key={r.weight} className="list-row static">
              <span>
                <strong>Flest reps på {kg(r.weight)}</strong>
                <small>{shortDate.format(r.date)}</small>
              </span>
              <span>{r.reps} reps</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
