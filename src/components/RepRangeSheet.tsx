import { useState } from 'react';
import { cleanTargetSeconds, exerciseKind, MAX_TARGET_SECONDS, parseTempo, TEMPO_MAX_PHASE, validRepRange } from '../lib/logic';
import { useStore } from '../lib/store';
import { MAX_TEMPLATE_REPS, type Template } from '../lib/types';
import { Modal } from './ui';

/** "Rediger reps" (#258): rep-interval ("Fra"–"Til") pr. øvelse i en skabelon. Tomme felter = intet interval. */
export function RepRangeSheet({ template, onClose }: { template: Template; onClose: () => void }) {
  const { state, dispatch, exerciseById } = useStore();
  // Tidsøvelser (planke …) får et måltid i stedet for reps (#555)
  const timed = template.exercises.map((e) => exerciseKind(state, e.exerciseId) === 'time');
  const [rows, setRows] = useState(() =>
    template.exercises.map((e) => ({
      min: e.repMin ? String(e.repMin) : '',
      max: e.repMax ? String(e.repMax) : '',
      backOff: e.backOff === true,
      tempo: e.tempo ?? '',
      target: e.targetSeconds ? String(e.targetSeconds) : '',
    })),
  );
  const [error, setError] = useState('');

  // Samme øvelse to gange i skabelonen får et nummer, så felterne har hver sin etiket
  const names = template.exercises.map((e) => exerciseById(e.exerciseId)?.name ?? '?');
  const label = (i: number) => {
    const same = names.filter((n) => n === names[i]).length;
    return same > 1 ? `${names[i]} (${names.slice(0, i + 1).filter((n) => n === names[i]).length})` : names[i];
  };

  const set = (i: number, patch: Partial<{ min: string; max: string; backOff: boolean; tempo: string; target: string }>) => {
    setRows((r) => r.map((x, k) => (k === i ? { ...x, ...patch } : x)));
    setError('');
  };

  const save = () => {
    const parsed = rows.map((r) => {
      const min = r.min.trim();
      const max = r.max.trim();
      if (!min && !max) return { min: null, max: null };
      // Kun ét felt udfyldt = samme tal i begge (fx "5" = præcis 5 reps)
      const a = Number(min || max);
      const b = Number(max || min);
      return { min: a, max: b };
    });
    const bad = parsed.findIndex((p) => p.min !== null && !validRepRange(p.min, p.max));
    if (bad >= 0) {
      setError(`${label(bad)}: brug hele tal fra 1 til ${MAX_TEMPLATE_REPS}, og "Fra" må ikke være større end "Til".`);
      return;
    }
    // Løftetempo (#563): tomt felt = intet tempo
    const badTempo = rows.findIndex((r) => r.tempo.trim() !== '' && !parseTempo(r.tempo));
    if (badTempo >= 0) {
      setError(`${label(badTempo)}: ugyldigt tempo. Skriv fire tal fra 0 til ${TEMPO_MAX_PHASE}, fx 3‑1‑1‑0.`);
      return;
    }
    const badTarget = rows.findIndex((r, i) => timed[i] && r.target.trim() !== '' && cleanTargetSeconds(r.target) === null);
    if (badTarget >= 0) {
      setError(`${label(badTarget)}: skriv målet i hele sekunder fra 1 til ${MAX_TARGET_SECONDS}.`);
      return;
    }
    rows.forEach((r, index) => {
      if (timed[index]) dispatch({ type: 'SET_TEMPLATE_TARGET_SECONDS', templateId: template.id, index, seconds: cleanTargetSeconds(r.target) });
    });
    parsed.forEach((p, index) => dispatch({ type: 'SET_TEMPLATE_REPS', templateId: template.id, index, min: p.min, max: p.max }));
    rows.forEach((r, index) => dispatch({ type: 'SET_TEMPLATE_BACK_OFF', templateId: template.id, index, on: r.backOff }));
    rows.forEach((r, index) => dispatch({ type: 'SET_TEMPLATE_TEMPO', templateId: template.id, index, tempo: r.tempo.trim() ? r.tempo : null }));
    onClose();
  };

  return (
    <Modal
      title={`Reps: ${template.name}`}
      onClose={onClose}
      footer={
        <button className="btn-primary wide" onClick={save}>
          Gem
        </button>
      }
    >
      <p className="muted rep-intro">Sæt et rep-interval, fx 8–12, og evt. et tempo (ned – bund – op – top i sekunder). Tidsøvelser som planke får et mål i sekunder. Lad felterne stå tomme for intet.</p>
      <ul className="rep-ranges">
        {template.exercises.map((e, i) => (
          <li key={i} className="rep-range-row">
            <span className="rep-range-name">
              {label(i)}
              <small className="muted"> · {e.sets} sæt</small>
            </span>
            {timed[i] ? (
              <label className="rep-range-tempo">
                Mål (sek.)
                <input
                  inputMode="numeric"
                  aria-label={`Mål (sek.) ${label(i)}`}
                  placeholder="Fx 60"
                  autoComplete="off"
                  value={rows[i].target}
                  onChange={(ev) => set(i, { target: ev.target.value })}
                />
              </label>
            ) : (
            <>
            <input
              inputMode="numeric"
              aria-label={`Fra ${label(i)}`}
              placeholder="Fra"
              value={rows[i].min}
              onChange={(ev) => set(i, { min: ev.target.value })}
            />
            <span className="muted">–</span>
            <input
              inputMode="numeric"
              aria-label={`Til ${label(i)}`}
              placeholder="Til"
              value={rows[i].max}
              onChange={(ev) => set(i, { max: ev.target.value })}
            />
            <label className="rep-range-backoff">
              <input
                type="checkbox"
                aria-label={`1 topsæt + back-off for ${label(i)}`}
                checked={rows[i].backOff}
                onChange={(ev) => set(i, { backOff: ev.target.checked })}
              />
              1 topsæt + back-off
            </label>
            <label className="rep-range-tempo">
              Tempo
              <input
                aria-label={`Tempo ${label(i)}`}
                placeholder="Fx 3-1-1-0"
                autoComplete="off"
                maxLength={15}
                value={rows[i].tempo}
                onChange={(ev) => set(i, { tempo: ev.target.value })}
              />
            </label>
            </>
            )}
          </li>
        ))}
      </ul>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </Modal>
  );
}
