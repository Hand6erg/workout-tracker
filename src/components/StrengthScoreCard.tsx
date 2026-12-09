import { useMemo } from 'react';
import { formatWeight, strengthChangeText, strengthMissingText, strengthScore, strengthScoreHistory } from '../lib/logic';
import { LineChart } from './LineChart';
import { useStore, useUnit } from '../lib/store';
import type { StrengthFormula } from '../lib/types';

const fmt = (n: number) => n.toLocaleString('da-DK', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const FORMULAS: { id: StrengthFormula; label: string }[] = [
  { id: 'male', label: 'Mand' },
  { id: 'female', label: 'Kvinde' },
];

/** "Styrkescore" i Profil (#604): DOTS-point ud fra squat + bænkpres + dødløft og kropsvægten, med udvikling over 3 måneder (#605) */
export function StrengthScoreCard() {
  const unit = useUnit();
  const { state, dispatch } = useStore();
  const now = Date.now();
  const s = useMemo(() => strengthScore(state, now), [state.history, state.bodyLog, state.bodyWeight, state.strengthFormula]);
  const history = useMemo(
    () => strengthScoreHistory(state, now),
    [state.history, state.bodyLog, state.bodyWeight, state.strengthFormula],
  );
  const change = strengthChangeText(history);
  const hint = strengthMissingText(s.missing);

  return (
    <section aria-label="Styrkescore">
      <h2 className="section">💪 Styrkescore</h2>
      <div className="card strength-score">
        {s.score !== null && s.total !== null && s.bodyWeight !== null ? (
          <>
            <p className="ss-score">
              <strong data-testid="strength-score">{fmt(s.score)}</strong> <span>DOTS-point</span>
            </p>
            <p className="muted ss-basis">
              Total {formatWeight(s.total, unit)} (squat + bænkpres + dødløft) ved {formatWeight(s.bodyWeight, unit)} kropsvægt
            </p>
            {change && history.change !== null && (
              <p className={`ss-change ${history.change > 0 ? 'up' : history.change < 0 ? 'down' : ''}`} data-testid="strength-change">
                {change}
              </p>
            )}
            {history.points.length >= 2 && (
              <LineChart
                points={history.points.map((p) => ({ t: p.date, value: p.score }))}
                label="Styrkescore pr. uge de sidste 3 måneder"
                format={(n) => n.toLocaleString('da-DK', { maximumFractionDigits: 0 })}
              />
            )}
          </>
        ) : (
          <p className="muted">{hint}</p>
        )}
        {s.formula === null && (
          <p className="ss-intro">Scoren sammenligner din styrke på tværs af kropsvægt. Vælg formel:</p>
        )}
        <div className="ss-formula">
          <span id="ss-formula-label" className="muted">Formel</span>
          <div className="seg" role="group" aria-labelledby="ss-formula-label">
            {FORMULAS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={s.formula === f.id}
                onClick={() => dispatch({ type: 'SET_STRENGTH_FORMULA', formula: f.id })}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
