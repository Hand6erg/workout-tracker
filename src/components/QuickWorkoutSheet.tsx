import { useMemo, useState } from 'react';
import { QUICK_MINUTES, generateWorkout, quickWorkoutMinutes, quickWorkoutName } from '../lib/logic';
import { useStore } from '../lib/store';
import { MUSCLES, type Muscle } from '../lib/types';
import { Modal } from './ui';

/** "Lav en træning" på startskærmen (#596) – vis kun, når der ikke kører en træning */
export function QuickWorkoutButton({ onStarted }: { onStarted: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn-secondary wide" onClick={() => setOpen(true)}>
        ⚡ Lav en træning
      </button>
      {open && (
        <QuickWorkoutSheet
          onClose={() => setOpen(false)}
          onStarted={() => {
            setOpen(false);
            onStarted();
          }}
        />
      )}
    </>
  );
}

function QuickWorkoutSheet({ onClose, onStarted }: { onClose: () => void; onStarted: () => void }) {
  const { state, dispatch, exerciseById } = useStore();
  const [minutes, setMinutes] = useState<number>(30);
  const [muscles, setMuscles] = useState<Muscle[]>([]);
  // Ét "nu" pr. åbning, så planen ikke skifter mens man kigger på den
  const [now] = useState(() => Date.now());
  const plan = useMemo(() => generateWorkout(state, { minutes, muscles, now }), [state, minutes, muscles, now]);
  const estimate = quickWorkoutMinutes(state, plan);

  const toggle = (m: Muscle) => setMuscles((list) => (list.includes(m) ? list.filter((x) => x !== m) : [...list, m]));
  const start = () => {
    dispatch({ type: 'START_QUICK_WORKOUT', plan, name: quickWorkoutName(muscles, minutes), now: Date.now() });
    onStarted();
  };

  return (
    <Modal
      title="Lav en træning"
      onClose={onClose}
      footer={
        <button className="btn-primary wide" disabled={!plan.length} onClick={start}>
          Start træningen
        </button>
      }
    >
      <div className="quick-workout">
        <p className="muted">Hvor lang tid har du?</p>
        <div className="chips" role="group" aria-label="Tid">
          {QUICK_MINUTES.map((m) => (
            <button key={m} className={`chip ${minutes === m ? 'on' : ''}`} aria-pressed={minutes === m} onClick={() => setMinutes(m)}>
              {m} min
            </button>
          ))}
        </div>
        <p className="muted">Hvad vil du træne?</p>
        <div className="chips" role="group" aria-label="Muskelgrupper">
          {MUSCLES.map((m) => (
            <button key={m} className={`chip ${muscles.includes(m) ? 'on' : ''}`} aria-pressed={muscles.includes(m)} onClick={() => toggle(m)}>
              {m}
            </button>
          ))}
        </div>
        {!muscles.length ? (
          <p className="quick-hint" role="status">
            Vælg mindst én muskelgruppe
          </p>
        ) : !plan.length ? (
          <p className="quick-hint" role="status">
            Ingen øvelser passer – prøv en anden muskelgruppe eller mere tid.
          </p>
        ) : (
          <section aria-label="Din træning" className="quick-plan">
            <h3>
              {quickWorkoutName(muscles, minutes)} <span className="muted">· ca. {estimate} min</span>
            </h3>
            <ol>
              {plan.map((p) => (
                <li key={p.exerciseId}>
                  <span>{exerciseById(p.exerciseId)?.name ?? 'Ukendt øvelse'}</span>
                  <span className="muted">
                    {p.sets} sæt{p.repMin !== undefined ? ` × ${p.repMin}–${p.repMax}` : ''}
                  </span>
                </li>
              ))}
            </ol>
            <p className="muted small-print">Vægtene udfyldes fra sidste gang, ligesom i en skabelon.</p>
          </section>
        )}
      </div>
    </Modal>
  );
}
