import { useState } from 'react';
import { clockOfDay, endAtFromClock, forgottenWorkout } from '../lib/logic';
import { useNow, useStore } from '../lib/store';
import { Modal } from './ui';

/** "Glemte du at afslutte?" (#527): a running workout with no new sets for a long time – finish it at the last set */
export function UnfinishedCard() {
  const { state, dispatch } = useStore();
  const now = useNow();
  const [fixing, setFixing] = useState(false);
  const [time, setTime] = useState('');
  const w = state.active;
  const s = forgottenWorkout(w, now);
  if (!w || (!s && !fixing)) return null;
  const endAt = s?.endAt ?? now;
  const finishAt = (t: number) => dispatch({ type: 'FINISH_WORKOUT', now: Date.now(), endAt: t });
  const typed = endAtFromClock(w.startedAt, time);
  const typedError = typed === null ? 'Skriv et klokkeslæt, fx 18:43.' : typed > Date.now() ? 'Sluttiden kan ikke være i fremtiden.' : null;

  return (
    <section className="card unfinished-card" aria-label="Glemte du at afslutte?">
      <h2>⏰ Glemte du at afslutte?</h2>
      <p className="muted">
        {s?.lastSetAt != null ? `Sidste sæt kl. ${clockOfDay(s.lastSetAt)}` : `Startet kl. ${clockOfDay(w.startedAt)} – ingen sæt krydset af`}
      </p>
      <div className="unfinished-actions">
        <button className="btn-primary" onClick={() => finishAt(endAt)}>
          Afslut kl. {clockOfDay(endAt)}
        </button>
        <button
          className="btn-secondary"
          onClick={() => {
            setTime(clockOfDay(endAt));
            setFixing(true);
          }}
        >
          Ret sluttid
        </button>
        <button className="btn-ghost" onClick={() => dispatch({ type: 'KEEP_WORKOUT_GOING', now: Date.now() })}>
          Fortsæt træningen
        </button>
      </div>
      {fixing && (
        <Modal title="Afslut træning" onClose={() => setFixing(false)}>
          <div className="stack">
            <label className="field">
              Sluttid
              <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </label>
            {typedError && time !== '' && <p className="error" role="alert">{typedError}</p>}
            <button className="btn-primary wide" disabled={!!typedError} onClick={() => typed !== null && finishAt(typed)}>
              Afslut træningen
            </button>
            <button className="btn-secondary wide" onClick={() => setFixing(false)}>
              Annullér
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
