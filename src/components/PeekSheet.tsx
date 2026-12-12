import { exercisePeek } from '../lib/logic';
import { useStore, useUnit } from '../lib/store';
import type { Exercise } from '../lib/types';
import { Modal } from './ui';

const dateFmt = new Intl.DateTimeFormat('da-DK', { day: 'numeric', month: 'short', year: '2-digit' });

/** Lille linje med estimeret 1RM pr. træning (ældste først) */
function TrendLine({ values, unit }: { values: number[]; unit: string }) {
  const W = 240;
  const H = 48;
  const pad = 6;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = Math.max(1, hi - lo);
  const pts = values.map((v, i) => [
    pad + (i / (values.length - 1)) * (W - 2 * pad),
    pad + (1 - (v - lo) / span) * (H - 2 * pad),
  ]);
  const fmt = (n: number) => String(n).replace('.', ',');
  const label = `Estimeret 1RM over de seneste ${values.length} træninger: fra ${fmt(values[0])} til ${fmt(values[values.length - 1])} ${unit}`;
  return (
    <figure className="peek-trend">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        <polyline points={pts.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ')} />
        {pts.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={i === pts.length - 1 ? 3.5 : 2.5} />
        ))}
      </svg>
      <figcaption className="muted">
        Est. 1RM: {fmt(values[0])} → <strong>{fmt(values[values.length - 1])} {unit}</strong>
      </figcaption>
    </figure>
  );
}

/** "Kig"-arket fra den aktive træning (#621): seneste 3 gange, bedste sæt og 1RM-linje */
export function PeekSheet({ ex, onClose, onOpenFull }: { ex: Exercise; onClose: () => void; onOpenFull: () => void }) {
  const { state } = useStore();
  const unit = useUnit();
  const peek = exercisePeek(state, ex.id, unit);
  return (
    <Modal title={ex.name} onClose={onClose}>
      {peek.sessions.length === 0 ? (
        <p className="muted">Ingen tidligere træninger med denne øvelse endnu</p>
      ) : (
        <>
          <section aria-label="Seneste 3 gange" className="peek-section">
            <h3>Seneste 3 gange</h3>
            <ul className="peek-list">
              {peek.sessions.map((s) => (
                <li key={s.workoutId}>
                  <span className="muted">{dateFmt.format(s.date)}</span>
                  <span>{s.sets}</span>
                </li>
              ))}
            </ul>
          </section>
          {peek.best && (
            <section aria-label="Bedste sæt" className="peek-section">
              <h3>Bedste sæt</h3>
              <p className="peek-best">
                🏆 <strong>{peek.best.set}</strong> <span className="muted">· {dateFmt.format(peek.best.date)}</span>
              </p>
            </section>
          )}
          {peek.trend.length >= 2 && <TrendLine values={peek.trend} unit={unit} />}
        </>
      )}
      <button className="btn-secondary peek-full" onClick={onOpenFull}>
        Se hele øvelsen
      </button>
    </Modal>
  );
}
