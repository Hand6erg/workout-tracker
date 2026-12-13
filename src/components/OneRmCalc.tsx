import { useState } from 'react';
import { createPortal } from 'react-dom';
import { CALC_MAX_REPS, calcPrefill, formatWeight, fromDisplay, num, oneRmCalculator, toDisplay } from '../lib/logic';
import type { OneRmCalcInput } from '../lib/types';
import { useStore, useUnit } from '../lib/store';
import { Modal } from './ui';

const text = (n: number) => String(n).replace('.', ',');

/**
 * 1RM-beregneren (#548): skriv vægt × reps og se estimeret 1RM og en tabel for 1–12 reps.
 * Intet logges – kun den sidste indtastning huskes. `start` forudfylder felterne (fra øvelsessiden).
 */
function OneRmCalcBody({ start }: { start: OneRmCalcInput | null }) {
  const unit = useUnit();
  const { state, dispatch } = useStore();
  const [weight, setWeight] = useState(start ? text(toDisplay(start.weight, unit)) : '');
  const [reps, setReps] = useState(start ? String(start.reps) : '');
  const kg = fromDisplay(num(weight), unit);
  const r = reps.trim() ? Number(reps.trim()) : NaN;
  const res = oneRmCalculator(state, kg, r, unit);

  const remember = (w: string, rp: string) => {
    const k = fromDisplay(num(w), unit);
    const n = rp.trim() ? Number(rp.trim()) : NaN;
    if (oneRmCalculator(state, k, n, unit)) dispatch({ type: 'SET_CALC_INPUT', input: { weight: k, reps: n } });
  };

  return (
    <div className="calc">
      <div className="calc-fields">
        <label className="field">
          Vægt ({unit})
          <input
            inputMode="decimal"
            placeholder={unit === 'kg' ? 'Fx 90' : 'Fx 200'}
            value={weight}
            onChange={(e) => {
              setWeight(e.target.value);
              remember(e.target.value, reps);
            }}
          />
        </label>
        <label className="field">
          Reps
          <input
            inputMode="numeric"
            placeholder="Fx 6"
            value={reps}
            onChange={(e) => {
              setReps(e.target.value);
              remember(weight, e.target.value);
            }}
          />
        </label>
      </div>
      {!res ? (
        <p className="muted calc-hint">Skriv en vægt og 1–{CALC_MAX_REPS} reps for at se din estimerede 1RM.</p>
      ) : (
        <>
          <p className="calc-result" aria-live="polite">
            Estimeret 1RM: <strong>{formatWeight(res.oneRm, unit)}</strong>
          </p>
          <ul className="pct-list" aria-label="Rep-tabel">
            {res.rows.map((row) => (
              <li key={row.reps} className="pct-row">
                <span className="pct-pct">{row.reps} {row.reps === 1 ? 'rep' : 'reps'}</span>
                <strong>{formatWeight(row.weight, unit)}</strong>
              </li>
            ))}
          </ul>
          <p className="muted calc-note">Et estimat ud fra formlen – ikke en testet max.</p>
        </>
      )}
    </div>
  );
}

/** "1RM-beregner" i Profil – foldbar, husker sidste indtastning */
export function OneRmCalcSection() {
  const unit = useUnit();
  const { state } = useStore();
  const [open, setOpen] = useState(false);
  return (
    <section aria-label="1RM-beregner" className="pct-table">
      <button className="pct-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="section">🧮 1RM-beregner</span>
        <span className="muted">{open ? '▾' : '▸'}</span>
      </button>
      {/* key = enhed: felterne vises igen i den nye enhed, når man skifter kg/lb */}
      {open && <OneRmCalcBody key={unit} start={state.calcInput ?? null} />}
    </section>
  );
}

/** "Beregn 1RM" på øvelsessiden: åbner beregneren med øvelsens bedste sæt fra seneste træning */
export function OneRmCalcButton({ exerciseId }: { exerciseId: string }) {
  const unit = useUnit();
  const { state } = useStore();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn-secondary small calc-open" onClick={() => setOpen(true)}>
        🧮 Beregn 1RM
      </button>
      {/* Portal: arket lægger sig oven på øvelsessiden i stedet for inde i den */}
      {open &&
        createPortal(
          <div className="calc-sheet">
            <Modal title="1RM-beregner" onClose={() => setOpen(false)}>
              <OneRmCalcBody key={unit} start={calcPrefill(state.history, exerciseId)} />
            </Modal>
          </div>,
          document.body,
        )}
    </>
  );
}
