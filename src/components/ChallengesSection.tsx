import { useState } from 'react';
import {
  CHALLENGE_PRESETS,
  MAX_CHALLENGE_DAYS,
  challengeAmount,
  challengeDateText,
  challengePace,
  challengeProgress,
  challengeTitle,
  finishedChallenges,
  runningChallenges,
} from '../lib/logic';
import type { AppState, Challenge, ChallengeKind } from '../lib/types';
import { useStore } from '../lib/store';
import { ConfirmButton } from './ui';

const KIND_LABEL: Record<ChallengeKind, string> = {
  workouts: 'Træninger',
  volume: 'Tons',
  reps: 'Reps af en øvelse',
  weeks: 'Uger i træk',
};

/** Navn på en udfordring med øvelsens navn for reps-udfordringer */
export function challengeName(state: Pick<AppState, 'exercises'>, c: Challenge): string {
  const ex = c.exerciseId ? state.exercises.find((e) => e.id === c.exerciseId) : undefined;
  return challengeTitle(c, ex?.name);
}

/** "3 / 12", "1,2 / 50 tons" */
export function challengeCount(c: Challenge, done: number): string {
  if (c.kind === 'volume') return `${challengeAmount('volume', done).replace(' tons', '')} / ${challengeAmount('volume', c.target)}`;
  return `${done} / ${c.target}`;
}

/** "Udfordringer" i Profil (#541): start en indbygget eller lav din egen, og se dem der kører */
export function ChallengesSection() {
  const { state, dispatch } = useStore();
  const [making, setMaking] = useState(false);
  const now = Date.now();
  const running = runningChallenges(state, now);
  const finished = finishedChallenges(state);
  const runningNames = new Set(running.map((c) => c.name).filter(Boolean));
  return (
    <section aria-label="Udfordringer" id="udfordringer">
      <h2 className="section">🏁 Udfordringer</h2>
      {running.length > 0 ? (
        <ul className="goal-list" aria-label="Kørende udfordringer">
          {running.map((c) => {
            const name = challengeName(state, c);
            const p = challengeProgress(state, c, now);
            return (
              <li key={c.id} className="goal-row challenge-row" aria-label={`Udfordring: ${name}`}>
                <div className="row-between">
                  <strong>{name}</strong>
                  <span className="muted" data-testid="challenge-count">
                    {challengeCount(c, p.done)}
                  </span>
                </div>
                <div
                  className="goal-bar"
                  role="progressbar"
                  aria-label={`Fremskridt: ${name}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={p.percent}
                >
                  <span style={{ width: `${p.percent}%` }} />
                </div>
                <small className="muted">
                  {p.daysLeft} {p.daysLeft === 1 ? 'dag' : 'dage'} tilbage · {challengePace(state, c, now)}
                </small>
                <div className="goal-actions">
                  <ConfirmButton
                    className="btn-ghost"
                    confirmText="Tryk igen for at stoppe"
                    onConfirm={() => dispatch({ type: 'CANCEL_CHALLENGE', id: c.id, now: Date.now() })}
                  >
                    <span aria-label={`Stop udfordring: ${name}`}>Stop udfordring</span>
                  </ConfirmButton>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="muted small-print">Et kort mål med en frist giver en grund til at komme afsted. Vælg en udfordring eller lav din egen.</p>
      )}
      <ul className="challenge-presets" aria-label="Vælg en udfordring">
        {CHALLENGE_PRESETS.map((p) => (
          <li key={p.id} className="card challenge-preset">
            <span>{p.name}</span>
            <button
              className="btn-secondary small"
              aria-label={`Start ${p.name}`}
              disabled={runningNames.has(p.name)}
              onClick={() => dispatch({ type: 'START_CHALLENGE', presetId: p.id, now: Date.now() })}
            >
              {runningNames.has(p.name) ? 'Kører' : 'Start'}
            </button>
          </li>
        ))}
      </ul>
      {making ? (
        <ChallengeForm onDone={() => setMaking(false)} />
      ) : (
        <button className="btn-secondary" onClick={() => setMaking(true)}>
          + Lav din egen
        </button>
      )}
      {finished.length > 0 && (
        <>
          <h3 className="challenge-done-title">Klarede udfordringer</h3>
          <ul className="challenge-done-list" aria-label="Klarede udfordringer">
            {finished.map((c) => (
              <li key={c.id} className="challenge-done">
                <span>🏁 {challengeName(state, c)}</span>
                <small className="muted">{challengeDateText(c.completedAt!)}</small>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function ChallengeForm({ onDone }: { onDone: () => void }) {
  const { state, dispatch } = useStore();
  const [kind, setKind] = useState<ChallengeKind>('workouts');
  const [target, setTarget] = useState('');
  const [days, setDays] = useState('30');
  const exercises = [...state.exercises].sort((a, b) => a.name.localeCompare(b.name, 'da'));
  const [exerciseId, setExerciseId] = useState(() => (exercises.some((e) => e.id === 'pullup') ? 'pullup' : exercises[0]?.id ?? ''));
  const t = Number(target.replace(',', '.'));
  const d = Number(days);
  const error =
    !(t > 0)
      ? 'Skriv et mål over 0'
      : !(Number.isInteger(d) && d >= 1 && d <= MAX_CHALLENGE_DAYS)
        ? `Antal dage skal være mellem 1 og ${MAX_CHALLENGE_DAYS}`
        : kind === 'reps' && !exerciseId
          ? 'Vælg en øvelse'
          : '';
  const save = () => {
    if (error) return;
    dispatch({
      type: 'START_CHALLENGE',
      challenge: { kind, target: kind === 'volume' ? t * 1000 : t, days: d, ...(kind === 'reps' ? { exerciseId } : {}) },
      now: Date.now(),
    });
    onDone();
  };
  return (
    <div className="goal-form" role="group" aria-label="Ny udfordring">
      <label className="field">
        Hvad tæller?
        <select aria-label="Hvad tæller?" value={kind} onChange={(e) => setKind(e.target.value as ChallengeKind)}>
          {(Object.keys(KIND_LABEL) as ChallengeKind[]).map((k) => (
            <option key={k} value={k}>
              {KIND_LABEL[k]}
            </option>
          ))}
        </select>
      </label>
      {kind === 'reps' && (
        <label className="field">
          Øvelse
          <select aria-label="Øvelse" value={exerciseId} onChange={(e) => setExerciseId(e.target.value)}>
            {exercises.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="goal-fields">
        <label className="field">
          Mål ({kind === 'volume' ? 'tons' : kind === 'weeks' ? 'uger' : kind === 'reps' ? 'reps' : 'træninger'})
          <input inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} />
        </label>
        <label className="field">
          Antal dage
          <input inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} />
        </label>
      </div>
      {target !== '' && error && (
        <p className="muted small-print" role="status">
          {error}
        </p>
      )}
      <div className="goal-form-actions">
        <button className="btn-secondary" onClick={onDone}>
          Annuller
        </button>
        <button className="btn-primary" disabled={!!error} onClick={save}>
          Start udfordring
        </button>
      </div>
    </div>
  );
}
