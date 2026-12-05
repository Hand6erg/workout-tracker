import { useState } from 'react';
import { bodyWeightTrend, fastChangeText, fromDisplay, num, targetWeightEta, targetWeightText, toDisplay, uid } from '../lib/logic';
import { useStore, useUnit } from '../lib/store';
import type { WeightUnit } from '../lib/types';
import { LineChart } from './LineChart';
import { PhotosSection } from './PhotosSection';
import { ConfirmButton, Empty } from './ui';
import type { BodyMeasurement } from '../lib/types';

const dateFmt = new Intl.DateTimeFormat('da-DK', { day: 'numeric', month: 'short', year: 'numeric' });
const dec = (n: number) => String(n).replace('.', ',');

function todayInput(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

type Metric = 'weight' | 'bodyFat' | 'waist';
const METRICS: { key: Metric; label: string; unit: string }[] = [
  { key: 'weight', label: 'Vægt', unit: 'kg' },
  { key: 'bodyFat', label: 'Fedt', unit: '%' },
  { key: 'waist', label: 'Talje', unit: 'cm' },
];

function BodyChart({ log, unit }: { log: BodyMeasurement[]; unit: WeightUnit }) {
  const [metric, setMetric] = useState<Metric>('weight');
  const base = METRICS.find((m) => m.key === metric)!;
  // Vægt vises i den valgte enhed (#347); fedt og talje er uændrede
  const meta = metric === 'weight' ? { ...base, unit } : base;
  const points = log
    .filter((m) => m[metric] !== undefined)
    .map((m) => ({ t: m.date, value: metric === 'weight' ? toDisplay(m.weight as number, unit) : (m[metric] as number) }))
    .sort((a, b) => a.t - b.t);
  const fmt = (n: number) => dec(Math.round(n * 10) / 10);
  const first = points[0];
  const last = points[points.length - 1];
  const change = last && first ? Math.round((last.value - first.value) * 10) / 10 : 0;
  // Glidende 7-dages gennemsnit og ugentlig ændring for vægten (#459)
  const trend = metric === 'weight' ? bodyWeightTrend(log, Date.now()) : null;
  const trendPoints = trend?.points.map((p) => ({ t: p.date, value: toDisplay(p.avg, unit) }));
  const rate = trend?.ratePerWeek ?? null;
  const rateText =
    rate === null ? null : `${rate > 0 ? '+' : rate < 0 ? '−' : ''}${dec(Math.abs(Math.round(toDisplay(rate, unit) * 10) / 10))} ${unit}/uge`;

  return (
    <div className="card chart-card body-chart">
      <div className="seg" role="group" aria-label="Vis udvikling for">
        {METRICS.map((m) => (
          <button key={m.key} aria-pressed={metric === m.key} onClick={() => setMetric(m.key)}>
            {m.label}
          </button>
        ))}
      </div>
      {points.length < 2 ? (
        <p className="muted">Tilføj flere målinger for at se en graf.</p>
      ) : (
        <>
          <LineChart
            points={points}
            format={fmt}
            label={`${meta.label} over tid: fra ${fmt(first.value)} til ${fmt(last.value)} ${meta.unit}`}
            trend={trendPoints && trendPoints.length >= 2 ? trendPoints : undefined}
            trendLabel="Glidende 7-dages gennemsnit"
          />
          <p className="muted">
            Seneste: <strong>{fmt(last.value)} {meta.unit}</strong> · Ændring:{' '}
            <strong>
              {change > 0 ? '+' : ''}
              {fmt(change)} {meta.unit}
            </strong>
          </p>
          {trendPoints && trendPoints.length >= 2 && (
            <p className="muted trend-legend">
              <span className="trend-swatch" aria-hidden="true" /> Gult = gennemsnit af 7 dage
            </p>
          )}
          {rateText && (
            <p className="body-trend">
              Trend: <strong>{rateText}</strong> (sidste 4 uger)
            </p>
          )}
        </>
      )}
    </div>
  );
}

/** Målvægt med afstand, forventet tidspunkt og tempo-hint (#460) */
function TargetWeight() {
  const { state, dispatch } = useStore();
  const unit = useUnit();
  const stored = state.targetWeight ?? null;
  const shown = (kg: number | null) => (kg === null ? '' : dec(toDisplay(kg, unit)));
  const [text, setText] = useState(() => shown(stored));
  // Følg med, hvis målet eller enheden ændres udefra (fx gendannet backup eller sync)
  const [seen, setSeen] = useState({ stored, unit });
  if (seen.stored !== stored || seen.unit !== unit) {
    setSeen({ stored, unit });
    const typed = num(text) > 0 ? fromDisplay(num(text), unit) : null;
    // Et halvt indtastet tal (fx "8" på vej til "80") rydder målet, men må ikke tømme feltet
    if (seen.unit !== unit || (stored !== null && (typed === null || Math.abs(typed - stored) >= 0.05))) setText(shown(stored));
  }
  const now = Date.now();
  const trend = bodyWeightTrend(state.bodyLog, now);
  const eta = targetWeightEta(state, now);
  const fast = fastChangeText(trend);
  return (
    <div className="card target-weight">
      <label className="field">
        Målvægt ({unit})
        <input
          type="text"
          inputMode="decimal"
          placeholder="fx 80"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            const v = num(e.target.value);
            dispatch({ type: 'SET_TARGET_WEIGHT', kg: v > 0 ? fromDisplay(v, unit) : null });
          }}
        />
      </label>
      {eta && (
        <p className="target-line" aria-label="Målvægt status">
          {targetWeightText(eta, trend.ratePerWeek, now, (kg) => `${dec(toDisplay(kg, unit))} ${unit}`)}
        </p>
      )}
      {fast && <p className="muted pace-hint">ℹ️ {fast}</p>}
    </div>
  );
}

