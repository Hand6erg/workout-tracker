import { useMemo } from 'react';
import { changeText, compareWorkouts, defaultCompareWorkout, formatDuration, formatWeight, type Trend } from '../lib/logic';
import { useStore, useUnit } from '../lib/store';
import type { Workout } from '../lib/types';
import { Modal } from './ui';

const shortDate = new Intl.DateTimeFormat('da-DK', { day: 'numeric', month: 'short', year: 'numeric' });

/** Grøn ▲ / rød ▼ / grå = for en forskel (#589) */
function Arrow({ t }: { t: Trend }) {
  if (t === 'up')
    return (
      <span className="cmp-arrow up" role="img" aria-label="op">
        ▲
      </span>
    );
  if (t === 'down')
    return (
      <span className="cmp-arrow down" role="img" aria-label="ned">
        ▼
      </span>
    );
  return (
    <span className="cmp-arrow same" role="img" aria-label="uændret">
      =
    </span>
  );
}

const trendOf = (pct: number | null): Trend => (pct === null || pct === 0 ? 'same' : pct > 0 ? 'up' : 'down');

/** "Sammenlign træninger" (#589): en træning side om side med den forrige fra samme skabelon. */
export function CompareSheet({ workout, onClose }: { workout: Workout; onClose: () => void }) {
  const unit = useUnit();
  const { state, exerciseById } = useStore();
  const other = useMemo(() => defaultCompareWorkout(state, workout.id), [state, workout.id]);
  const cmp = useMemo(() => (other ? compareWorkouts(state, workout, other) : null), [state, workout, other]);
  if (!other || !cmp) return null;
  const name = (id: string) => exerciseById(id)?.name ?? '?';
  const kg = (n: number) => formatWeight(n, unit);
  const dateA = shortDate.format(workout.startedAt);
  const dateB = shortDate.format(other.startedAt);
  const totals: { label: string; a: string; b: string; pct: number | null; neutral?: boolean }[] = [
    { label: 'Varighed', a: formatDuration(cmp.a.durationMs), b: formatDuration(cmp.b.durationMs), pct: cmp.change.durationMs, neutral: true },
    { label: 'Sæt', a: String(cmp.a.sets), b: String(cmp.b.sets), pct: cmp.change.sets },
    { label: 'Volumen', a: kg(cmp.a.volume), b: kg(cmp.b.volume), pct: cmp.change.volume },
  ];

  return (
    <Modal title="Sammenlign træninger" onClose={onClose}>
      <div className="cmp-dates" aria-label="Datoer">
        <div>
          <strong>{dateA}</strong>
          <small className="muted">{workout.name}</small>
        </div>
        <span className="muted" aria-hidden>
          vs.
        </span>
        <div>
          <strong>{dateB}</strong>
          <small className="muted">{other.name}</small>
        </div>
      </div>
      <table className="cmp-table" aria-label="Totaler">
        <tbody>
          {totals.map((t) => (
            <tr key={t.label}>
              <th scope="row">{t.label}</th>
              <td>{t.a}</td>
              <td className="muted">{t.b}</td>
              <td className={`cmp-change ${t.neutral ? '' : trendOf(t.pct)}`}>{changeText(t.pct)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {cmp.exercises.map((x) => (
        <section key={x.exerciseId} className="cmp-ex" aria-label={name(x.exerciseId)}>
          <h3>{name(x.exerciseId)}</h3>
          <table className="cmp-table">
            <tbody>
              <tr>
                <th scope="row">Sæt</th>
                <td>{x.a.sets}</td>
                <td className="muted">{x.b.sets}</td>
                <td>
                  <Arrow t={x.sets} />
                </td>
              </tr>
              <tr>
                <th scope="row">Bedste sæt</th>
                <td>{x.a.best ? `${kg(x.a.best.weight)} × ${x.a.best.reps}` : '–'}</td>
                <td className="muted">{x.b.best ? `${kg(x.b.best.weight)} × ${x.b.best.reps}` : '–'}</td>
                <td>
                  <Arrow t={x.best} />
                </td>
              </tr>
              <tr>
                <th scope="row">Volumen</th>
                <td>{kg(x.a.volume)}</td>
                <td className="muted">{kg(x.b.volume)}</td>
                <td>
                  <Arrow t={x.volume} />
                </td>
              </tr>
              <tr>
                <th scope="row">Est. 1RM</th>
                <td>{x.a.e1rm ? kg(x.a.e1rm) : '–'}</td>
                <td className="muted">{x.b.e1rm ? kg(x.b.e1rm) : '–'}</td>
                <td>
                  <Arrow t={x.e1rm} />
                </td>
              </tr>
            </tbody>
          </table>
        </section>
      ))}
      {[
        { key: 'a', date: dateA, ids: cmp.onlyA },
        { key: 'b', date: dateB, ids: cmp.onlyB },
      ]
        .filter((g) => g.ids.length > 0)
        .map((g) => (
          <section key={g.key} className="cmp-only" aria-label={`Kun i ${g.date}`}>
            <h3>Kun i {g.date}</h3>
            <p className="muted">{g.ids.map(name).join(', ')}</p>
          </section>
        ))}
    </Modal>
  );
}
