import { useState } from 'react';
import { num, suggestedWeightStep, validWeightStep, weightStepInfo } from '../lib/logic';
import { useStore } from '../lib/store';

const QUICK = [1, 2, 2.5, 5];

const EQUIPMENT_TEXT: Record<string, string> = {
  Håndvægt: 'håndvægt',
  Stang: 'stang',
  Maskine: 'maskine',
  Kabel: 'kabel',
  Kropsvægt: 'kropsvægt',
};

const kg = (n: number) => `${String(n).replace('.', ',')} kg`;

/** "Vægtspring" på øvelsessiden (#438): hvor meget vægten går op ad gangen for denne øvelse */
export function WeightStepSection({ exerciseId }: { exerciseId: string }) {
  const { state, dispatch } = useStore();
  const ex = state.exercises.find((e) => e.id === exerciseId);
  const { step, source } = weightStepInfo(state, exerciseId);
  const [own, setOwn] = useState(source === 'own' ? String(step).replace('.', ',') : '');
  if (!ex) return null;
  const suggested = suggestedWeightStep(ex);

  const set = (value: number | undefined) => {
    dispatch({ type: 'SET_WEIGHT_STEP', exerciseId, step: value });
  };
  const pick = (q: number) => {
    setOwn('');
    set(q);
  };
  const onOwn = (v: string) => {
    setOwn(v);
    const valid = validWeightStep(num(v));
    if (valid !== null) set(valid);
  };

  return (
    <section className="weight-step" aria-label="Vægtspring">
      <h3 className="section">⚖️ Vægtspring</h3>
      <p className="weight-step-value">
        <strong>{kg(step)}</strong>{' '}
        <span className="muted">{source === 'own' ? '(dit eget)' : `(forslag til ${EQUIPMENT_TEXT[ex.equipment] ?? ex.equipment})`}</span>
      </p>
      <div className="chips" role="group" aria-label="Vælg vægtspring">
        {QUICK.map((q) => (
          <button
            key={q}
            className={`chip ${source === 'own' && step === q ? 'on' : ''}`}
            aria-pressed={source === 'own' && step === q}
            onClick={() => pick(q)}
          >
            {kg(q)}
          </button>
        ))}
      </div>
      <div className="weight-step-own">
        <label className="field">
          Eget vægtspring (kg)
          <input inputMode="decimal" placeholder="Fx 1,25" value={own} onChange={(e) => onOwn(e.target.value)} />
        </label>
        <button
          className="btn-secondary small"
          disabled={source !== 'own'}
          onClick={() => {
            setOwn('');
            set(undefined);
          }}
        >
          Brug forslaget ({kg(suggested)})
        </button>
      </div>
      <p className="muted weight-step-hint">Bruges til forslag om næste vægt, opvarmning og procenttabellen.</p>
    </section>
  );
}
