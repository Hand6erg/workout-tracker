import { useState } from 'react';
import { formatWeight, keyLiftStats, keyLiftTrendText, keyLiftsOf } from '../lib/logic';
import { useStore } from '../lib/store';
import { ExerciseDetail } from '../views/ExercisesView';

/** Lille kurve over de ugentlige estimater (#685) */
function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const w = 80;
  const h = 24;
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${(h - 2 - ((v - min) / span) * (h - 4)).toFixed(1)}`).join(' ');
  return (
    <svg className="key-lift-spark" viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true" preserveAspectRatio="none">
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/** Nøgleløft på startskærmen (#685): et kort pr. fastgjort løft med anslået max, ændring over 4 uger og en kurve */
export function KeyLiftCards() {
  const { state, exerciseById } = useStore();
  const [openId, setOpenId] = useState<string | null>(null);
  const unit = state.unit ?? 'kg';
  const pinned = keyLiftsOf(state).filter((id) => exerciseById(id));
  if (!pinned.length) return null;
  const now = Date.now();
  const open = openId ? exerciseById(openId) : undefined;
  return (
    <section className="key-lifts" aria-label="Nøgleløft">
      {pinned.map((id) => {
        const ex = exerciseById(id)!;
        const s = keyLiftStats(state, id, now);
        const trend = s ? keyLiftTrendText(s, unit) : '';
        const dir = s?.change === undefined || s.change === 0 ? 'flat' : s.change > 0 ? 'up' : 'down';
        return (
          <button key={id} className="card key-lift-card" aria-label={`Nøgleløft ${ex.name}`} onClick={() => setOpenId(id)}>
            <span className="key-lift-name">{ex.name}</span>
            {s && s.estimate > 0 ? (
              <>
                <strong className="key-lift-max">{formatWeight(s.estimate, unit)}</strong>
                <small className="muted">Est. 1RM</small>
                {trend && <span className={`key-lift-trend ${dir}`}>{trend}</span>}
                <Sparkline values={s.points.map((p) => p.estimate)} />
              </>
            ) : (
              <small className="muted">{s ? 'Ingen sæt de seneste 8 uger' : 'Ingen sæt endnu'}</small>
            )}
          </button>
        );
      })}
      {open && <ExerciseDetail ex={open} onClose={() => setOpenId(null)} />}
    </section>
  );
}
