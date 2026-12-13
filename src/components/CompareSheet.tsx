import { useMemo, useState } from 'react';
import { changeText, compareCandidates, compareWorkouts, defaultCompareWorkout, formatDuration, formatWeight, type Trend } from '../lib/logic';
import { useStore, useUnit } from '../lib/store';
import type { Workout } from '../lib/types';
import { Empty, Modal } from './ui';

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

/**
 * "Sammenlign træninger" (#589): en træning side om side med den forrige fra samme skabelon.
 * "Vælg en anden træning" og "Byt om" (#590). Uden en træning fra samme skabelon åbner arket direkte på listen.
 */
export function CompareSheet({ workout, onClose }: { workout: Workout; onClose: () => void }) {
  const unit = useUnit();
  const { state, exerciseById } = useStore();
  const [otherId, setOtherId] = useState<string | null>(() => defaultCompareWorkout(state, workout.id)?.id ?? null);
  const [picking, setPicking] = useState(otherId === null);
  const [swapped, setSwapped] = useState(false);
  const candidates = useMemo(() => compareCandidates(state, workout.id), [state.history, workout.id]);
  const picked = state.history.find((x) => x.id === otherId) ?? null;
  const [left, right] = swapped && picked ? [picked, workout] : [workout, picked];
  const cmp = useMemo(() => (left && right ? compareWorkouts(state, left, right) : null), [state, left, right]);

  if (picking || !right || !cmp)
    return (
      <Modal title="Vælg en træning" onClose={picked ? () => setPicking(false) : onClose}>
        <p className="muted">Sammenlign {workout.name} {shortDate.format(workout.startedAt)} med:</p>
        {candidates.length ? (
          <ul className="list" aria-label="Træninger">
            {candidates.map((c) => (
              <li key={c.id}>
                <button
                  className="list-row"
                  aria-pressed={c.id === otherId}
                  onClick={() => {
                    setOtherId(c.id);
                    setPicking(false);
                  }}
                >
                  <span>
                    <strong>{c.name}</strong>
                    <small>{shortDate.format(c.startedAt)}</small>
                  </span>
                  <span className="muted">›</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>Ingen andre træninger at sammenligne med.</Empty>
        )}
      </Modal>
    );
  const name = (id: string) => exerciseById(id)?.name ?? '?';
  const kg = (n: number) => formatWeight(n, unit);
  const dateA = shortDate.format(left.startedAt);
  const dateB = shortDate.format(right.startedAt);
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
          <small className="muted">{left.name}</small>
        </div>
        <span className="muted" aria-hidden>
          vs.
        </span>
        <div>
          <strong>{dateB}</strong>
          <small className="muted">{right.name}</small>
        </div>
      </div>
      <div className="row cmp-actions">
        <button className="btn-secondary small" onClick={() => setPicking(true)}>
          Vælg en anden træning
        </button>
        <button className="btn-secondary small" aria-pressed={swapped} onClick={() => setSwapped((x) => !x)}>
          <span aria-hidden>⇄</span> Byt om
        </button>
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
