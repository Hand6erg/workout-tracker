import { useMemo } from 'react';
import { Modal } from './ui';
import { formatSet, isBodyweightReps, suspectSetsInHistory, suspectSuggestionText } from '../lib/logic';
import { useStore, useUnit } from '../lib/store';

/** "Tjek for tastefejl" (#445): gamle sæt i Historik, der ligner en tastefejl – ret eller bekræft dem ét ad gangen */
export function TypoCheckSheet({ onClose }: { onClose: () => void }) {
  const { state, dispatch, exerciseById } = useStore();
  const unit = useUnit();
  const found = useMemo(() => suspectSetsInHistory(state), [state.history, state.exercises]);
  return (
    <Modal title="Tjek for tastefejl" onClose={onClose}>
      {found.length === 0 ? (
        <p className="muted typo-empty">Ingen mistænkelige sæt 👍</p>
      ) : (
        <>
          <p className="muted">Sæt, der ser ud til at have en tastefejl i forhold til det, du plejer at løfte.</p>
          <ul className="typo-list">
            {found.map((f) => {
              const name = exerciseById(f.exerciseId)?.name ?? 'Øvelse';
              const date = new Date(f.startedAt).toLocaleDateString('da-DK', { day: 'numeric', month: 'short', year: 'numeric' });
              const setText = formatSet(f.set, isBodyweightReps(state, f.exerciseId), unit);
              const fix = suspectSuggestionText(f.flag, unit);
              return (
                <li key={`${f.workoutId}-${f.set.id}`} className="card typo-item" aria-label={`${name}: ${setText}`}>
                  <div className="muted typo-meta">
                    {date} · {f.workoutName}
                  </div>
                  <div>
                    <strong>{name}</strong>: {setText}
                  </div>
                  <div className="typo-actions">
                    <button
                      className="btn-secondary small"
                      onClick={() => dispatch({ type: 'FIX_SUSPECT_SET', workoutId: f.workoutId, weId: f.weId, setId: f.set.id })}
                    >
                      Ret til {fix}
                    </button>
                    <button
                      className="btn-ghost small"
                      onClick={() => dispatch({ type: 'CONFIRM_SET', workoutId: f.workoutId, weId: f.weId, setId: f.set.id })}
                    >
                      Det er rigtigt
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Modal>
  );
}
