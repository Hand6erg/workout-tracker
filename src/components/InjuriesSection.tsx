import { useState } from 'react';
import { activeInjuriesSorted, injuryEndFromDate, injuryEndText, injuryName, INJURY_NOTE_MAX } from '../lib/logic';
import { INJURY_AREAS, type InjuryArea } from '../lib/types';
import { useStore } from '../lib/store';
import { ConfirmButton } from './ui';

/** "🩹 Skånes" i Profil (#813): aktive skader med "Rask igen", og "+ Skån noget" */
export function InjuriesSection() {
  const { state, dispatch } = useStore();
  const [adding, setAdding] = useState(false);
  const now = Date.now();
  const list = activeInjuriesSorted(state, now);
  return (
    <section aria-label="Skånes">
      <h2 className="section">🩹 Skånes</h2>
      <p className="muted small-print">Ondt i et knæ eller en skulder? Skån kropsdelen eller en øvelse, så du kan træne udenom.</p>
      {list.length > 0 && (
        <ul className="break-list" aria-label="Det skåner du">
          {list.map((i) => {
            const name = injuryName(state, i);
            return (
              <li key={i.id} className="card break-row">
                <span>
                  <strong>{name}</strong> <span className="muted">· {injuryEndText(i)}</span>
                  {i.note && <small className="injury-note">{i.note}</small>}
                </span>
                <ConfirmButton className="btn-ghost" confirmText="Tryk igen" onConfirm={() => dispatch({ type: 'END_INJURY', id: i.id, now: Date.now() })}>
                  <span aria-label={`Rask igen: ${name}`}>Rask igen</span>
                </ConfirmButton>
              </li>
            );
          })}
        </ul>
      )}
      {adding ? (
        <InjuryForm onDone={() => setAdding(false)} />
      ) : (
        <button className="btn-secondary" onClick={() => setAdding(true)}>
          + Skån noget
        </button>
      )}
    </section>
  );
}

function InjuryForm({ onDone }: { onDone: () => void }) {
  const { state, dispatch } = useStore();
  const [kind, setKind] = useState<'area' | 'exercise'>('area');
  const [area, setArea] = useState<InjuryArea>(INJURY_AREAS[0]);
  const exercises = state.exercises.filter((e) => !e.hidden).sort((a, b) => a.name.localeCompare(b.name, 'da'));
  const [exerciseId, setExerciseId] = useState(exercises[0]?.id ?? '');
  const [note, setNote] = useState('');
  const [end, setEnd] = useState('');
  const save = () => {
    dispatch({
      type: 'ADD_INJURY',
      injury: { ...(kind === 'area' ? { area } : { exerciseId }), note, endAt: injuryEndFromDate(end) },
      now: Date.now(),
    });
    onDone();
  };
  return (
    <div className="goal-form" role="group" aria-label="Skån noget">
      <div className="seg" role="group" aria-label="Hvad vil du skåne">
        <button type="button" aria-pressed={kind === 'area'} onClick={() => setKind('area')}>
          Kropsdel
        </button>
        <button type="button" aria-pressed={kind === 'exercise'} onClick={() => setKind('exercise')}>
          Øvelse
        </button>
      </div>
      {kind === 'area' ? (
        <label className="field">
          Kropsdel
          <select value={area} onChange={(e) => setArea(e.target.value as InjuryArea)}>
            {INJURY_AREAS.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <label className="field">
          Øvelse
          <select value={exerciseId} onChange={(e) => setExerciseId(e.target.value)}>
            {exercises.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="field">
        Note (valgfri)
        <input value={note} maxLength={INJURY_NOTE_MAX} placeholder="Fx ondt ved dybe squats" onChange={(e) => setNote(e.target.value)} />
      </label>
      <label className="field">
        Sidste dag (valgfri)
        <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
      </label>
      <div className="goal-form-actions">
        <button className="btn-secondary" onClick={onDone}>
          Annuller
        </button>
        <button className="btn-primary" disabled={kind === 'exercise' && !exerciseId} onClick={save}>
          Gem
        </button>
      </div>
    </div>
  );
}
