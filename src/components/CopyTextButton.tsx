import { useEffect, useState } from 'react';
import { workoutAsText } from '../lib/logic';
import { shareOrCopyText } from '../lib/shareText';
import { useStore } from '../lib/store';

/** "Kopiér som tekst" for en afsluttet træning (#410) – del-menu, ellers udklipsholder, ellers en tekstboks */
export function CopyWorkoutTextButton({ workoutId, className = 'btn-secondary wide' }: { workoutId: string; className?: string }) {
  const { state } = useStore();
  const [status, setStatus] = useState<'idle' | 'copied' | 'shared' | 'failed'>('idle');
  const text = workoutAsText(state, workoutId);

  useEffect(() => {
    if (status !== 'copied' && status !== 'shared') return;
    const t = window.setTimeout(() => setStatus('idle'), 2500);
    return () => window.clearTimeout(t);
  }, [status]);

  if (!text) return null;
  const name = state.history.find((w) => w.id === workoutId)?.name;

  return (
    <div className="copy-text">
      <button
        className={className}
        aria-label="Kopiér træningen som tekst"
        onClick={async () => {
          const r = await shareOrCopyText(text, name);
          setStatus(r === 'cancelled' ? 'idle' : r);
        }}
      >
        <span aria-hidden>📋</span> Kopiér som tekst
      </button>
      {status === 'copied' && (
        <p className="copy-text-status" role="status">
          ✓ Kopieret
        </p>
      )}
      {status === 'shared' && (
        <p className="copy-text-status" role="status">
          ✓ Delt
        </p>
      )}
      {status === 'failed' && (
        <label className="copy-text-fallback">
          <span className="muted">Kunne ikke kopiere – markér teksten og kopiér den selv:</span>
          <textarea readOnly value={text} rows={Math.min(12, text.split('\n').length + 1)} onFocus={(e) => e.currentTarget.select()} aria-label="Træningen som tekst" />
        </label>
      )}
    </div>
  );
}