/** Kropsmål under Profil: registrér og se målinger */
export function BodySection() {
  const { state, dispatch } = useStore();
  const unit = useUnit();
  const [date, setDate] = useState(todayInput);
  const [weight, setWeight] = useState('');
  const [fat, setFat] = useState('');
  const [waist, setWaist] = useState('');
  const canSave = [weight, fat, waist].some((v) => num(v) > 0) && !!date;

  function save() {
    // Kl. 12 lokal tid, så datoen ikke skifter med tidszoner
    const [y, m, d] = date.split('-').map(Number);
    dispatch({
      type: 'ADD_MEASUREMENT',
      id: uid(),
      date: new Date(y, m - 1, d, 12).getTime(),
      weight: num(weight) > 0 ? fromDisplay(num(weight), unit) : undefined,
      bodyFat: num(fat) || undefined,
      waist: num(waist) || undefined,
    });
    setWeight('');
    setFat('');
    setWaist('');
  }

  return (
    <section aria-label="Kropsmål">
      <h2 className="section">Kropsmål</h2>
      <div className="card body-form">
        <label className="field">
          Dato
          <input type="date" value={date} max={todayInput()} onChange={(e) => setDate(e.target.value)} />
        </label>
        <div className="body-grid">
          <label className="field">
            Vægt ({unit})
            <input id="body-weight-input" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} />
          </label>
          <label className="field">
            Fedt (%)
            <input inputMode="decimal" value={fat} onChange={(e) => setFat(e.target.value)} />
          </label>
          <label className="field">
            Talje (cm)
            <input inputMode="decimal" value={waist} onChange={(e) => setWaist(e.target.value)} />
          </label>
        </div>
        <button className="btn-primary wide" disabled={!canSave} onClick={save}>
          Gem måling
        </button>
      </div>
      {state.bodyLog.length > 0 && <BodyChart log={state.bodyLog} unit={unit} />}
      <TargetWeight />
      {!state.bodyLog.length ? (
        <Empty>Ingen målinger endnu.</Empty>
      ) : (
        <ul className="list" aria-label="Målinger">
          {state.bodyLog.map((m) => (
            <li key={m.id} className="list-row static">
              <span>
                <strong>{dateFmt.format(m.date)}</strong>
                <small>
                  {[
                    m.weight !== undefined && `${dec(unit === 'lb' ? toDisplay(m.weight, unit) : Math.round(m.weight * 100) / 100)} ${unit}`,
                    m.bodyFat !== undefined && `${dec(m.bodyFat)} % fedt`,
                    m.waist !== undefined && `talje ${dec(m.waist)} cm`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              </span>
              <ConfirmButton
                className="btn-ghost small"
                confirmText="Slet?"
                onConfirm={() => dispatch({ type: 'DELETE_MEASUREMENT', id: m.id })}
              >
                Slet
              </ConfirmButton>
            </li>
          ))}
        </ul>
      )}
      <PhotosSection />
    </section>
  );
}
