import { useState } from 'react';
import { suggestedDuplicatePair } from '../lib/logic';
import { useStore } from '../lib/store';
import { MergeSheet } from './MergeSheet';

/** "Mulig dublet" øverst i øvelseslisten (#583): to øvelser med næsten samme navn – slå dem sammen eller lad dem være */
export function DuplicateCard() {
  const { state, dispatch, exerciseById } = useStore();
  const [merging, setMerging] = useState<{ fromId: string; intoId: string } | null>(null);
  const pair = suggestedDuplicatePair(state);
  const from = pair && exerciseById(pair.fromId);
  const into = pair && exerciseById(pair.intoId);
  return (
    <>
      {pair && from && into && (
        <section className="card duplicate-card" aria-label="Mulig dublet">
          <p>
            <strong>Mulig dublet:</strong> '{from.name}' ligner '{into.name}' – slå dem sammen?
          </p>
          <div className="row">
            <button className="btn-primary small" onClick={() => setMerging(pair)}>
              Slå sammen
            </button>
            <button className="btn-ghost small" onClick={() => dispatch({ type: 'NOT_DUPLICATES', aId: pair.fromId, bId: pair.intoId })}>
              Det er to forskellige
            </button>
          </div>
        </section>
      )}
      {merging && <MergeSheet fromId={merging.fromId} intoId={merging.intoId} onClose={() => setMerging(null)} onMerged={() => setMerging(null)} />}
    </>
  );
}
