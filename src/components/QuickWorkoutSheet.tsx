import { useMemo, useState } from 'react';
import { QUICK_MINUTES, generateWorkout, quickWorkoutMinutes, quickWorkoutName, rerollWorkout, swapQuickExercise, type QuickExercise } from '../lib/logic';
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
  // Sidste valg huskes (#597)
  const [minutes, setMinutes] = useState<number>(() => state.quickPrefs?.minutes ?? 30);
  const [muscles, setMuscles] = useState<Muscle[]>(() => state.quickPrefs?.muscles ?? []);
  // Ét "nu" pr. åbning, så planen ikke skifter mens man kigger på den
  const [now] = useState(() => Date.now());
  const generated = useMemo(() => generateWorkout(state, { minutes, muscles, now }), [state, minutes, muscles, now]);
  // "Byt" og "Ny plan" (#597) ændrer planen, indtil tiden eller musklerne ændres
  const key = `${minutes}|${muscles.join()}`;
  const [edited, setEdited] = useState<{ key: string; plan: QuickExercise[]; seen: string[] } | null>(null);
  const plan = edited?.key === key ? edited.plan : generated;
  const seen = edited?.key === key ? edited.seen : generated.map((p) => p.exerciseId);
  const estimate = quickWorkoutMinutes(state, plan);
  const [saveName, setSaveName] = useState<string | null>(null);

  const remember = (m: number, list: Muscle[]) => dispatch({ type: 'SET_QUICK_PREFS', prefs: { minutes: m, muscles: list } });
  const pickMinutes = (m: number) => {
    setMinutes(m);
    remember(m, muscles);
  };
  const toggle = (m: Muscle) => {
    const list = muscles.includes(m) ? muscles.filter((x) => x !== m) : [...muscles, m];
    setMuscles(list);
    remember(minutes, list);
  };
  const setPlan = (next: QuickExercise[]) => setEdited({ key, plan: next, seen: [...new Set([...seen, ...next.map((p) => p.exerciseId)])] });
  const swap = (i: number) => setPlan(swapQuickExercise(state, plan, i));
  const reroll = () => {
    const next = rerollWorkout(state, { minutes, muscles, now }, seen);
    // Alle øvelser er vist, så planen startede forfra: glem de viste øvelser
    if (next.every((p) => seen.includes(p.exerciseId))) setEdited({ key, plan: next, seen: next.map((p) => p.exerciseId) });
    else setPlan(next);
  };
  const start = () => {
    dispatch({ type: 'START_QUICK_WORKOUT', plan, name: quickWorkoutName(muscles, minutes), now: Date.now() });
    onStarted();
  };
  const save = () => {
    if (!saveName?.trim()) return;
    dispatch({ type: 'SAVE_QUICK_TEMPLATE', plan, name: saveName });
    onClose();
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
            <button key={m} className={`chip ${minutes === m ? 'on' : ''}`} aria-pressed={minutes === m} onClick={() => pickMinutes(m)}>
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
              {plan.map((p, i) => {
                const name = exerciseById(p.exerciseId)?.name ?? 'Ukendt øvelse';
                return (
                  <li key={p.exerciseId}>
                    <span>{name}</span>
                    <span className="muted">
                      {p.sets} sæt{p.repMin !== undefined ? ` × ${p.repMin}–${p.repMax}` : ''}
                    </span>
                    <button className="btn-ghost small quick-swap" aria-label={`Byt ${name}`} onClick={() => swap(i)}>
                      ⇄ Byt
                    </button>
                  </li>
                );
              })}
            </ol>
            <div className="quick-actions">
              <button className="btn-secondary" onClick={reroll}>
                🎲 Ny plan
              </button>
              {saveName === null && (
                <button className="btn-secondary" onClick={() => setSaveName(quickWorkoutName(muscles, minutes))}>
                  💾 Gem som skabelon
                </button>
              )}
            </div>
            {saveName !== null && (
              <div className="quick-save">
                <label>
                  Navn på skabelonen
                  <input value={saveName} onChange={(e) => setSaveName(e.target.value)} maxLength={60} />
                </label>
                <button className="btn-primary" disabled={!saveName.trim()} onClick={save}>
                  Gem skabelon
                </button>
              </div>
            )}
            <p className="muted small-print">Vægtene udfyldes fra sidste gang, ligesom i en skabelon.</p>
          </section>
        )}
      </div>
    </Modal>
  );
}
