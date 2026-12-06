import { useEffect, useRef, useState } from 'react';
import { parseTempo, TEMPO_MAX_PHASE, TEMPO_PHASE_LABEL, tempoPhaseAt, tempoRepsDone } from '../lib/logic';
import { beep, vibrate } from '../lib/alerts';
import { useStore } from '../lib/store';
import { Modal } from './ui';

/**
 * Tempo-arket (#562): skriv et løftetempo som 3-1-1-0 eller fjern det.
 * Ugyldigt tempo giver en dansk fejl og gemmes ikke.
 */
export function TempoSheet({
  name,
  current,
  onSave,
  onClose,
}: {
  name: string;
  current?: string;
  onSave: (tempo: string | null) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(current ?? '');
  const [error, setError] = useState('');

  return (
    <Modal title={`Tempo: ${name}`} onClose={onClose}>
      <p className="muted tempo-explain">
        Fire tal i sekunder: <strong>ned</strong> – pause i <strong>bunden</strong> – <strong>op</strong> – pause i{' '}
        <strong>toppen</strong>. Fx 3-1-1-0. Skriv X for eksplosivt.
      </p>
      <form
        className="variation-own"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return onSave(null);
          const t = parseTempo(text);
          if (!t) return setError(`Ugyldigt tempo. Skriv fire tal fra 0 til ${TEMPO_MAX_PHASE}, fx 3‑1‑1‑0.`);
          onSave(t);
        }}
      >
        <input
          aria-label="Tempo"
          placeholder="Fx 3-1-1-0"
          inputMode="text"
          autoComplete="off"
          maxLength={15}
          value={text}
          aria-invalid={!!error}
          onChange={(e) => {
            setText(e.target.value);
            setError('');
          }}
        />
        <button type="submit" className="btn-primary small">
          Gem
        </button>
      </form>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {current && (
        <button className="btn-ghost wide" onClick={() => onSave(null)}>
          Intet tempo
        </button>
      )}
    </Modal>
  );
}

/**
 * Metronomen (#562): stor fasetekst ("Ned 3"), rep-tæller, bip og vibration ved hvert faseskift.
 * Drevet af tidsstempler, så tællingen passer, selv hvis skærmen hakker.
 */
export function TempoMetronome({
  name,
  tempo,
  onFill,
  onClose,
}: {
  name: string;
  tempo: string;
  onFill: (reps: number) => void;
  onClose: () => void;
}) {
  const { state } = useStore();
  const [startedAt] = useState(() => Date.now());
  const [now, setNow] = useState(startedAt);
  const prev = useRef<number | undefined>(undefined);
  const settings = useRef({ sound: state.restSound, vibrate: state.restVibrate });
  settings.current = { sound: state.restSound, vibrate: state.restVibrate };

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, []);

  const elapsed = now - startedAt;
  const moment = tempoPhaseAt(tempo, elapsed, prev.current);
  const reps = tempoRepsDone(tempo, elapsed);

  useEffect(() => {
    const m = tempoPhaseAt(tempo, elapsed, prev.current);
    const first = prev.current === undefined;
    prev.current = elapsed;
    if (!m || !(m.beep || first)) return;
    const newRep = m.phase === 'ned' || first;
    if (settings.current.sound) beep(newRep ? 990 : 660, 0.12);
    if (settings.current.vibrate) vibrate(newRep ? 120 : 60);
  }, [tempo, elapsed]);

  if (!moment) return null;
  return (
    <Modal title={`Tempo ${tempo}: ${name}`} onClose={onClose}>
      <div className={`tempo-metronome phase-${moment.phase}`} role="timer" aria-label="Metronom">
        <p className="tempo-phase" aria-live="polite">
          {TEMPO_PHASE_LABEL[moment.phase]} <span className="tempo-left">{moment.secondsLeft}</span>
        </p>
        <p className="tempo-rep">Rep {moment.rep}</p>
        <p className="muted">{reps === 1 ? '1 rep færdig' : `${reps} reps færdige`}</p>
      </div>
      <div className="tempo-actions">
        {reps > 0 && (
          <button className="btn-secondary wide" onClick={() => onFill(reps)}>
            Udfyld {reps} reps
          </button>
        )}
        <button className="btn-primary wide" onClick={onClose}>
          Stop
        </button>
      </div>
    </Modal>
  );
}
