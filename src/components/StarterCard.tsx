import { useState } from 'react';
import { showStarterCard } from '../lib/logic';
import { useStore } from '../lib/store';
import { StarterProgramsSheet } from './StarterProgramsSheet';

/** "Kom i gang med et færdigt program" på start-skærmen for nye brugere (#425) */
export function StarterCard() {
  const { state, dispatch } = useStore();
  const [open, setOpen] = useState(false);
  if (!showStarterCard(state) && !open) return null;
  return (
    <>
      {showStarterCard(state) && (
        <section className="card backup-card" aria-label="Kom i gang med et færdigt program">
          <h2>📋 Kom i gang med et færdigt program</h2>
          <p className="muted">Vælg en plan – vi laver skabelonerne for dig.</p>
          <div className="backup-actions">
            <button className="btn-primary" onClick={() => setOpen(true)}>
              Se programmer
            </button>
            <button className="btn-ghost" onClick={() => dispatch({ type: 'DISMISS_STARTER_CARD' })}>
              Nej tak
            </button>
          </div>
        </section>
      )}
      {open && <StarterProgramsSheet onClose={() => setOpen(false)} />}
    </>
  );
}
