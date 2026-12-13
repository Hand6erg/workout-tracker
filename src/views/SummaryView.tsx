import { useState } from 'react';
import { challengesCompletedBy, formatDuration, formatTimeUnderTension, formatWeight, milestonesUnlockedBy, RECORD_NAMES, repMaxLine, restSummary, workoutRepMaxes, shareCardLines, templateOrderFromWorkout, volumeChangeText, workoutSummary, workoutTimeUnderTension, overTargetText, targetsBeaten, progressSummaryText } from '../lib/logic';
import { shareSummaryImage } from '../lib/shareImage';
import { useStore, useUnit } from '../lib/store';
import { formatRest } from '../components/RestPicker';
import { FinisherList } from '../components/IntervalTimer';
import { FeelingPicker } from '../components/FeelingPicker';
import { CopyWorkoutTextButton } from '../components/CopyTextButton';
import { TemplateUpdateCard } from '../components/TemplateUpdateCard';
import { challengeName } from '../components/ChallengesSection';

/** Opsummering lige efter "Afslut" (#143) */
export function SummaryView({ onClose, onOpenMilestones }: { onClose: () => void; onOpenMilestones: () => void }) {
  const unit = useUnit();
  const { state, dispatch, exerciseById } = useStore();
  const [sharing, setSharing] = useState(false);
  const [orderAnswer, setOrderAnswer] = useState<'saved' | 'no' | null>(null);
  const s = state.lastFinishedId ? workoutSummary(state, state.lastFinishedId) : null;
  if (!s) return null;
  const pct = s.volumeChangePct;
  const newBadges = milestonesUnlockedBy(state, s.workoutId);
  // Udfordringer som denne træning bragte i mål (#543)
  const wonChallenges = challengesCompletedBy(state, s.workoutId);
  const w = state.history.find((h) => h.id === s.workoutId);
  const rest = w ? restSummary(w, state) : null;
  const repMaxes = workoutRepMaxes(state, s.workoutId);
  // Tid under spænding (#563) for øvelser med tempo
  const tut = w ? workoutTimeUnderTension(w) : [];
  // Tidssæt over skabelonens mål (#555)
  const beaten = w ? targetsBeaten(w) : [];
  // Ny rækkefølge i forhold til skabelonen (#377)
  const newOrder = w ? templateOrderFromWorkout(state, w) : null;
  // "Du nåede 18 af 20 planlagte sæt" (#577) – kun træninger med planlagte sæt
  const planned = w ? progressSummaryText(w) : null;
  const orderTemplate = w?.templateId ? state.templates.find((t) => t.id === w.templateId) : undefined;

  return (
    <section className="page summary" aria-label="Opsummering">
      <h1>Godt gået! 💪</h1>
      <p className="muted">{s.name}</p>

      <div className="summary-grid">
        <div className="summary-stat">
          <span className="muted">Tid</span>
          <strong>{formatDuration(s.durationMs)}</strong>
        </div>
        <div className="summary-stat">
          <span className="muted">Volumen</span>
          <strong>{formatWeight(s.volume, unit)}</strong>
        </div>
        <div className="summary-stat">
          <span className="muted">Sæt</span>
          <strong>{s.sets} sæt</strong>
        </div>
        <div className="summary-stat">
          <span className="muted">Rekorder</span>
          <strong>🏆 {s.recordCount}</strong>
        </div>
      </div>

      {/* Planlagte sæt (#577) */}
      {planned && (
        <p className={`summary-planned ${planned.startsWith('Du nåede alle') ? 'all' : ''}`} aria-label="Planlagte sæt">
          {planned}
        </p>
      )}

      {pct !== null && (
        <p className={`summary-change ${pct > 0 ? 'up' : pct < 0 ? 'down' : ''}`} role="status">
          {volumeChangeText(pct)}
        </p>
      )}

      {w && <FeelingPicker workout={w} />}

      {orderTemplate && newOrder && orderAnswer === null && (
        <div className="swap-ask summary-order" role="group" aria-label="Gem rækkefølgen">
          <span>Ny rækkefølge – gem den i skabelonen "{orderTemplate.name}"?</span>
          <button className="btn-ghost small" onClick={() => setOrderAnswer('no')}>
            Nej tak
          </button>
          <button
            className="btn-primary small"
            onClick={() => {
              dispatch({ type: 'REORDER_TEMPLATE', templateId: orderTemplate.id, exerciseIds: newOrder });
              setOrderAnswer('saved');
            }}
          >
            Gem i skabelonen
          </button>
        </div>
      )}
      {orderTemplate && orderAnswer === 'saved' && (
        <p className="swap-saved" role="status">
          ✓ Rækkefølgen er gemt i skabelonen "{orderTemplate.name}"
        </p>
      )}

      {w && <TemplateUpdateCard workoutId={w.id} />}

      {rest && rest.count >= 2 && (
        <p className="card summary-rest" aria-label="Pauser">
          <span>
            ⏱ Gns. pause <strong>{formatRest(rest.average)}</strong> <span className="muted">(planlagt {formatRest(rest.planned)})</span>
          </span>
          <small className="muted">
            Længst pause: {exerciseById(rest.longest.exerciseId)?.name ?? 'Ukendt øvelse'} ({formatRest(rest.longest.seconds)})
          </small>
        </p>
      )}

      {beaten.length > 0 && (
        <section className="card summary-targets" aria-label="Over målet">
          <p>⏱ Over målet</p>
          <ul>
            {beaten.map((b, k) => (
              <li key={`${b.weId}-${k}`}>
                {exerciseById(b.exerciseId)?.name ?? 'Ukendt øvelse'}: {b.held} sek. <span className="over-target">({overTargetText(b.over)})</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {tut.length > 0 && (
        <section className="card summary-tut" aria-label="Tid under spænding">
          <p>
            🐢 Tid under spænding: <strong>{formatTimeUnderTension(tut.reduce((a, t) => a + t.seconds, 0))}</strong>
          </p>
          {tut.length > 1 && (
            <ul className="muted">
              {tut.map((t) => (
                <li key={t.weId}>
                  {exerciseById(t.exerciseId)?.name ?? 'Ukendt øvelse'} @ {t.tempo}: {formatTimeUnderTension(t.seconds)}
                </li>
              ))}
            </ul>
          )}
          {tut.length === 1 && (
            <small className="muted">
              {exerciseById(tut[0].exerciseId)?.name ?? 'Ukendt øvelse'} @ {tut[0].tempo}
            </small>
          )}
        </section>
      )}

      {!!w?.finishers?.length && (
        <section className="card summary-finishers" aria-label="Finisher">
          <h2>⏱ Finisher</h2>
          <FinisherList finishers={w.finishers} />
        </section>
      )}

      {wonChallenges.length > 0 && (
        <section className="card summary-challenges" aria-label="Udfordring klaret">
          {wonChallenges.map((c) => (
            <p key={c.id} className="summary-challenge" role="status">
              🏁 <strong>Udfordring klaret: {challengeName(state, c)}</strong> 🎉
            </p>
          ))}
        </section>
      )}

      {newBadges.length > 0 && (
        <section className="card summary-badges" aria-label="Nye milepæle">
          {newBadges.map((m) => (
            <button key={m.id} className="summary-badge" onClick={onOpenMilestones} aria-label={`Ny milepæl: ${m.label} – se alle milepæle`}>
              <span className="ms-icon" aria-hidden>
                {m.icon}
              </span>
              <span>
                <strong>Ny milepæl: {m.label} 🎉</strong>
                <small className="muted">Se alle milepæle ›</small>
              </span>
            </button>
          ))}
        </section>
      )}

      {s.goals.length > 0 && (
        <section className="card summary-goals" aria-label="Mål nået">
          <h2>🎯 Mål nået!</h2>
          <ul className="summary-records">
            {s.goals.map((g) => (
              <li key={g.goalId}>
                <strong>{g.name}</strong> <span>{formatWeight(g.weight, unit)} × {g.reps}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {s.records.length > 0 && (
        <section className="card" aria-label="Nye rekorder">
          <h2>🏆 Nye rekorder</h2>
          <ul className="summary-records">
            {s.records.map((r) => (
              <li key={r.exerciseId}>
                <strong>{r.name}</strong> <span className="muted">– {r.kinds.map((k) => RECORD_NAMES[k]).join(', ')}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {repMaxes.length > 0 && (
        <section className="card" aria-label="Nye rep-maks">
          <ul className="summary-records repmax-lines">
            {repMaxes.map((r) => (
              <li key={r.exerciseId}>{repMaxLine(r, unit)}</li>
            ))}
          </ul>
        </section>
      )}

      <button
        className="btn-secondary wide"
        disabled={sharing}
        onClick={async () => {
          setSharing(true);
          try {
            await shareSummaryImage(shareCardLines(s, unit));
          } finally {
            setSharing(false);
          }
        }}
      >
        <span aria-hidden>📤</span> Del
      </button>
      <CopyWorkoutTextButton workoutId={s.workoutId} />
      <button className="btn-primary wide" onClick={onClose}>
        Luk
      </button>
    </section>
  );
}
