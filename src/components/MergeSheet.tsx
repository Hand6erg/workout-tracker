import { useMemo, useState } from 'react';
import { canMergeExercises, mergePreview } from '../lib/logic';
import { useStore } from '../lib/store';
import { ConfirmButton, Empty, Modal } from './ui';

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Teksten i forhåndsvisningen (#582), fx "12 træninger og 3 skabeloner flyttes til Bænkpres." */
export function mergePreviewText(p: { workouts: number; templates: number; goals: number }, intoName: string): string {
  const parts = [count(p.workouts, 'træning', 'træninger')];
  if (p.templates) parts.push(count(p.templates, 'skabelon', 'skabeloner'));
  if (p.goals) parts.push(count(p.goals, 'mål', 'mål'));
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} og ${parts[parts.length - 1]}` : parts[0];
  return `${list} flyttes til ${intoName}.`;
}

/**
 * "Slå sammen med …" (#582): vælg øvelsen, der skal beholdes, se hvad der flyttes, og bekræft.
 * `intoId` kan være valgt på forhånd (fx fra "Mulig dublet", #583).
 */
export function MergeSheet({
  fromId,
  intoId: preset,
  onClose,
  onMerged,
}: {
  fromId: string;
  intoId?: string;
  onClose: () => void;
  onMerged: (intoId: string) => void;
}) {
  const { state, dispatch, exerciseById } = useStore();
  const [query, setQuery] = useState('');
  const [intoId, setIntoId] = useState<string | null>(preset ?? null);
  const from = exerciseById(fromId);
  const into = intoId ? exerciseById(intoId) : undefined;
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.exercises
      .filter((e) => canMergeExercises(state, fromId, e.id) && (!q || e.name.toLowerCase().includes(q)))
      .sort((a, b) => a.name.localeCompare(b.name, 'da'));
  }, [state, query, fromId]);
  if (!from) return null;

  if (into && canMergeExercises(state, fromId, into.id)) {
    const preview = mergePreview(state, fromId);
    return (
      <Modal title="Slå sammen" onClose={onClose}>
        <div className="merge-preview">
          <p>
            <strong>{from.name}</strong> → <strong>{into.name}</strong>
          </p>
          <p>{mergePreviewText(preview, into.name)}</p>
          <p className="muted">Øvelsen '{from.name}' slettes. Sæt, rekorder og indstillinger følger med.</p>
          <div className="row merge-actions">
            {!preset && (
              <button className="btn-secondary" onClick={() => setIntoId(null)}>
                Vælg en anden
              </button>
            )}
            <ConfirmButton
              className="btn-primary"
              confirmText="Tryk igen for at slå sammen"
              onConfirm={() => {
                dispatch({ type: 'MERGE_EXERCISES', fromId, intoId: into.id, now: Date.now() });
                onMerged(into.id);
              }}
            >
              Slå sammen
            </ConfirmButton>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={`Slå ${from.name} sammen med …`} onClose={onClose}>
      <p className="muted">Vælg den øvelse, du vil beholde. Al historik fra '{from.name}' flyttes dertil.</p>
      <input className="search" type="search" placeholder="Søg" aria-label="Søg øvelse" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
      {results.length ? (
        <ul className="list">
          {results.map((e) => (
            <li key={e.id}>
              <button className="list-row" onClick={() => setIntoId(e.id)}>
                <span>
                  <strong>{e.name}</strong>
                  <small>
                    {e.muscle} · {e.equipment}
                    {e.custom ? ' · egen' : ''}
                  </small>
                </span>
                <span className="muted">›</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>Ingen øvelser matcher.</Empty>
      )}
    </Modal>
  );
}
