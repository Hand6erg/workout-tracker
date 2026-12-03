import { useState } from 'react';
import { describeProgressPoint, exerciseKind, exerciseProgress, formatWeight, type ProgressMetric, type ProgressRange } from '../lib/logic';
import { useStore, useUnit } from '../lib/store';
import type { Workout } from '../lib/types';
import { LineChart } from './LineChart';

const RANGES: { id: ProgressRange; label: string }[] = [
  { id: '3m', label: '3 mdr.' },
  { id: '1y', label: '1 år' },
  { id: 'all', label: 'Alt' },
];

const METRICS: { id: ProgressMetric; label: string }[] = [
  { id: '1rm', label: 'Est. 1RM' },
  { id: 'heaviest', label: 'Tungeste sæt' },
  { id: 'volume', label: 'Volumen' },
];

/** Styrkegraf på øvelsessiden (#214): udvikling pr. træning med valg af måling og interval */
export function StrengthChart({ exerciseId, history }: { exerciseId: string; history?: Workout[] }) {
  const unit = useUnit();
  const store = useStore().state;
  // Variant-filter (#482): grafen kan vise en filtreret historik
  const state = history ? { ...store, history } : store;
  const kind = exerciseKind(state, exerciseId);
  const [metric, setMetric] = useState<ProgressMetric>('1rm');
  const [range, setRange] = useState<ProgressRange>('all');
  const points = exerciseProgress(state, exerciseId, kind === 'reps' ? metric : '1rm', range, Date.now());

  const metricName =
    kind === 'time' ? 'Længste hold' : kind === 'distance' ? 'Længste distance' : METRICS.find((m) => m.id === metric)!.label;
  const format = (n: number) =>
    kind === 'time' ? `${Math.round(n)} sek.` : kind === 'distance' ? `${String(Math.round(n * 10) / 10).replace('.', ',')} m` : formatWeight(n, unit);
  // Aksen viser kun tal, så de kan være i venstre margen
  const axis = (n: number) => (n >= 10000 ? `${String(Math.round(n / 100) / 10).replace('.', ',')}k` : String(Math.round(n)));
  const newest = points[points.length - 1];
  const shownMetric: ProgressMetric = kind === 'reps' ? metric : '1rm';
  const labels = points.map((p) => describeProgressPoint(p, kind, shownMetric, unit));
  // Valgt punkt huskes pr. træning, så det forsvinder hvis måling/periode skjuler det
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = points.findIndex((p) => p.workoutId === selectedId);

  return (
    <section className="strength-chart" aria-label="Styrkegraf">
      <h3 className="section">📈 Udvikling</h3>
      {kind === 'reps' ? (
        <div className="seg" role="group" aria-label="Måling">
          {METRICS.map((m) => (
            <button key={m.id} aria-pressed={metric === m.id} onClick={() => setMetric(m.id)}>
              {m.label}
            </button>
          ))}
        </div>
      ) : (
        <div className="seg" role="group" aria-label="Måling">
          <button aria-pressed>{metricName}</button>
        </div>
      )}
      <div className="seg" role="group" aria-label="Periode">
        {RANGES.map((r) => (
          <button key={r.id} aria-pressed={range === r.id} onClick={() => setRange(r.id)}>
            {r.label}
          </button>
        ))}
      </div>
      {points.length < 2 ? (
        <p className="muted chart-empty">Log øvelsen mindst to gange for at se en graf</p>
      ) : (
        <LineChart
          points={points.map((p) => ({ t: p.date, value: p.value }))}
          label={`${metricName}: ${format(newest.value)} senest, ${points.length} træninger`}
          format={axis}
          pointLabels={labels}
          marks={points.map((p) => p.record)}
          hollow={points.map((p) => !!p.deload)}
          selected={selected < 0 ? undefined : selected}
          onSelect={(i) => setSelectedId(points[i].workoutId === selectedId ? null : points[i].workoutId)}
        />
      )}
      {points.length >= 2 && (
        <p className="chart-point" aria-live="polite">
          {selected >= 0 ? labels[selected] : 'Tryk på et punkt for at se træningen'}
        </p>
      )}
    </section>
  );
}
