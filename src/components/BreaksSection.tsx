import { useState } from 'react';
import { BREAK_INFO, breakFormError, breakText, breaksNewestFirst, defaultBreakRange, parseDateInput, uid } from '../lib/logic';
import type { BreakKind } from '../lib/types';
import { useStore } from '../lib/store';
import { ConfirmButton } from './ui';

const KINDS: BreakKind[] = ['ferie', 'syg', 'pause'];

/** "Pauser" i Profil (#431): ferie, sygdom og pauser, som stimen springer over */
export function BreaksSection() {
  const { state, dispatch } = useStore();
  const [adding, setAdding] = useState(false);
  const breaks = breaksNewestFirst(state);
  return (
    <section aria-label="Pauser">
      <h2 className="section">Pauser</h2>
      <p className="muted small-print">
        Ferie eller syg? Uger med en pause tæller ikke som missede uger, så din stime holder (højst 4 pauseuger i træk).
      </p>
      {breaks.length > 0 && (
        <ul className="break-list" aria-label="Dine pauser">
          {breaks.map((b) => (
            <li key={b.id} className="card break-row">
              <span>{breakText(b)}</span>
              <ConfirmButton className="btn-ghost" confirmText="Tryk igen for at slette" onConfirm={() => dispatch({ type: 'DELETE_BREAK', breakId: b.id })}>
                <span aria-label={`Slet pause: ${breakText(b)}`}>Slet</span>
              </ConfirmButton>
            </li>
          ))}
        </ul>
      )}
      {adding ? (
        <BreakForm onDone={() => setAdding(false)} />
      ) : (
        <button className="btn-secondary" onClick={() => setAdding(true)}>
          + Tilføj pause
        </button>
      )}
    </section>
  );
}

function BreakForm({ onDone }: { onDone: () => void }) {
  const { dispatch } = useStore();
  const [kind, setKind] = useState<BreakKind>('ferie');
  const [range] = useState(() => defaultBreakRange(Date.now()));
  const [from, setFrom] = useState(range.from);
  const [to, setTo] = useState(range.to);
  const error = breakFormError(from, to);
  const save = () => {
    const f = parseDateInput(from);
    const t = parseDateInput(to);
    if (error || f === null || t === null) return;
    dispatch({ type: 'ADD_BREAK', id: uid(), from: f, to: t, kind });
    onDone();
  };
  return (
    <div className="goal-form" role="group" aria-label="Ny pause">
      <div className="seg" role="group" aria-label="Type pause">
        {KINDS.map((k) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>
            {BREAK_INFO[k].name} {BREAK_INFO[k].icon}
          </button>
        ))}
      </div>
      <div className="break-dates">
        <label className="field">
          Fra
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="field">
          Til
          <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>
      {error && (
        <p className="muted small-print" role="status">
          {error}
        </p>
      )}
      <div className="goal-form-actions">
        <button className="btn-secondary" onClick={onDone}>
          Annuller
        </button>
        <button className="btn-primary" disabled={!!error} onClick={save}>
          Gem pause
        </button>
      </div>
    </div>
  );
}
