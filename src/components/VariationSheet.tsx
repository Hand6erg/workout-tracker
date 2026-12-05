import { useState } from 'react';
import { VARIATION_MAX, cleanVariation, variationChoices } from '../lib/logic';
import { useStore } from '../lib/store';
import { Modal } from './ui';

/**
 * Variant-arket (#480): hurtigvalg ("Pause", "Smalt greb" …), dine tidligere varianter,
 * et felt til egen tekst og "Ingen variation".
 */
export function VariationSheet({
  name,
  exerciseId,
  current,
  onPick,
  onClose,
}: {
  name: string;
  exerciseId: string;
  current?: string;
  onPick: (variation: string) => void;
  onClose: () => void;
}) {
  const { state } = useStore();
  const choices = variationChoices(state, exerciseId);
  const now = cleanVariation(current).toLowerCase();
  const [own, setOwn] = useState('');
  const ownClean = cleanVariation(own);

  return (
    <Modal title={`Variant: ${name}`} onClose={onClose}>
      <div className="variation-chips" role="group" aria-label="Vælg variant">
        {choices.map((v) => (
          <button
            key={v}
            className={`chip${v.toLowerCase() === now ? ' on' : ''}`}
            aria-pressed={v.toLowerCase() === now}
            onClick={() => onPick(v)}
          >
            {v}
          </button>
        ))}
      </div>
      <form
        className="variation-own"
        onSubmit={(e) => {
          e.preventDefault();
          if (ownClean) onPick(ownClean);
        }}
      >
        <input
          aria-label="Egen variant"
          placeholder="Egen variant, fx Fodstøtte"
          maxLength={VARIATION_MAX}
          value={own}
          onChange={(e) => setOwn(e.target.value)}
        />
        <button type="submit" className="btn-primary small" disabled={!ownClean}>
          Brug
        </button>
      </form>
      <button className="btn-ghost wide variation-none" aria-pressed={!now} onClick={() => onPick('')}>
        Ingen variation{!now ? ' ✓' : ''}
      </button>
    </Modal>
  );
}
